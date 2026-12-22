import { describe, expect, it } from 'vitest';
import type { BattleSkillDamageEntry } from '@game/stages';
import { TIMED_TEST_MS, TimedTest } from './timed-test';

const entry = (skillId: string, totalDamage: number) => ({ skillId, totalDamage }) as BattleSkillDamageEntry;

describe('TimedTest', () => {
  it('扣除開始前的傷害並按 30 秒分段', () => {
    const test = new TimedTest(10_000, [entry('a', 100)]);
    expect(test.sample(20_000, [entry('a', 160)])).toMatchObject({ total: 60, remainingSec: 290, done: false });
    const later = test.sample(45_000, [entry('a', 200), entry('b', 50)]);
    expect(later.bins.slice(0, 3)).toEqual([60, 90, 0]);
    expect(later.skills).toEqual([{ skillId: 'a', damage: 100 }, { skillId: 'b', damage: 50 }]);
  });

  it('五分鐘後固定最終結果', () => {
    const test = new TimedTest(0, []);
    const result = test.sample(TIMED_TEST_MS, [entry('a', 3000)]);
    expect(result).toMatchObject({ done: true, remainingSec: 0, dps: 10 });
    expect(test.sample(TIMED_TEST_MS + 5000, [entry('a', 9000)])).toBe(result);
  });
});
