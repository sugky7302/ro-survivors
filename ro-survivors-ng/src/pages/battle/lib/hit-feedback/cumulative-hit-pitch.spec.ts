// @ts-expect-error 測試在 Node.js 執行，Angular 規格的型別環境只載入 Vitest。
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '@entities/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { cumulativeHitSounds } from '../../model/battle-skill-audio';
import { createBattleSimulator } from '../../model/simulation/battle-simulator';
import type { BattleEvent, BattleInitConfig, DamageNumberSeries } from '../../model/battle-state';
import { createMulberry32 } from '../../model/deterministic-rng';
import { cumulativeHitPlaybackRate, CumulativeHitPitch } from './cumulative-hit-pitch';

/** 建立累計傷害及對應音效。音效像正式事件一樣排在傷害前面。 */
function hit(series: DamageNumberSeries, target: number) {
  const sound = { type: 'sfx', sound: 'ef_firehit' } as const;
  const damage = {
    type: 'damage', x: 0, y: 0, amount: 10, crit: false, isPlayerTarget: false, skillId: 'firebolt',
    numberSeries: series, numberTargetId: target,
  } as const;
  cumulativeHitSounds.set(damage, sound);
  return { sound, events: [sound, damage] };
}

/** 固定種子步進火箭術局，每步保存原始事件及其順序。 */
function traceBattle(consume: (events: readonly BattleEvent[]) => void): readonly (readonly BattleEvent[])[] {
  const seed = 373;
  const config: BattleInitConfig = {
    character: {
      ...createCharacter(
        { name: 'Mage', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
        { id: 'pitch-regression', createdAt: 1, characters: [] },
      ),
      stats: { ...initialStats(), luk: 390 },
    },
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    isStory: true,
    overflowRules: true,
    testInitialSkills: ['firebolt'],
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
    seed,
    rng: createMulberry32(seed),
  };
  const sim = createBattleSimulator();
  sim.init(config);
  const snapshot = sim.toSnapshot(1);
  const weapons = snapshot.weapons.map((weapon) => weapon.id === 'firebolt' ? {
    ...weapon,
    history: [
      { aspect: 'cd' as const, rarity: 0, amount: 0.02 },
      { aspect: 'cd' as const, rarity: 0, amount: 0.02 },
    ],
  } : weapon);
  sim.fromSnapshot({ ...snapshot, weapons }, config);
  sim.spawnTestMonster({ defId: 'poring', x: 1340, y: 1200, hp: 100_000, statuses: { stunMs: 10000 } });
  return Array.from({ length: 200 }, () => {
    sim.step(25, { moveX: 0, moveY: 0 });
    const events = sim.drainEvents();
    consume(events);
    return events;
  });
}

describe('累計命中音調', () => {
  it('首段維持原音，每追加一段增加 3%，第 16 段達 1.45 上限', () => {
    expect(cumulativeHitPlaybackRate(1)).toBe(1);
    expect(cumulativeHitPlaybackRate(2)).toBeCloseTo(1.03);
    expect(cumulativeHitPlaybackRate(15)).toBeCloseTo(1.42);
    expect(cumulativeHitPlaybackRate(16)).toBe(1.45);
    expect(cumulativeHitPlaybackRate(100)).toBe(1.45);
  });

  it('獨立追蹤目標與施放，停用音調期間仍累計段數', () => {
    const pitch = new CumulativeHitPitch();
    const cast = { endsAtMs: 100 };
    const a1 = hit(cast, 0);
    const b1 = hit(cast, 1);
    const a2 = hit(cast, 0);
    const anotherCast = hit({ endsAtMs: 100 }, 0);
    expect(pitch.collect([...a1.events, ...b1.events], true)).toBeUndefined();
    expect(pitch.collect(a2.events, false)).toBeUndefined();
    const a3 = hit(cast, 0);
    const b2 = hit(cast, 1);
    const otherSound = { type: 'sfx', sound: 'ef_firehit' } as const;
    const rates = pitch.collect([...a3.events, ...b2.events, otherSound, ...anotherCast.events], true);
    expect(rates?.get(a3.sound)).toBeCloseTo(1.06);
    expect(rates?.get(b2.sound)).toBeCloseTo(1.03);
    expect(rates?.has(otherSound)).toBe(false);
    expect(rates?.has(anotherCast.sound)).toBe(false);
  });

  it('固定種子的逐步事件 SHA-256 與改動前一致，音調只傳入現有的火箭術命中音', () => {
    const pitch = new CumulativeHitPitch();
    const rates: number[] = [];
    const trace = traceBattle((events) => {
      const frameRates = pitch.collect(events, true);
      for (const [event, rate] of frameRates ?? []) {
        expect(event).toMatchObject({ type: 'sfx', sound: 'ef_firehit' });
        expect(events).toContain(event);
        rates.push(rate);
      }
    });
    const baseline = '0fec3634db6ba32097b8fe0acb5ad04aeba2411c5634d8e289975161f2b2e7ea';
    expect(createHash('sha256').update(JSON.stringify(trace)).digest('hex')).toBe(baseline);
    expect(createHash('sha256').update(JSON.stringify(traceBattle((events) => pitch.collect(events, false))))
      .digest('hex')).toBe(baseline);
    expect(rates).toEqual([1.03, 1.06]);
    expect(trace.flat().some((event) => event.type === 'damage' && event.crit)).toBe(true);
  });
});
