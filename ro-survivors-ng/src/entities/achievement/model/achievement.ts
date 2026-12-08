import type { JobId } from '@entities/job/@x/achievement';
import { ACHIEVEMENT_CATEGORIES, ACHIEVEMENT_DEFINITIONS, ACHIEVEMENT_PERKS } from './data/achievement-catalog.data';

export const ACHIEVEMENT_STORAGE_KEY = 'ro-survivors.achievements.v1';
export const FOCUS_WEIGHT_MULTIPLIER = 3;
export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number]['id'];
export type PerkId = (typeof ACHIEVEMENT_PERKS)[number]['id'];

/** 帳號成就與獎勵。染色接受舊版編號及原作名稱。 */
export interface AchievementProgress {
  readonly kills: Readonly<Record<string, number>>;
  readonly totalKills: number;
  readonly runs: number;
  readonly wins: number;
  readonly stages: readonly string[];
  readonly promotions: readonly string[];
  readonly jobs: readonly string[];
  readonly maxLevel: number;
  readonly maxJobLevel: number;
  readonly perks: Readonly<Partial<Record<PerkId, number>>>;
  readonly perksOff: readonly string[];
  readonly seen: readonly string[];
  readonly dyes: readonly (number | string)[];
}

/** 成就計數所需的角色等級、歷史進度及場次紀錄。 */
export interface AchievementCharacter {
  readonly id: string;
  readonly dev?: unknown;
  readonly job: JobId | 'novice';
  readonly promotion?: JobId;
  readonly level: number;
  readonly jobLevel: number;
  readonly standalonePromotion?: { readonly baseJobLevel: number };
  readonly stagesCleared?: readonly string[];
  readonly mvpsDefeated?: readonly string[];
  readonly record: { readonly totalKills: number; readonly runs: number; readonly wins: number };
}

export interface AchievementInputs {
  // 呼叫端僅提供成就可計入的非隱藏寵物 ID。
  readonly pets: readonly string[];
  readonly loyalPets: readonly string[];
}

type Counter = 'maxLevel' | 'maxJobLevel' | 'totalKills' | 'runs' | 'wins';
type List = 'stages' | 'promotions' | 'jobs' | 'pets' | 'loyalPets';
type Measure =
  | { readonly kind: 'field'; readonly field: Counter }
  | { readonly kind: 'count'; readonly field: List; readonly ids?: readonly string[] }
  | { readonly kind: 'kills' | 'distinct-kills'; readonly ids: readonly string[] };

export type AchievementVariable = string | number |
  { readonly monsterId: string } | { readonly monsterIds: readonly string[] };

export interface AchievementDefinition {
  readonly category: AchievementCategory;
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly points: number;
  readonly goal: number;
  readonly measure: Measure;
  readonly vars: Readonly<Partial<Record<string, AchievementVariable>>>;
  readonly reward?: number;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDefinition[] = ACHIEVEMENT_DEFINITIONS;
const perks = new Map<PerkId, (typeof ACHIEVEMENT_PERKS)[number]>(ACHIEVEMENT_PERKS.map((perk) => [perk.id, perk]));
const emptyInputs: AchievementInputs = { pets: [], loyalPets: [] };
const unique = <T>(values: readonly T[]) => [...new Set(values)];

export const SHADOW_DYE = 'Shadow';
const DYE_NAMES = new Map([[23, 'Black Guard'], [31, SHADOW_DYE], [32, 'Blood Savage'], [33, 'Bronze Sentry']]);

/** 轉換舊版染色編號，並依一般角色的頭目紀錄補登 Shadow 染色。 */
export function progressionDyes(
  saved: unknown,
  characters: readonly Pick<AchievementCharacter, 'id' | 'dev' | 'mvpsDefeated'>[] = [],
): readonly (number | string)[] {
  const dyes = Array.isArray(saved) ? saved.flatMap<number | string>((dye: unknown) => {
    if (typeof dye === 'string' && dye) return [dye];
    if (typeof dye === 'number' && Number.isSafeInteger(dye) && dye >= 0) return [DYE_NAMES.get(dye) ?? dye];
    return [];
  }) : [];
  if (characters.some((char) => char.id !== 'dev' && !char.dev && char.mvpsDefeated?.includes('dark_snake_lord'))) {
    dyes.push(SHADOW_DYE);
  }
  return unique(dyes);
}

/** 由角色記錄合併成就進度，保留已達到的一轉與二轉職業等級。 */
export function normalizeAchievements(
  saved: Partial<AchievementProgress> = {}, characters: readonly AchievementCharacter[] = [],
): AchievementProgress {
  const eligible = characters.filter(({ id }) => id !== 'dev');
  const sum = (field: 'totalKills' | 'runs' | 'wins') =>
    eligible.reduce((total, { record }) => total + record[field], 0);
  const kills = { ...saved.kills };
  for (const character of eligible) {
    for (const id of character.mvpsDefeated ?? []) {
      if (!id || id === '__proto__' || id === 'constructor' || id === 'prototype') continue;
      kills[id] = Math.max(kills[id] ?? 0, 1);
    }
  }
  return {
    kills, totalKills: saved.totalKills ?? sum('totalKills'), runs: saved.runs ?? sum('runs'),
    wins: saved.wins ?? sum('wins'),
    stages: unique([...(saved.stages ?? []), ...eligible.flatMap(({ stagesCleared }) => stagesCleared ?? [])]),
    promotions: unique([...(saved.promotions ?? []), ...eligible.flatMap(({ promotion }) => promotion ? [promotion] : [])]),
    jobs: unique([...(saved.jobs ?? []), ...eligible.filter(({ record }) => record.runs > 0).map(({ job }) => job)]),
    maxLevel: eligible.reduce((max, { level }) => Math.max(max, level), saved.maxLevel ?? 0),
    maxJobLevel: eligible.reduce((max, { jobLevel, standalonePromotion }) => {
      const priorLevel = standalonePromotion?.baseJobLevel ?? 0;
      return Math.max(max, jobLevel, Number.isSafeInteger(priorLevel) ? priorLevel : 0);
    }, saved.maxJobLevel ?? 0),
    perks: { ...saved.perks }, perksOff: [...(saved.perksOff ?? [])],
    seen: [...(saved.seen ?? [])], dyes: progressionDyes(saved.dyes, eligible),
  };
}

export interface AchievementRun {
  readonly characterId: string;
  readonly job: JobId;
  readonly kills: number;
  readonly win: boolean;
  readonly skipped?: boolean;
  readonly killsBy?: Readonly<Record<string, number>>;
  readonly mvps?: readonly string[];
}

export function settleAchievementRun(progress: AchievementProgress, run: AchievementRun): AchievementProgress {
  if (run.skipped || run.characterId === 'dev') return progress;
  const killsBy = run.killsBy ?? {};
  const kills = new Map(Object.entries(progress.kills));
  for (const [id, count] of Object.entries(killsBy)) {
    if (id === '__proto__' || id === 'constructor' || id === 'prototype') continue;
    kills.set(id, (kills.get(id) ?? 0) + count);
  }
  for (const id of run.mvps ?? []) {
    if (id === '__proto__' || id === 'constructor' || id === 'prototype') continue;
    if (!Object.hasOwn(killsBy, id) || !killsBy[id]) kills.set(id, (kills.get(id) ?? 0) + 1);
  }
  return {
    ...progress, kills: Object.fromEntries(kills), totalKills: progress.totalKills + run.kills,
    runs: progress.runs + 1, wins: progress.wins + (run.win ? 1 : 0), jobs: unique([...progress.jobs, run.job]),
  };
}

function killCount(progress: AchievementProgress, id: string): number {
  return Object.hasOwn(progress.kills, id) ? progress.kills[id] : 0;
}

export function measureAchievement(
  definition: AchievementDefinition, progress: AchievementProgress, inputs: AchievementInputs = emptyInputs,
): number {
  const rule = definition.measure;
  switch (rule.kind) {
    case 'field': return progress[rule.field];
    case 'kills': return rule.ids.reduce((sum, id) => sum + killCount(progress, id), 0);
    case 'distinct-kills': return rule.ids.filter((id) => killCount(progress, id) > 0).length;
    case 'count': {
      const values = rule.field === 'pets' || rule.field === 'loyalPets' ? inputs[rule.field] : progress[rule.field];
      const matching = rule.ids ? values.filter((id) => rule.ids?.includes(id)) : values;
      return new Set(matching).size;
    }
  }
}

export function completedAchievements(
  progress: AchievementProgress, inputs: AchievementInputs = emptyInputs,
): readonly AchievementDefinition[] {
  return ACHIEVEMENT_CATALOG.filter((definition) => measureAchievement(definition, progress, inputs) >= definition.goal);
}

export function unseenAchievements(progress: AchievementProgress, inputs?: AchievementInputs): readonly AchievementDefinition[] {
  const seen = new Set(progress.seen);
  return completedAchievements(progress, inputs).filter(({ id }) => !seen.has(id));
}

export function markAchievementsSeen(progress: AchievementProgress, inputs?: AchievementInputs): AchievementProgress {
  const unseen = unseenAchievements(progress, inputs);
  return unseen.length ? { ...progress, seen: unique([...progress.seen, ...unseen.map(({ id }) => id)]) } : progress;
}

// 來源：build/main-B5fPZH1M.js 的 MI()。
/** 依原作名稱登記染色，重複發放時保留既有進度。 */
export function unlockAchievementDye(progress: AchievementProgress, dye: number | string): AchievementProgress {
  const current = progressionDyes(progress.dyes);
  const dyes = progressionDyes([...current, dye]);
  return dyes.length > current.length ? { ...progress, dyes } : progress;
}

function perkRank(progress: AchievementProgress, id: PerkId): number {
  const rank = progress.perks[id] ?? 0;
  return Number.isSafeInteger(rank) ? Math.max(0, Math.min(rank, perks.get(id)?.cost.length ?? 0)) : 0;
}

export function achievementPoints(progress: AchievementProgress, inputs?: AchievementInputs): { earned: number; spent: number; available: number } {
  const earned = completedAchievements(progress, inputs).reduce((sum, { points }) => sum + points, 0);
  const spent = ACHIEVEMENT_PERKS.reduce((sum, { id, cost }) =>
    sum + cost.slice(0, perkRank(progress, id)).reduce((total, value) => total + value, 0), 0);
  return { earned, spent, available: earned - spent };
}

export function buyAchievementPerk(progress: AchievementProgress, id: PerkId, inputs?: AchievementInputs): AchievementProgress {
  const rank = perkRank(progress, id);
  const cost: number | undefined = perks.get(id)?.cost[rank];
  if (cost === undefined || achievementPoints(progress, inputs).available < cost) return progress;
  return { ...progress, perks: { ...progress.perks, [id]: rank + 1 } };
}

export function activeAchievementPerks(progress: AchievementProgress): Readonly<Record<PerkId, number>> {
  const ranks = ACHIEVEMENT_PERKS.map(({ id }) => [id, progress.perksOff.includes(id) ? 0 : perkRank(progress, id)]);
  return Object.fromEntries(ranks) as Record<PerkId, number>;
}
