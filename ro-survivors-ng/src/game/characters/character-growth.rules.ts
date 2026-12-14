import { getJob, isJobId } from '../jobs/jobs.rules';
import { JobId } from '../jobs/job.constants';
import { activeAdvancement, type AdvancedProfile } from './advancement';
import type { CharacterStats, PrimaryStat } from './character.types';

// 來源：build/soul_linker-JI7_ZzFw.js 的 RQ、XK、NQ()、VQ()、yJ()、NP()、dU()。
export const BASE_LEVEL_CAP = 99;
export const JOB_LEVEL_CAP = { 1: 50, 2: 50, 3: 70 } as const;
export const CURRENT_LEVEL_RULES = 5;
export const STAT_MINIMUM = 1;
export const STAT_MAXIMUM = 99;
export const PRIMARY_STATS = ['str', 'agi', 'vit', 'int', 'dex', 'luk'] as const;

/** 建立尚未分配點數的六項素質，每次都回傳獨立物件。 */
export function initialStats(): CharacterStats {
  return { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
}

/** 計算目前素質再提高一點所需的點數，每十級增加一點成本。 */
export function statUpgradeCost(current: number): number {
  return Math.floor((current - 1) / 10) + 2;
}

/** 依角色等級累計可配置的總點數，包含初始配額。 */
export function statBudget(level: number): number {
  let points = 48;
  for (let previous = 1; previous < level; previous++) points += Math.floor(previous / 5) + 3;
  return points;
}

/** 扣除各項素質的歷次升級成本，負值表示超出配額。 */
export function remainingStatPoints(level: number, stats: CharacterStats): number {
  let remaining = statBudget(level);
  for (const stat of PRIMARY_STATS) {
    for (let value = STAT_MINIMUM; value < stats[stat]; value++) remaining -= statUpgradeCost(value);
  }
  return remaining;
}

/** 同時檢查單項上限與剩餘點數是否足夠。 */
export function canRaiseStat(level: number, stats: CharacterStats, stat: PrimaryStat): boolean {
  return stats[stat] < STAT_MAXIMUM && remainingStatPoints(level, stats) >= statUpgradeCost(stats[stat]);
}

// 來源：build/main-B5fPZH1M.js 的 aG() 配點流程，由呼叫端提供亂數。
/** 依序消耗外部提供的亂數配點。樣本不足或超出零到一的半開區間時拋出錯誤。 */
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

/** 依目前基本等級計算下一級的整數經驗門檻。 */
export function baseExperienceToNext(level: number): number {
  return Math.round(30 * level * level * 1.07 ** level);
}

/** 覺醒只看本人的城堡紀錄，不另存旗標或借用帳號進度。 */
export type GrowthProfile = AdvancedProfile & {
  readonly promotion?: string | null;
  readonly stagesCleared?: readonly string[];
};

/** 忍者與神槍手走覺醒路線，其他擴充職仍須轉職。 */
export function canAwaken(hero?: GrowthProfile): boolean {
  return !!hero && !hero.promotion && (hero.job === JobId.Ninja || hero.job === JobId.Gunslinger);
}

/** 舊角色首次讀取時即可由本人通關紀錄判定覺醒。 */
export function isAwakened(hero?: GrowthProfile): boolean {
  return canAwaken(hero) && hero?.stagesCleared?.includes('prt_castle') === true;
}

/** 依目前職業與本人覺醒紀錄判定戰鬥職階，進階二轉仍屬二階。 */
export function combatRank(hero?: GrowthProfile): 1 | 2 {
  const job = hero?.promotion ?? hero?.job;
  return isAwakened(hero) || (job && isJobId(job) && getJob(job)?.rank === 2) ? 2 : 1;
}

/** 覺醒後從 Job 51 重用一轉經驗表，進階二轉仍按實際等級計算。 */
export function jobExperienceToNext(level: number, hero?: GrowthProfile): number {
  const scaledLevel = 0.47 * (level > 50 && isAwakened(hero) ? level - 50 : level);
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
/** 累加有效的非負經驗並逐級扣除門檻。到達上限後清除餘額。 */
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

/** 記錄基本與職業兩條成長曲線的等級和未使用經驗。 */
interface GrowthState {
  readonly level: number;
  readonly exp: number;
  readonly jobLevel: number;
  readonly jobExp: number;
}

/** 以舊版門檻換算存檔的基本等級進度比例，僅供遷移使用。 */
function legacyBaseRequirement(level: number, rules: number): number {
  if (rules < 2) return 80 + 45 * (level - 1);
  const requirement = 34.375 + 11.25 * (level - 1);
  return Math.round(rules < 3 ? requirement : 4 * requirement);
}

// 來源：build/main-B5fPZH1M.js 的 BI()；舊曲線取自 soul_linker-JI7_ZzFw.js 的 KQ()、WQ()、$Q()、UQ()。
/** 依存檔的規則版本換算兩條成長曲線，套用當前職業等級上限。 */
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
  /** 換算舊版職業經驗比例時使用當時的門檻。 */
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

/** 進階與覺醒延長原職業的等級上限，不改變關卡經驗的職階偏移。 */
export function jobLevelLimit(hero: GrowthProfile | undefined, rank: keyof typeof JOB_LEVEL_CAP): number {
  return isAwakened(hero) || (hero && activeAdvancement(hero)) ? 100 : JOB_LEVEL_CAP[rank];
}
