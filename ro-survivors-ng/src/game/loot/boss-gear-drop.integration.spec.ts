import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import type { DifficultyConfig } from '../difficulty/difficulty.types';

import { createBattleSimulator } from '../runtime/battle-simulator';
import { BOSS_GEAR_CHANCE_MAX, gearDropRate } from '../combat/battle-constants';
import { createMulberry32 } from '@engine';
import { MONSTER_GEAR_DROPS } from './monster-drops.catalog';
import type { BattleInitConfig } from '../runtime/battle-init';

/** 以固定種子連續擊殺首領，回傳每次擊殺掉出裝備的比例（%）。 */
function bossGearRate(
  defId: string,
  tier: 'mini' | 'mvp',
  trials: number,
  difficulty: DifficultyConfig = DEFAULT_DIFFICULTY,
  legacy = false,
): number {
  let hits = 0;
  for (let trial = 0; trial < trials; trial++) {
    const character = createCharacter(
      { name: 'Tester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: `boss-${trial}`, createdAt: 1, characters: [] },
    );
    const config: BattleInitConfig = {
      character,
      stash: normalizeAccountStash({}),
      stageId: 'prontera',
      difficulty,
      mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
      rng: createMulberry32(1000 + trial),
      ...(legacy ? { bossLootRules: false } : {}),
    };
    const sim = createBattleSimulator();
    sim.init(config);
    sim.spawnTestMonster({ defId, x: 1300, y: 1200, hp: 1, tier });
    sim.applyCheat({ kind: 'kill' } as never);
    sim.drainEvents();
    if (sim.getState().pickups.some((pickup) => pickup.kind === 'gear')) hits += 1;
  }
  return (hits / trials) * 100;
}

/** 原作 `ry()` 對單件裝備的機率，用來核對新版公式。 */
function referenceEntryRate(rate: number, hasAttack: boolean): number {
  if (hasAttack) return 0.05 * 3;
  const s = Math.min(1, Math.max(0, (Math.log(rate) - Math.log(2)) / (Math.log(2000) - Math.log(2))));
  return (0.1 + 0.05 * s) * 3;
}

describe('首領裝備掉落（使用者：首領不是必掉裝備）', () => {
  it('單件機率沿用原作 ry 公式，且不因取整變成 1', () => {
    for (const entry of MONSTER_GEAR_DROPS['mastering'] ?? []) {
      const expected = referenceEntryRate(entry.rate, false);
      expect(gearDropRate(entry.rate, true, false)).toBeCloseTo(expected, 6);
      expect(gearDropRate(entry.rate, true, false)).toBeLessThan(1);
    }
  });

  it('預設難度下首領裝備掉落率符合原作公式，且不是必掉', () => {
    const mastering = bossGearRate('mastering', 'mvp', 600);
    const eclipse = bossGearRate('eclipse', 'mini', 600);
    // 原作公式：mastering ≈ 78.8%、eclipse ≈ 64.0%（1 - Π(1 - ry)）。
    expect(mastering).toBeGreaterThan(72);
    expect(mastering).toBeLessThan(85);
    expect(eclipse).toBeGreaterThan(57);
    expect(eclipse).toBeLessThan(71);
  });

  it('新局續玩快照與舊快照各自保留旗標', () => {
    const character = createCharacter(
      { name: 'Tester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'flag-run', createdAt: 1, characters: [] },
    );
    const config: BattleInitConfig = {
      character,
      stash: normalizeAccountStash({}),
      stageId: 'prontera',
      difficulty: DEFAULT_DIFFICULTY,
      rng: createMulberry32(7),
    };
    const sim = createBattleSimulator();
    sim.init(config);
    const snapshot = sim.toSnapshot(1);
    expect(snapshot.bossLootRules).toBe(1);

    const resumed = createBattleSimulator();
    resumed.fromSnapshot(snapshot, config);
    expect(resumed.toSnapshot().bossLootRules).toBe(1);

    // 缺少旗標的舊快照維持原作的高難度飽和規則。
    const legacy = createBattleSimulator();
    legacy.fromSnapshot({ ...snapshot, bossLootRules: undefined }, config);
    expect(legacy.toSnapshot().bossLootRules).toBeUndefined();
  });

  it('難度拉滿時最多 90%，不再變成必掉；設回舊規則才重現原本的 100%', () => {
    const maxed = { count: 3.5, damage: 1.75, hp: 2.5, speed: 1.75, events: 2.5 } as DifficultyConfig;
    const rate = bossGearRate('mastering', 'mvp', 600, maxed);
    expect(rate).toBeLessThanOrEqual(BOSS_GEAR_CHANCE_MAX * 100 + 2);
    expect(rate).toBeGreaterThan(BOSS_GEAR_CHANCE_MAX * 100 - 8);

    const legacy = bossGearRate('mastering', 'mvp', 600, maxed, true);
    expect(legacy).toBe(100);
  });
});
