import { REGION_ACHIEVEMENTS } from './region-achievements';
import { TOWER_DYE_REWARDS } from '../cosmetics/tower-dyes.catalog';
import { PET_CATALOG, PET_INTIMACY_TIERS, type PetCollection } from '../pets';
import { SHADOW_DYE } from './achievement.constants';
import type { AchievementCharacter, AchievementInputs, AchievementProgress, AchievementRun, RoomSlots } from './achievement.types';
import { ACHIEVEMENT_DEFINITIONS, ACHIEVEMENT_PERKS } from './achievements.catalog';
import type { AchievementDefinition, PerkId } from './achievement-catalog.schema';

export const ACHIEVEMENT_CATALOG: readonly AchievementDefinition[] = [...ACHIEVEMENT_DEFINITIONS, ...REGION_ACHIEVEMENTS];
const perks = new Map<PerkId, (typeof ACHIEVEMENT_PERKS)[number]>(ACHIEVEMENT_PERKS.map((perk) => [perk.id, perk]));
const emptyInputs: AchievementInputs = { pets: [], loyalPets: [] };
/** 合併角色與帳號紀錄時，依首次出現的順序去除重複值。 */
const unique = <T>(values: readonly T[]) => [...new Set(values)];

const DYE_NAMES = new Map<number, string>([
  [31, SHADOW_DYE],
  ...TOWER_DYE_REWARDS.map(({ dyeId, name }) => [dyeId, name] as const),
]);

/** 依目錄順序統計一般寵物與忠誠寵物。隱藏寵物即使解鎖也不計入成就。 */
export function petAchievementInputs(collection: PetCollection | undefined): AchievementInputs {
  const pets = collection?.pets;
  const unlocked = PET_CATALOG.filter(({ id, secret }) => !secret && pets?.[id]);
  return {
    pets: unlocked.map(({ id }) => id),
    loyalPets: unlocked
      .filter(({ id }) => (pets?.[id]?.intimacy ?? 0) >= PET_INTIMACY_TIERS[2].min)
      .map(({ id }) => id),
  };
}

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
  /** 帳號缺少累計數值時，以可計入的角色紀錄補算。 */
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
    ...(saved.roomSlots && { roomSlots: slotRanks(saved.roomSlots) }),
    ...(saved.trialRoomSlots && { trialRoomSlots: slotRanks(saved.trialRoomSlots) }),
    perks: { ...saved.perks }, perksOff: [...(saved.perksOff ?? [])],
    seen: [...(saved.seen ?? [])], dyes: progressionDyes(saved.dyes, eligible),
  };
}

/** 累加一次有效結算。呼叫端須避免重複結算同一場次。 */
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
  if (!run.cheated && run.stage === 'louyang') {
    for (const goal of REGION_ACHIEVEMENTS) {
      const key = goal.measure.ids[0];
      const id = key.split(':')[1]!;
      const count = killsBy[id] ?? (run.mvps?.includes(id) ? 1 : 0);
      if (count > 0) kills.set(key, (kills.get(key) ?? 0) + count);
    }
  }
  return {
    ...progress, kills: Object.fromEntries(kills), totalKills: progress.totalKills + run.kills,
    runs: progress.runs + 1, wins: progress.wins + (run.win ? 1 : 0), jobs: unique([...progress.jobs, run.job]),
  };
}

/** 僅讀取擊殺表自身的紀錄。缺少的怪物一律以零次計。 */
function killCount(progress: AchievementProgress, id: string): number {
  return Object.hasOwn(progress.kills, id) ? progress.kills[id] : 0;
}

/** 依目標規則計算目前進度。寵物類目標需另提供收藏統計。 */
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

/** 依目錄順序列出已達目標的成就。 */
export function completedAchievements(
  progress: AchievementProgress, inputs: AchievementInputs = emptyInputs,
): readonly AchievementDefinition[] {
  return ACHIEVEMENT_CATALOG.filter((definition) => measureAchievement(definition, progress, inputs) >= definition.goal);
}

/** 列出已完成但尚未標記為已讀的成就。 */
export function unseenAchievements(progress: AchievementProgress, inputs?: AchievementInputs): readonly AchievementDefinition[] {
  const seen = new Set(progress.seen);
  return completedAchievements(progress, inputs).filter(({ id }) => !seen.has(id));
}

/** 將目前已完成的成就標為已讀。沒有新成就時保留原紀錄。 */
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

/** 將已購買階級限制在費用表範圍內，無效紀錄視為零階。 */
function perkRank(progress: AchievementProgress, id: PerkId): number {
  const rank = progress.perks[id] ?? 0;
  return Number.isSafeInteger(rank) ? Math.max(0, Math.min(rank, perks.get(id)?.cost.length ?? 0)) : 0;
}

/** 計算已取得、已花費與可用點數。停用特權不會退還點數。 */
export function achievementPoints(progress: AchievementProgress, inputs?: AchievementInputs): { earned: number; spent: number; available: number } {
  const earned = completedAchievements(progress, inputs).reduce((sum, { points }) => sum + points, 0);
  const spent = ACHIEVEMENT_PERKS.reduce((sum, { id, cost }) =>
    sum + cost.slice(0, perkRank(progress, id)).reduce((total, value) => total + value, 0), roomSlotSpent(progress, 'account'));
  return { earned, spent, available: earned - spent };
}

/** 在點數足夠時購買下一階。滿階或餘額不足時保留原紀錄。 */
export function buyAchievementPerk(progress: AchievementProgress, id: PerkId, inputs?: AchievementInputs): AchievementProgress {
  const rank = perkRank(progress, id);
  const cost: number | undefined = perks.get(id)?.cost[rank];
  if (cost === undefined || achievementPoints(progress, inputs).available < cost) return progress;
  return { ...progress, perks: { ...progress.perks, [id]: rank + 1 } };
}

/** 回傳各項特權在戰鬥中生效的階級。已停用的項目以零階計。 */
export function activeAchievementPerks(progress: AchievementProgress): Readonly<Record<PerkId, number>> {
  const ranks = ACHIEVEMENT_PERKS.map(({ id }) => [id, progress.perksOff.includes(id) ? 0 : perkRank(progress, id)]);
  return Object.fromEntries(ranks) as Record<PerkId, number>;
}

/** 只看帳號已購階級。停用局內能力、耗盡局內次數或單獨購買強化放逐都不改變資格。 */
export function expeditionBanishAccess(progress: AchievementProgress) {
  return { unlocked: perkRank(progress, 'banish') >= 1, cost: perks.get('banish')!.cost[0] };
}

const slotCosts = { designated: [5, 10, 20], banished: [3, 5, 8, 12, 15] } as const;

/** 將舊存檔的名額限制在可購買範圍，無效數字不占用點數。 */
function slotRanks(saved?: RoomSlots): RoomSlots {
  const { designated = 0, banished = 0 } = saved ?? {};
  return {
    designated: Number.isSafeInteger(designated) ? Math.max(0, Math.min(designated, slotCosts.designated.length)) : 0,
    banished: Number.isSafeInteger(banished) ? Math.max(0, Math.min(banished, slotCosts.banished.length)) : 0,
  };
}

/** 正式帳號的首格放逐沿用既有放逐特權，成就總額已另計該階費用。 */
function roomSlotSpent(progress: AchievementProgress, wallet: 'trial' | 'account'): number {
  const ranks = slotRanks(wallet === 'trial' ? progress.trialRoomSlots : progress.roomSlots);
  const firstPaid = wallet === 'account' && expeditionBanishAccess(progress).unlocked;
  return [...slotCosts.designated.slice(0, ranks.designated), ...slotCosts.banished.slice(firstPaid ? 1 : 0, ranks.banished)]
    .reduce<number>((sum, cost) => sum + cost, 0);
}

/** 讀取格數與下一格價格。試玩另給 78 點，完全獨立於實際成就與局內次數。 */
export function roomSlotAccess(progress: AchievementProgress, wallet: 'trial' | 'account', inputs?: AchievementInputs) {
  const ranks = slotRanks(wallet === 'trial' ? progress.trialRoomSlots : progress.roomSlots);
  const designated = ranks.designated;
  const inherited = wallet === 'account' && expeditionBanishAccess(progress).unlocked;
  const banished = Math.max(ranks.banished, inherited ? 1 : 0);
  return {
    designated, banished,
    next: { designated: slotCosts.designated[designated], banished: slotCosts.banished[banished] },
    available: wallet === 'trial' ? 78 - roomSlotSpent(progress, wallet) : achievementPoints(progress, inputs).available,
  };
}

/** 僅購買畫面所示的下一格。重複操作、已滿或點數不足時原樣回傳。 */
export function buyRoomSlot(
  progress: AchievementProgress, wallet: 'trial' | 'account', kind: keyof RoomSlots, expectedRank: number, inputs?: AchievementInputs,
): AchievementProgress {
  const access = roomSlotAccess(progress, wallet, inputs);
  const cost = access.next[kind];
  if (expectedRank !== access[kind] || cost === undefined || cost > access.available) return progress;
  if (wallet === 'account' && kind === 'banished' && expectedRank === 0) return buyAchievementPerk(progress, 'banish', inputs);
  const ranks = { designated: access.designated, banished: access.banished, [kind]: expectedRank + 1 };
  return wallet === 'trial' ? { ...progress, trialRoomSlots: ranks } : { ...progress, roomSlots: ranks };
}
