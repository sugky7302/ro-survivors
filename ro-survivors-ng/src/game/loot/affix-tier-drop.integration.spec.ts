import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleInitConfig } from '../runtime/battle-init';
import { createMulberry32 } from '@engine';
import { AFFIX_TIER_DATA } from '../items/affix-tiers.catalog';
import { affixTierRange } from '../items/affix-tiers.rules';
import type { GearAffix } from '../equipment/equipment.types';
import { rollDroppedGearInstance } from './loot-system';

/** 固定序列亂數（LCG），供兩種規則逐步比對。 */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** 建立可驗證掉落與版本旗標的固定戰鬥。 */
function config(overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  const hero = createCharacter(
    { name: 'Tier', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'tier-hero', createdAt: 1, characters: [] },
  );
  return {
    character: hero,
    stash: normalizeAccountStash({ inventory: [] }),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    seed: 20261210,
    rng: createMulberry32(20261210),
    ...overrides,
  };
}

/** 取出裝備的詞綴清單（型別化）。 */
function affixesOf(gear: { readonly affixes?: readonly unknown[] }): readonly GearAffix[] {
  return (gear.affixes ?? []) as readonly GearAffix[];
}

/** 以指定旗標產生一件掉落裝備。 */
function drop(affixTierRules: 1 | undefined) {
  return rollDroppedGearInstance({
    uid: 'drop-1', itemId: 2357, quality: 4, tier: 1, itemLevel: 20,
    affixPoolRules: 2, skillLevelAffixRules: 1,
    ...(affixTierRules === 1 && { affixTierRules: 1 as const }),
    rng: seeded(777),
  });
}

describe('T1～T7 詞綴階級掉落', () => {
  it('新局掉落會帶詞綴階級，且落在裝備等級與品質決定的區間', () => {
    const gear = drop(1);
    const range = affixTierRange(4, 1);
    const tiered = affixesOf(gear).filter((affix) => affix.tier !== undefined);
    expect(tiered.length).toBeGreaterThan(0);
    for (const affix of tiered) {
      expect(affix.tier! >= range.floor && affix.tier! <= range.cap).toBe(true);
      const band = AFFIX_TIER_DATA.bands[affix.stat]!.ranges[affix.tier! - 1]!;
      expect(affix.value).toBeGreaterThanOrEqual(band[0]);
      expect(affix.value).toBeLessThanOrEqual(band[1]);
    }
  });

  it('舊旗標（沒有 affixTierRules）不帶階級，數值與舊規則相同', () => {
    const legacy = drop(undefined);
    const tiered = drop(1);
    expect(affixesOf(legacy).every((affix) => affix.tier === undefined)).toBe(true);
    // 選欄序列相同，數值規則不同。
    expect(affixesOf(legacy).map(({ stat }) => stat)).toEqual(affixesOf(tiered).map(({ stat }) => stat));
    expect(affixesOf(legacy).map(({ value }) => value)).not.toEqual(affixesOf(tiered).map(({ value }) => value));
  });

  it('同一底材的階級不重疊，數值隨階級嚴格遞增', () => {
    for (const stat of ['str', 'hp', 'armor', 'crit']) {
      const bands = AFFIX_TIER_DATA.bands[stat]!.ranges;
      for (let i = 1; i < bands.length; i++) {
        expect(bands[i]![0], `${stat} T${i + 1}`).toBeGreaterThan(bands[i - 1]![1]);
      }
    }
  });
});

describe('版本旗標', () => {
  it('新局預設使用詞綴階級，快照寫入 affixTierRules', () => {
    const sim = createBattleSimulator();
    sim.init(config());
    const snapshot = sim.toSnapshot(1);
    expect(snapshot.affixTierRules).toBe(1);
  });

  it('缺少旗標的舊快照維持舊數值規則', () => {
    const live = createBattleSimulator();
    live.init(config());
    const saved = live.toSnapshot(1);
    const { affixTierRules: _flag, ...legacy } = saved;
    const resumed = createBattleSimulator();
    resumed.fromSnapshot(legacy as typeof saved, config());
    expect(resumed.toSnapshot(2).affixTierRules).toBeUndefined();
  });

  it('重播帶旗標時沿用同一規則', () => {
    const sim = createBattleSimulator();
    sim.init({ ...config(), affixTierRules: true });
    const snapshot = sim.toSnapshot(1);
    expect(snapshot.affixTierRules).toBe(1);
    const replay = createBattleSimulator();
    replay.init({ ...config(), affixTierRules: snapshot.affixTierRules === 1 });
    expect(replay.toSnapshot(2).affixTierRules).toBe(1);
  });
});
