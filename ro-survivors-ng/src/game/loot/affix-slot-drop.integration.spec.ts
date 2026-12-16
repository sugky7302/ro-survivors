import { describe, expect, it, vi } from 'vitest';
import { normalizeAccountStash, type GearInstance } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { getEquipmentById } from '../equipment/equipment.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { isRunSnapshotV1 } from '../saves/run-session/snapshot-codec';
import { createBattleSimulator } from '../runtime/battle-simulator';
import { BattlePickupKind } from '../events/loot';
import type { BattleInitConfig } from '../runtime/battle-init';
import { createMulberry32 } from '@engine';
import { rollDroppedGearInstance, type RuntimePickup } from './loot-system';
import { computeBattleStats } from '../characters/stats/compute-battle-stats';

/** 建立可驗證裝備效果及地面拾取的固定戰鬥。 */
function makeConfig(gear?: GearInstance): BattleInitConfig {
  const hero = createCharacter(
    { name: 'Tester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'affix-hero', createdAt: 1, characters: [] },
  );
  return {
    character: gear ? { ...hero, equipped: { weapon: gear.uid } } : hero,
    stash: normalizeAccountStash({ inventory: gear ? [gear] : [] }),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    seed: 1337,
    rng: createMulberry32(1337),
  };
}

/** 呼叫正常撿取處理，將地面裝備寫入本局戰利品與揭曉事件。 */
function pickGear(sim: ReturnType<typeof createBattleSimulator>, itemId: number, quality = 3) {
  const { x, y } = sim.getState().player;
  const entry: RuntimePickup = {
    id: 101, x, y, value: 0, kind: BattlePickupKind.Gear, itemId, quality,
    magnetizing: false, vacuum: true, dead: false,
  };
  const target = sim as unknown as { collectPickup(pickup: RuntimePickup): void };
  target.collectPickup(entry);
  return sim.drainEvents().find((event) => event.type === 'drop_reveal');
}

describe('新版一般掉落與戰鬥版本', () => {
  it('實際戰鬥屬性把 T2 暴擊倍率 1.60 加至 1.66，暴擊率保持相同', () => {
    const base = { uid: 'weapon', itemId: 1107, cards: [], tier: 2, affixPoolRules: 1 } as const;
    const added = { ...base, affixes: [{ stat: 'critDmg', value: 0.06 }] };
    const baseline = computeBattleStats({ ...makeConfig(base), runLevel: 1, runItems: {}, passives: {} }).stats;
    const withAffix = computeBattleStats({ ...makeConfig(added), runLevel: 1, runItems: {}, passives: {} }).stats;
    expect(baseline.critMult).toBeCloseTo(1.60);
    expect(withAffix.critMult).toBeCloseTo(1.66);
    expect(withAffix.critChance).toBe(baseline.critChance);
  });

  it('新局及新續玩保留入場裝備、既有規則旗標與已撿取詞綴', () => {
    const affixGear = { uid: 'original', itemId: 1107, cards: [null], affixPoolRules: 1,
      affixes: [{ stat: 'critDmg', value: 0.06 }] } as const;
    const sim = createBattleSimulator();
    const player = sim.init(makeConfig(affixGear)).player;
    expect(pickGear(sim, 2357)).toMatchObject({ affixPoolRules: 2, itemId: 2357 });
    const saved = sim.toSnapshot(1);
    expect(isRunSnapshotV1(saved)).toBe(true);
    expect(isRunSnapshotV1({ ...saved, affixPoolRules: 3 })).toBe(false);
    expect(saved).toMatchObject({
      affixPoolRules: 2, earlyExpRules: 1, damagePotionRules: 1, deityCombatRules: 1, bossLootRules: 1, meatPickupRules: 1,
      affixLoadout: { equipped: { weapon: 'original' }, gear: [affixGear] },
    });
    const resumed = createBattleSimulator();
    const empty = makeConfig();
    expect(resumed.fromSnapshot(saved, empty).player.stats.critMult).toBe(player.stats.critMult);
    expect(resumed.toSnapshot(2).runLoot).toEqual(saved.runLoot);
    expect(pickGear(resumed, 2619)).toMatchObject({ affixPoolRules: 2, itemId: 2619 });
    const replay = createBattleSimulator();
    expect(replay.init({ ...empty, affixPoolRules: true, affixLoadout: saved.affixLoadout }).player.stats.critMult)
      .toBe(player.stats.critMult);
  });

  it('舊續玩和舊重播同種子維持舊詞綴、擲骰次序及後續 RNG', () => {
    const live = createBattleSimulator();
    live.init(makeConfig());
    const { affixPoolRules: _version, affixLoadout: _loadout, ...legacy } = live.toSnapshot(1);
    const continued = createBattleSimulator();
    const replay = createBattleSimulator();
    const continuationRng = vi.fn(createMulberry32(444));
    const replayRng = vi.fn(createMulberry32(444));
    continued.fromSnapshot(legacy, { ...makeConfig(), rng: continuationRng });
    replay.init({ ...makeConfig(), rng: replayRng, affixPoolRules: false });
    const initialRngCalls = continuationRng.mock.calls.length;
    expect(replayRng).toHaveBeenCalledTimes(initialRngCalls);

    const expectedRng = createMulberry32(444);
    for (let i = 0; i < initialRngCalls; i++) expectedRng();
    for (const itemId of [2357, 1107, 2619]) {
      const expected = rollDroppedGearInstance({ uid: 'reference', itemId, quality: 3, tier: 1, itemLevel: 1, rng: expectedRng });
      expect(pickGear(continued, itemId)).toMatchObject({ itemId, affixes: expected.affixes });
      expect(pickGear(replay, itemId)).toMatchObject({ itemId, affixes: expected.affixes });
    }
    expect(continued.toSnapshot(2).affixPoolRules).toBeUndefined();
    expect(replay.toSnapshot(2).affixPoolRules).toBeUndefined();
    expect(continuationRng.mock.calls.length - initialRngCalls).toBe(12);
    expect(replayRng.mock.calls.length - initialRngCalls).toBe(12);
    expect(continuationRng()).toBe(expectedRng());
    expect(replayRng.mock.results.at(-1)?.value).not.toBeUndefined();
    expect(replayRng()).toBe(continuationRng.mock.results.at(-1)?.value);
  });

  it('固定種子重現鋼鐵面具的舊版閃避與普攻，並驗證新版同一產生入口', () => {
    const simulators = [1, 2].map((affixPoolRules) => {
      const sim = createBattleSimulator();
      sim.init({ ...makeConfig(), affixPoolRules: affixPoolRules as 1 | 2 });
      return sim;
    });
    const [old, current] = simulators;
    const itemId = 2292;
    expect(getEquipmentById(itemId)?.slot).toBe('head_low');
    const recorded = old!.toSnapshot(1);
    const resume = createBattleSimulator();
    resume.fromSnapshot(recorded, makeConfig());
    const oldDrop = pickGear(old!, itemId, 4);
    const resumedDrop = pickGear(resume, itemId, 4);
    const currentDrop = pickGear(current!, itemId, 4);
    expect(oldDrop).toMatchObject({ affixPoolRules: 1, affixes: expect.arrayContaining([
      { stat: 'flee', value: 0.01 }, { stat: 'basic', value: 0.05 },
    ]) });
    expect(resumedDrop?.affixes).toEqual(oldDrop?.affixes);
    expect(currentDrop).toMatchObject({ affixPoolRules: 2 });
    const stats = currentDrop?.affixes?.map((affix) => (affix as { stat: string }).stat);
    // 前五欄為部位詞綴，傳說另有第六欄指定技能或普攻傷害。
    expect(stats).toHaveLength(6);
    expect(stats!.slice(0, 5)).not.toContain('flee');
    expect(stats!.slice(0, 5)).not.toContain('basic');
    expect(new Set(stats!.slice(0, 5)).size).toBe(5);
    expect(['skill', 'basic']).toContain(stats![5]);
    expect(isRunSnapshotV1(current!.toSnapshot(2))).toBe(true);
  });

  it.each(['prontera', 'endless'] as const)('%s 撿取入口給九部位版本 2，續玩沿用版本', (stageId) => {
    const live = createBattleSimulator();
    const tower = stageId === 'endless' ? { towerStartFloor: 1, towerMaxFloor: 60, towerFloorsMode: true } : {};
    live.init({ ...makeConfig(), stageId, ...tower });
    const copy = createBattleSimulator();
    copy.fromSnapshot(live.toSnapshot(1), { ...makeConfig(), stageId, ...tower });
    for (const id of [1107, 2102, 2357, 2207, 2201, 2292, 2502, 2402, 2603]) {
      const first = pickGear(live, id, 4);
      const second = pickGear(copy, id, 4);
      expect(first).toMatchObject({ itemId: id, affixPoolRules: 2 });
      expect(second).toMatchObject({ itemId: id, affixPoolRules: 2 });
      expect(second?.affixes).toEqual(first?.affixes);
    }
  });

  it('圓盾試行的結果與擲骰維持相同', () => {
    const params = { uid: 'shield', itemId: 2104, quality: 3, tier: 1, itemLevel: 1 } as const;
    const legacy = vi.fn(createMulberry32(33));
    const modern = vi.fn(createMulberry32(33));
    const previous = rollDroppedGearInstance({ ...params, rng: legacy });
    expect(previous.forge).toBeDefined();
    expect(rollDroppedGearInstance({ ...params, rng: modern, affixPoolRules: 1 })).toEqual(previous);
    expect(modern.mock.results).toEqual(legacy.mock.results);
  });
});
