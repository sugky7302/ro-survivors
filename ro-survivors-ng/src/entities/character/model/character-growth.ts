import type { CharacterStats, PrimaryStat } from './character.types';

// 來源：build/soul_linker-JI7_ZzFw.js 的 RQ、XK、NQ()、VQ()、yJ()、NP()、dU()。
export const BASE_LEVEL_CAP = 99;
export const JOB_LEVEL_CAP = { 1: 50, 2: 50, 3: 70 } as const;
export const CURRENT_LEVEL_RULES = 5;
export const STAT_MINIMUM = 1;
export const STAT_MAXIMUM = 99;
export const PRIMARY_STATS = ['str', 'agi', 'vit', 'int', 'dex', 'luk'] as const;

export function initialStats(): CharacterStats {
  return { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
}

export function statUpgradeCost(current: number): number {
  return Math.floor((current - 1) / 10) + 2;
}

export function statBudget(level: number): number {
  let points = 48;
  for (let previous = 1; previous < level; previous++) points += Math.floor(previous / 5) + 3;
  return points;
}

export function remainingStatPoints(level: number, stats: CharacterStats): number {
  let remaining = statBudget(level);
  for (const stat of PRIMARY_STATS) {
    for (let value = STAT_MINIMUM; value < stats[stat]; value++) remaining -= statUpgradeCost(value);
  }
  return remaining;
}

export function canRaiseStat(level: number, stats: CharacterStats, stat: PrimaryStat): boolean {
  return stats[stat] < STAT_MAXIMUM && remainingStatPoints(level, stats) >= statUpgradeCost(stats[stat]);
}

// 來源：build/main-B5fPZH1M.js 的 aG() 配點流程，由呼叫端提供亂數。
export function rollStartingStats(draws: readonly number[]): CharacterStats {
  const stats = { ...initialStats() };
  let remaining = statBudget(1);
  for (let index = 0; ; index++) {
    const available = PRIMARY_STATS.filter((stat) => stats[stat] < STAT_MAXIMUM && statUpgradeCost(stats[stat]) <= remaining);
    if (!available.length) return stats;
    const draw = draws[index];
    if (!(draw >= 0 && draw < 1)) throw new Error('配點亂數不足或超出範圍。');
    const stat = available[Math.floor(draw * available.length)];
    remaining -= statUpgradeCost(stats[stat]);
    stats[stat]++;
  }
}

export function baseExperienceToNext(level: number): number {
  return Math.round(30 * level * level * 1.07 ** level);
}

export function jobExperienceToNext(level: number): number {
  const scaledLevel = 0.47 * level;
  return Math.max(10, Math.round(0.75 * 0.47 * 30 * scaledLevel ** 2 * 1.07 ** scaledLevel));
}

/** 將職業等級換算到累計等級時，加入各前置轉職階段的等級上限。 */
export function jobRankOffset(rank: keyof typeof JOB_LEVEL_CAP): number {
  return (rank >= 2 ? JOB_LEVEL_CAP[1] : 0) + (rank >= 3 ? JOB_LEVEL_CAP[2] : 0);
}

/** 目前等級與該級尚未消耗的經驗。 */
export interface LevelProgress {
  readonly level: number;
  readonly exp: number;
}

// 來源：build/main-B5fPZH1M.js 的 Qu()。
export function grantExperience(
  progress: LevelProgress,
  gain: number,
  cap: number,
  toNext: (level: number) => number,
): LevelProgress {
  let level = progress.level;
  let exp = progress.exp + (Number.isFinite(gain) ? Math.max(0, gain) : 0);
  while (level < cap && exp >= toNext(level)) {
    exp -= toNext(level);
    level++;
  }
  return { level, exp: level >= cap ? 0 : exp };
}

interface GrowthState {
  readonly level: number;
  readonly exp: number;
  readonly jobLevel: number;
  readonly jobExp: number;
}

function legacyBaseRequirement(level: number, rules: number): number {
  if (rules < 2) return 80 + 45 * (level - 1);
  const requirement = 34.375 + 11.25 * (level - 1);
  return Math.round(rules < 3 ? requirement : 4 * requirement);
}

// 來源：build/main-B5fPZH1M.js 的 BI()；舊曲線取自 soul_linker-JI7_ZzFw.js 的 KQ()、WQ()、$Q()、UQ()。
export function migrateCharacterGrowth(state: GrowthState, rules: number, jobCap: number): GrowthState {
  let { level, exp, jobLevel, jobExp } = state;
  if (rules < 2 && level > 1) {
    const ratio = exp / legacyBaseRequirement(level, 1);
    level = Math.min(BASE_LEVEL_CAP, 2 * level - 1);
    exp = ratio * legacyBaseRequirement(level, 2);
  }
  if (rules < 3) {
    jobLevel = Math.max(1, Math.min(jobCap, Math.floor((level - 1) / 2)));
    jobExp = 0;
  }
  const legacyJobRequirement = (step: number) => Math.round(20 * step * step * 1.06 ** step);
  if (rules < 4) {
    exp = Math.floor(exp / legacyBaseRequirement(level, Math.max(2, rules)) * baseExperienceToNext(level));
    if (rules === 3) {
      const step = jobLevel - 1;
      jobExp = Math.floor(jobExp / (60 + 40 * step + 2 * step * step) * legacyJobRequirement(jobLevel));
    }
  }
  if (rules < CURRENT_LEVEL_RULES) {
    for (let step = 1; step < jobLevel; step++) jobExp += legacyJobRequirement(step);
    const migrated = grantExperience({ level: 1, exp: 0 }, jobExp, jobCap, jobExperienceToNext);
    jobLevel = migrated.level;
    jobExp = Math.floor(migrated.exp);
  }
  return { level, exp, jobLevel, jobExp };
}
