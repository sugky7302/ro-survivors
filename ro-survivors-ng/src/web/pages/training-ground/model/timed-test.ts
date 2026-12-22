import type { BattleSkillDamageEntry } from '@game/stages';

export const TIMED_TEST_MS = 300_000;
export const TIMED_TEST_BIN_MS = 30_000;

/** 限時測試期間單一來源造成的傷害。 */
export interface TimedTestSkill {
  readonly skillId: string;
  readonly damage: number;
}

/** 限時測試的即時或最終統計。 */
export interface TimedTestReport {
  readonly remainingSec: number;
  readonly total: number;
  readonly dps: number;
  readonly bins: readonly number[];
  readonly skills: readonly TimedTestSkill[];
  readonly done: boolean;
}

/**
 * 以開始時的傷害紀錄為基準，統計五分鐘內新增的傷害。
 * 依戰鬥時鐘計時，暫停時不倒數。傷害計入取樣當下的 30 秒區間。
 */
export class TimedTest {
  private readonly baseline: ReadonlyMap<string, number>;
  private readonly bins: number[] = Array.from({ length: TIMED_TEST_MS / TIMED_TEST_BIN_MS }, () => 0);
  private counted = 0;
  private finished: TimedTestReport | undefined;

  /** 記下開始時間與當下的累計傷害作為基準。 */
  constructor(private readonly startMs: number, entries: readonly BattleSkillDamageEntry[]) {
    this.baseline = new Map(entries.map(entry => [entry.skillId, entry.totalDamage]));
  }

  /** 加入目前的累計傷害。時間到後固定回傳最終統計。 */
  sample(elapsedMs: number, entries: readonly BattleSkillDamageEntry[]): TimedTestReport {
    if (this.finished) return this.finished;
    const passed = Math.max(0, elapsedMs - this.startMs);
    const skills = entries
      .map(({ skillId, totalDamage }) => ({ skillId, damage: totalDamage - (this.baseline.get(skillId) ?? 0) }))
      .filter(skill => skill.damage > 0)
      .sort((a, b) => b.damage - a.damage);
    const total = skills.reduce((sum, skill) => sum + skill.damage, 0);
    const bin = Math.min(this.bins.length - 1, Math.floor(passed / TIMED_TEST_BIN_MS));
    this.bins[bin]! += total - this.counted;
    this.counted = total;
    const done = passed >= TIMED_TEST_MS;
    const report: TimedTestReport = {
      remainingSec: Math.ceil(Math.max(0, TIMED_TEST_MS - passed) / 1000),
      total,
      dps: total / Math.max(1, Math.min(passed, TIMED_TEST_MS) / 1000),
      bins: [...this.bins],
      skills,
      done,
    };
    if (done) this.finished = report;
    return report;
  }
}
