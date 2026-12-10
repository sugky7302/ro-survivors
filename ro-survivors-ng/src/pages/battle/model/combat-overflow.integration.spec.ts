import { describe, expect, it, vi } from 'vitest';
import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, overflowOutcomes, rollOverflow } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { JobId } from '@entities/job';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';
import { DefaultBattleSimulator } from './simulation/battle-simulator';
import type { BattleEvent, BattleInitConfig } from './battle-state';
import { createMulberry32 } from './deterministic-rng';
import { createRuntimeSkillSlot, tickSkillSlot } from './skills/skill-executor';

/** 與實際戰鬥相同的固定步長。 */
const STEP_MS = 1000 / 60;

/** 由正式模擬器建立場地及確定的戰鬥屬性。 */
function setup(weapon = 1201, legacy = false) {
  const character = createCharacter({
    name: 'Overflow', job: weapon === 1701 ? JobId.Archer : JobId.Thief, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'overflow', createdAt: 1, characters: [] });
  const config: BattleInitConfig = {
    character: { ...character, equipped: { weapon: 'test-weapon' } },
    stash: normalizeAccountStash({ inventory: [{ uid: 'test-weapon', itemId: weapon, cards: [] }] }),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    isStory: true,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
    rng: () => 0.5,
    ...(legacy && { overflowRules: false }),
  };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  return { sim, config };
}

/** 在固定近距離建立可承受大量傷害的靶。 */
function dummy(sim: DefaultBattleSimulator, distance = 35, hp = 100_000): number {
  return sim.spawnTestMonster({
    defId: 'poring', x: 1200 + distance, y: 1200, hp, statuses: { stunMs: 180_000 },
  })!;
}

/** 以相同種子重跑，容許 50% 分布的有限樣本差異。 */
function sample(value: number, maximum = Infinity) {
  const rng = createMulberry32(123456789);
  const result = new Map<number, number>();
  for (let i = 0; i < 4096; i++) {
    const outcome = rollOverflow(value, rng(), maximum);
    result.set(outcome, (result.get(outcome) ?? 0) + 1);
  }
  return result;
}

describe('固定種子的溢出分布', () => {
  it.each([0, 0.5, 1, 1.25, 2, 2.5, 3])('暴擊率 %s 對應相鄰兩個階級', (value) => {
    const expected = overflowOutcomes(value);
    const result = sample(value);
    expect(result).toEqual(sample(value));
    expect([...result.keys()].sort()).toEqual(expected.map(({ count }) => count).sort());
    for (const { count, chance } of expected) {
      expect(Math.abs(result.get(count)! / 4096 - chance)).toBeLessThan(0.025);
    }
  });

  it.each([0.5, 1, 1.5, 2, 2.5, 3, 4])('多重施放率 %s 的總次數最多四次', (value) => {
    const units = Math.min(value, 3);
    const result = sample(value, 3);
    expect([...result.keys()].sort()).toEqual([...new Set([Math.floor(units), Math.ceil(units)])]);
    const mean = [...result].reduce((sum, [extra, count]) => sum + (extra + 1) * count / 4096, 0);
    expect(Math.abs(mean - (1 + units))).toBeLessThan(0.025);
  });

  it('整階邊界及同一次暴擊倍率使用一個取樣', () => {
    expect(rollOverflow(1.25, 0.25)).toBe(1);
    expect(rollOverflow(1.25, 0.24)).toBe(2);
    expect(rollOverflow(2.5, 0.5)).toBe(2);
  });
});

describe('實際技能結算的溢出規則', () => {
  it('短劍出手播放揮擊聲，扣血時另外排入命中聲', () => {
    const { sim } = setup();
    const targetId = dummy(sim);
    const slot = sim['skills'].find(({ isBasic }) => isBasic)!;
    slot.cooldownMs = 0;
    tickSkillSlot(slot, STEP_MS, sim['buildSkillHost'](sim['getBuffSnapshot']()));
    const events = sim.drainEvents();

    expect(sim['monsters'].find(({ id }) => id === targetId)?.hp).toBeLessThan(100_000);
    expect(events.filter(({ type }) => type === 'sfx')).toEqual([
      { type: 'sfx', sound: 'attack_dagger', volume: 0.54 },
      { type: 'sfx', sound: 'hit_fist1', volume: 0.3, limit: 3, minIntervalMs: 50, voiceKey: 'dagger-hit' },
    ]);
  });

  it('在 60 Hz 持續攻擊接近每秒 7.14 次，單次命中依 k 增傷', () => {
    const { sim } = setup();
    dummy(sim);
    const slot = sim['skills'].find(({ isBasic }) => isBasic)!;
    expect(slot.id).toBe('atk_dagger');
    const bounds = { ...sim['stats'], haste: 3.5, critChance: 0, doubleChance: 0 };
    sim['stats'] = bounds;
    const host = sim['buildSkillHost'](sim['getBuffSnapshot']());
    const damage = vi.fn(host.dealDirectDamage);
    const cast = vi.fn(host.emitSkillCast);
    for (let step = 0; step < 3600; step++) {
      tickSkillSlot(slot, STEP_MS, { ...host, dealDirectDamage: damage, emitSkillCast: cast });
    }
    expect(slot.maxCooldownMs).toBe(140);
    expect(cast.mock.calls.length).toBeGreaterThanOrEqual(428);
    expect(cast.mock.calls.length).toBeLessThanOrEqual(429);
    expect(damage.mock.calls.length).toBe(cast.mock.calls.length);
    expect(damage.mock.calls[0]![0].hitContext?.attackMultiplier).toBeCloseTo(1.20);
    sim['stats'] = { ...bounds, haste: 99 };
    expect(sim.getSkillTooltipStats(slot.id)?.overflow?.attack?.damageMultiplier).toBe(3);
  });

  it('自然普攻命中與首次回音可自動念咒，新增回音不連鎖', () => {
    const { sim } = setup();
    const targetId = dummy(sim);
    sim['stats'] = { ...sim['stats'], critChance: 2.5, critMult: 1.5, doubleChance: 3 };
    sim['derived'] = { ...sim['derived'], ext: { ...sim['derived'].ext, hindAlways: 1, hindChance: 1 } };
    const slot = sim['skills'].find(({ isBasic }) => isBasic)!;
    const events: BattleEvent[] = [];
    slot.cooldownMs = 0;
    const host = sim['buildSkillHost'](sim['getBuffSnapshot']());
    tickSkillSlot(slot, STEP_MS, host);
    expect(slot.echoes?.map(({ remainingMs }) => remainingMs)).toEqual([250, 500, 750]);
    slot.cooldownMs = 2000;
    for (let step = 0; step < 60; step++) {
      sim.step(STEP_MS, { moveX: 0, moveY: 0 });
      events.push(...sim.drainEvents());
    }
    expect(sim['monsters'].find(({ id }) => id === targetId)?.hp).toBeLessThan(100_000);
    const actual = events.filter((event) => event.type === 'damage');
    expect(actual.filter(({ skillId }) => skillId === slot.id)).toHaveLength(4);
    expect(actual.filter(({ skillId }) => skillId === 'hindsight')).toHaveLength(2);
    expect(actual.every(({ critTier }) => critTier === 2)).toBe(true);
    expect(slot.echoes).toEqual([]);
  });

  it('投射物保留發動時的倍率，穿透只對各實際命中結算一次', () => {
    /** 發射後取消加速，再記錄穿透的實際傷害。 */
    function fire(haste: number): number[] {
      const { sim } = setup(1701);
      dummy(sim, 40);
      dummy(sim, 100);
      sim['stats'] = { ...sim['stats'], haste, pierceChance: 1, critChance: 0, doubleChance: 0 };
      const slot = sim['skills'][0]!;
      expect(slot.id).toBe('atk_bow');
      slot.cooldownMs = 0;
      tickSkillSlot(slot, STEP_MS, sim['buildSkillHost'](sim['getBuffSnapshot']()));
      sim['stats'] = { ...sim['stats'], haste: 0 };
      slot.cooldownMs = 2000;
      const hits: number[] = [];
      for (let step = 0; step < 30; step++) {
        sim.step(STEP_MS, { moveX: 0, moveY: 0 });
        for (const event of sim.drainEvents()) {
          if (event.type === 'damage' && event.skillId === slot.id) hits.push(event.amount);
        }
      }
      return hits;
    }
    const baseline = fire(0);
    const boosted = fire(6.5);
    expect(baseline).toHaveLength(2);
    expect(boosted).toHaveLength(2);
    for (const [i, amount] of boosted.entries()) expect(amount / baseline[i]!).toBeCloseTo(1.20, 1);
  });

  it.each([
    { doubleChance: 1, expected: [] },
    { doubleChance: 2, expected: [{ type: 'multi_cast', count: 3 }] },
    { doubleChance: 3, expected: [{ type: 'multi_cast', count: 4 }] },
  ])('多重施放率 $doubleChance 只在自然施放送出相應提示', ({ doubleChance, expected }) => {
    const { sim } = setup();
    dummy(sim);
    sim['stats'] = { ...sim['stats'], critChance: 0, doubleChance };
    const slot = sim['skills'][0]!;
    const host = sim['buildSkillHost'](sim['getBuffSnapshot']());
    slot.cooldownMs = 0;
    tickSkillSlot(slot, STEP_MS, host);
    expect(sim.drainEvents().filter((event) => event.type === 'multi_cast')).toEqual(expected);
    slot.cooldownMs = 2000;
    for (let step = 0; step < 53; step++) tickSkillSlot(slot, STEP_MS, host);
    expect(slot.echoes).toEqual([]);
    const echoEvents = sim.drainEvents();
    expect(echoEvents.filter((event) => event.type === 'skill_cast')).toHaveLength(doubleChance);
    expect(echoEvents.some((event) => event.type === 'multi_cast')).toBe(false);
  });

  it('普攻冷卻短於回音延遲時，各輪回音仍保留', () => {
    const { sim } = setup();
    dummy(sim);
    sim['stats'] = { ...sim['stats'], haste: 3.5, critChance: 0, doubleChance: 3 };
    const slot = sim['skills'][0]!;
    const host = sim['buildSkillHost'](sim['getBuffSnapshot']());
    const cast = vi.fn(host.emitSkillCast);
    const skillHost = { ...host, emitSkillCast: cast };
    slot.cooldownMs = 0;
    for (let step = 0; step <= 9; step++) tickSkillSlot(slot, STEP_MS, skillHost);
    expect(slot.casts).toBe(2);
    expect(slot.echoes).toHaveLength(6);
    slot.cooldownMs = 2000;
    for (let step = 0; step < 53; step++) tickSkillSlot(slot, STEP_MS, skillHost);
    expect(slot.echoes).toEqual([]);
    expect(cast).toHaveBeenCalledTimes(8);
  });

  it('新續玩保留回音佇列，缺少規則欄位的舊續玩保留舊公式', () => {
    const { sim, config } = setup();
    dummy(sim);
    sim['stats'] = { ...sim['stats'], doubleChance: 3 };
    const slot = sim['skills'].find(({ isBasic }) => isBasic)!;
    slot.cooldownMs = 0;
    tickSkillSlot(slot, STEP_MS, sim['buildSkillHost'](sim['getBuffSnapshot']()));
    const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
    expect(snapshot.v).toBe(1);
    expect(snapshot.overflowRules).toBe(1);
    const newState = sim.fromSnapshot(snapshot, config);
    expect(newState.player.stats.critMult).toBe(1.5);
    expect(sim['skills'][0]?.echoes?.map(({ remainingMs }) => remainingMs)).toEqual([250, 500, 750]);
    const legacy = sim.fromSnapshot({ ...snapshot, overflowRules: undefined }, config);
    expect(legacy.overflowRules).toBeUndefined();
    expect(legacy.player.stats.critMult).toBe(1.6);
    expect(sim.getSkillTooltipStats(slot.id)?.overflow).toBeUndefined();
    expect(sim.toSnapshot(2).overflowRules).toBeUndefined();
  });
});
