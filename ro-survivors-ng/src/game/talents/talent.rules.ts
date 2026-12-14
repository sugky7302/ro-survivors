import type { CharacterV1 } from '../characters/character.types';
import type { GearInstance } from '../inventory/account-stash';
import { equippedRuneKeys, RUNE_TALENTS, runePrerequisite } from './rune-talents';
import { type AdvancedProfile, secondarySpecialization } from '../characters/advancement';
import { matchesTalentRoute } from '../skills/advanced-skills.catalog';
import { JobId } from '../jobs/job.constants';
import {
  SPEC_RESET_KAFRA_COST,
  TALENT_BRANCHES_BY_JOB,
  TALENT_JOB_META,
  TALENT_MIN_COLUMNS,
  TALENT_POINTS_PER_ROW,
  TALENT_RANK_POINT_CAPS,
  TALENT_CATALOG,
} from './talents.catalog';
import type { TalentBranchDefinition } from './talent-branches.schema';
import type { TalentNodeDefinition } from './talents.schema';
import type { TalentAllocationMap, TalentSpecResetResult } from './talent.types';

const JOB_TALENTS_CACHE = new Map<JobId, readonly TalentNodeDefinition[]>();

/** 取得職業所屬血統陣列（由基礎職業至當前職業，對應 bundle Wd）。 */
export function getJobLineage(jobId: JobId): readonly JobId[] {
  const meta = TALENT_JOB_META[jobId];
  if (!meta) return [jobId];
  return meta.base ? [...getJobLineage(meta.base), meta.id] : [meta.id];
}

/** 取得單一天賦節點靜態定義。 */
export function getTalentById(talentId: string): TalentNodeDefinition | undefined {
  return TALENT_CATALOG[talentId];
}

/** 取得指定職業的 3 條天賦分支定義。 */
export function getJobBranches(jobId: JobId): readonly TalentBranchDefinition[] {
  return TALENT_BRANCHES_BY_JOB[jobId] ?? [];
}

/** 取得不含進階路線的基礎天賦，供職業圖鑑、試煉與一般試算使用。 */
export function getJobTalents(jobId: JobId): readonly TalentNodeDefinition[] {
  return characterTalents(jobId);
}

/** 點數與洗點必須計入已投資的進階天賦，包含舊存檔中的節點。 */
function allJobTalents(jobId: JobId): readonly TalentNodeDefinition[] {
  const cached = JOB_TALENTS_CACHE.get(jobId);
  if (cached) return cached;
  const list = Object.values(TALENT_CATALOG).filter((node) => node.job === jobId);
  JOB_TALENTS_CACHE.set(jobId, list);
  return list;
}

/** 角色面板與訓練場只顯示該角色能使用的進階路線。 */
export function characterTalents(jobId: JobId, hero?: AdvancedProfile): readonly TalentNodeDefinition[] {
  return allJobTalents(jobId).filter(node => matchesTalentRoute(node, hero));
}

/** 計算指定職業與分支的已投資總點數（對應 bundle e5）。 */
export function getBranchSpentPoints(
  jobId: JobId,
  branch: number,
  allocations: TalentAllocationMap,
): number {
  let sum = 0;
  for (const node of allJobTalents(jobId)) {
    if (node.branch === branch) {
      sum += allocations[node.id] ?? 0;
    }
  }
  return sum;
}

/** 計算同一職業、同一分支且 row >= node.row 的已投資點數（對應 bundle n5）。 */
export function getSpentPointsFromRow(
  node: TalentNodeDefinition,
  allocations: TalentAllocationMap,
): number {
  let sum = 0;
  for (const other of allJobTalents(node.job)) {
    if (other.branch === node.branch && other.row >= node.row) {
      sum += allocations[other.id] ?? 0;
    }
  }
  return sum;
}

/** 計算配點表中總已投資點數，可選擇僅統計特定職業（對應 bundle a5）。 */
export function getTotalSpentPoints(
  allocations: TalentAllocationMap,
  jobFilter?: string,
): number {
  let total = 0;
  for (const [id, pts] of Object.entries(allocations)) {
    if (pts <= 0) continue;
    if (!jobFilter || talentOwner(id) === jobFilter) {
      total += pts;
    }
  }
  return total;
}

/**
 * 計算指定職業頁籤可用的總天賦點數預算（對應 bundle t5）。
 * 現職每級一點。前職讀取轉職時保存的等級，無紀錄的舊檔沿用原階級上限。
 */
export function getTalentPointsBudget(
  currentJobId: JobId,
  jobLevel: number,
  targetJobId: JobId = currentJobId,
  profile?: AdvancedProfile,
): number {
  if (targetJobId === currentJobId) {
    return Math.max(0, Math.trunc(jobLevel));
  }
  if (!getJobLineage(currentJobId).includes(targetJobId)) {
    return 0;
  }
  const prior = profile?.standalonePromotion;
  if (prior?.baseJob === targetJobId && Number.isSafeInteger(prior.baseJobLevel)) {
    return Math.max(0, prior.baseJobLevel);
  }
  const rank = TALENT_JOB_META[targetJobId]?.rank ?? 1;
  return TALENT_RANK_POINT_CAPS[rank] ?? 0;
}

/** 計算指定職業頁籤剩餘可配點數（對應 bundle OK）。 */
export function getRemainingTalentPoints(
  currentJobId: JobId,
  jobLevel: number,
  allocations: TalentAllocationMap,
  targetJobId: JobId = currentJobId,
  profile?: AdvancedProfile,
): number {
  const budget = getTalentPointsBudget(currentJobId, jobLevel, targetJobId, profile);
  const spent = getTotalSpentPoints(allocations, targetJobId);
  return Math.max(0, budget - spent);
}

/** 檢查配點表是否存在非所屬血統職業節點或超出點數預算（對應 bundle FQ）。 */
export function hasInvalidJobOrOverBudget(
  currentJobId: JobId,
  jobLevel: number,
  allocations: TalentAllocationMap,
): boolean {
  const lineage = getJobLineage(currentJobId);
  for (const [id, pts] of Object.entries(allocations)) {
    if (pts <= 0) continue;
    const owner = talentOwner(id);
    if (!owner || !lineage.includes(owner)) return true;
  }
  return lineage.some(
    (jobId) => getTotalSpentPoints(allocations, jobId) > getTalentPointsBudget(currentJobId, jobLevel, jobId),
  );
}

/**
 * 每一列需要的同分支前置點數（原作 `talentRowRequirement`，soul_linker `function gm(` 區段）。
 * 原作：`if (branch===0 && (job==='knight'||job==='crusader')) { if (row===1) return 2; if (row===4) return 19; }`
 * 其餘為 `row * JT`（JT = 5）。騎士與十字軍的第 0 分支是騎乘分支（Riding 只需 1 點），
 * 因此第 2 列只要 2 點、第 5 列只要 19 點就解鎖。
 */
export function talentRowRequirement(
  job: JobId | 'novice',
  branch: number,
  row: number,
): number {
  if (branch === 0 && (job === JobId.Knight || job === JobId.Crusader)) {
    if (row === 1) return 2;
    if (row === 4) return 19;
  }
  return row * TALENT_POINTS_PER_ROW;
}

/** 檢查節點是否滿足所在列的點數門檻（同分支前置列總點數 >= 該列需求，對應 bundle o5）。 */
export function meetsRowRequirement(
  node: TalentNodeDefinition,
  allocations: TalentAllocationMap,
): boolean {
  return (
    getBranchSpentPoints(node.job, node.branch, allocations) -
      getSpentPointsFromRow(node, allocations) >=
    talentRowRequirement(node.job, node.branch, node.row)
  );
}

/** 取得節點的所有前置天賦 ID（req / req2，對應 bundle VK）。 */
export function getPrerequisiteIds(node: TalentNodeDefinition): readonly string[] {
  const reqs: string[] = [];
  if (node.req) reqs.push(node.req);
  if (node.req2) reqs.push(node.req2);
  return reqs;
}

/** 檢查節點所有前置天賦是否皆已點滿 maxRank（對應 bundle K1）。 */
export function meetsPrerequisites(
  node: TalentNodeDefinition,
  allocations: TalentAllocationMap,
): boolean {
  return getPrerequisiteIds(node).every((reqId) => {
    const reqNode = TALENT_CATALOG[reqId];
    return (allocations[reqId] ?? 0) >= (reqNode?.maxRank ?? 0);
  });
}

/** 一轉不鎖定分支。二轉只開放第一專精，已進階的角色可再開放一個分支。 */
export function meetsSpecConstraint(
  node: TalentNodeDefinition,
  lockedSpec?: number,
  profile?: AdvancedProfile,
): boolean {
  const rank = TALENT_JOB_META[node.job]?.rank ?? 1;
  return rank < 2 || lockedSpec === undefined || lockedSpec === node.branch ||
    (!!profile && profile.spec === lockedSpec && secondarySpecialization(profile) === node.branch);
}

/** 計算指定職業天賦樹的顯示欄數（至少 4 欄，對應 bundle BQ）。 */
export function getTalentTreeColumns(jobId: JobId, profile?: AdvancedProfile): number {
  let maxCol = TALENT_MIN_COLUMNS;
  for (const node of characterTalents(jobId, profile)) {
    const needed = Math.ceil(node.col) + 1;
    if (needed > maxCol) maxCol = needed;
  }
  return maxCol;
}

/**
 * 檢查互斥路線衝突（對應 bundle WK）。
 * 同職業同分支且 `path` 最後一個 `.` 之前前綴相同、完整 `path` 不同且已投資點數 > 0 時回傳衝突路線名。
 */
export function getConflictingPath(
  node: TalentNodeDefinition,
  allocations: TalentAllocationMap,
): string | null {
  if (!node.path) return null;
  const dotIdx = node.path.lastIndexOf('.');
  const prefix = dotIdx >= 0 ? node.path.slice(0, dotIdx) : '';
  for (const other of allJobTalents(node.job)) {
    if (
      other.branch !== node.branch ||
      !other.path ||
      other.path === node.path ||
      (allocations[other.id] ?? 0) <= 0
    ) {
      continue;
    }
    const otherDot = other.path.lastIndexOf('.');
    const otherPrefix = otherDot >= 0 ? other.path.slice(0, otherDot) : '';
    if (otherPrefix === prefix) {
      return other.path;
    }
  }
  return null;
}

/** 檢查節點是否無路線衝突（對應 bundle s5）。 */
export function hasNoPathConflict(
  node: TalentNodeDefinition,
  allocations: TalentAllocationMap,
): boolean {
  return getConflictingPath(node, allocations) === null;
}

/** 判斷目前是否可對指定天賦節點加 1 點（對應 bundle KK）。 */
export function canAllocateTalent(
  node: TalentNodeDefinition,
  currentJobId: JobId,
  jobLevel: number,
  allocations: TalentAllocationMap,
  lockedSpec?: number,
  profile?: AdvancedProfile,
): boolean {
  return (
    matchesTalentRoute(node, profile) &&
    meetsSpecConstraint(node, lockedSpec, profile) &&
    hasNoPathConflict(node, allocations) &&
    (allocations[node.id] ?? 0) < node.maxRank &&
    getRemainingTalentPoints(currentJobId, jobLevel, allocations, node.job, profile) > 0 &&
    meetsRowRequirement(node, allocations) &&
    meetsPrerequisites(node, allocations)
  );
}

/**
 * 判斷目前是否可對指定天賦節點退 1 點（對應 bundle jQ）。
 * 退點後同分支內所有已點節點必須仍滿足列點數門檻與前置滿級條件。
 */
export function canDeallocateTalent(
  node: TalentNodeDefinition,
  allocations: TalentAllocationMap,
): boolean {
  const current = allocations[node.id] ?? 0;
  if (current === 1 && RUNE_TALENTS.some(talent => talent.requires === node.id && allocations[talent.id])) return false;
  if (current <= 0) return false;
  const next: Record<string, number> = { ...allocations, [node.id]: current - 1 };
  return allJobTalents(node.job)
    .filter((other) => other.branch === node.branch && (next[other.id] ?? 0) > 0)
    .every(
      (other) =>
        getBranchSpentPoints(node.job, node.branch, next) - getSpentPointsFromRow(other, next) >=
          talentRowRequirement(other.job, other.branch, other.row) && meetsPrerequisites(other, next),
    );
}

/** 一般節點加一點並依二轉分支鎖定專精。稀有節點須提供符文資格並一次支付全額。 */
export function allocateTalent(
  talentId: string,
  currentJobId: JobId,
  jobLevel: number,
  allocations: TalentAllocationMap,
  lockedSpec?: number,
  profile?: AdvancedProfile,
  keys: ReadonlySet<string> = new Set(),
): { readonly changed: boolean; readonly talents: Record<string, number>; readonly spec: number | undefined } {
  const rare = RUNE_TALENTS.find(entry => entry.id === talentId);
  if (rare) {
    const changed = canBuyRuneTalent(talentId, currentJobId, jobLevel, allocations, keys, profile);
    return { changed, talents: changed ? { ...allocations, [talentId]: rare.cost } : { ...allocations }, spec: lockedSpec };
  }
  const node = TALENT_CATALOG[talentId];
  if (!node || !canAllocateTalent(node, currentJobId, jobLevel, allocations, lockedSpec, profile)) {
    return { changed: false, talents: { ...allocations }, spec: lockedSpec };
  }
  const next: Record<string, number> = {
    ...allocations,
    [talentId]: (allocations[talentId] ?? 0) + 1,
  };
  const rank = TALENT_JOB_META[node.job]?.rank ?? 1;
  const nextSpec = rank >= 2 && lockedSpec === undefined ? node.branch : lockedSpec;
  return { changed: true, talents: next, spec: nextSpec };
}

/** 一般節點退一點，符文節點全額退還。歸零時移除該鍵。 */
export function deallocateTalent(
  talentId: string,
  allocations: TalentAllocationMap,
): { readonly changed: boolean; readonly talents: Record<string, number> } {
  if (RUNE_TALENTS.some(entry => entry.id === talentId) && allocations[talentId]) {
    const talents = { ...allocations };
    delete talents[talentId];
    return { changed: true, talents };
  }
  const node = TALENT_CATALOG[talentId];
  if (!node || !canDeallocateTalent(node, allocations)) {
    return { changed: false, talents: { ...allocations } };
  }
  const next: Record<string, number> = { ...allocations };
  const remaining = (next[talentId] ?? 0) - 1;
  if (remaining > 0) {
    next[talentId] = remaining;
  } else {
    delete next[talentId];
  }
  return { changed: true, talents: next };
}

/**
 * 依階級與列序逐點重放驗證，過濾並修剪不合法的輸入配點（對應 bundle IQ）。
 */
export function sanitizeTalentAllocations(
  entries: readonly (readonly [string, number])[],
  currentJobId: JobId,
  jobLevel: number,
  lockedSpec?: number,
  profile?: AdvancedProfile,
): Record<string, number> {
  const valid = entries
    .filter(([id, pts]) => !!TALENT_CATALOG[id] && Number.isInteger(pts) && pts > 0)
    .map(([id, pts]) => [id, pts] as const);

  valid.sort(([idA], [idB]) => {
    const a = TALENT_CATALOG[idA]!;
    const b = TALENT_CATALOG[idB]!;
    const rankA = TALENT_JOB_META[a.job]?.rank ?? 1;
    const rankB = TALENT_JOB_META[b.job]?.rank ?? 1;
    return rankA - rankB || a.row - b.row;
  });

  const out: Record<string, number> = {};
  let progressed = true;
  while (progressed) {
    progressed = false;
    for (const [id, target] of valid) {
      const node = TALENT_CATALOG[id]!;
      while ((out[id] ?? 0) < target && canAllocateTalent(node, currentJobId, jobLevel, out, lockedSpec, profile)) {
        out[id] = (out[id] ?? 0) + 1;
        progressed = true;
      }
    }
  }
  return out;
}

/** 驗證整個配點表的每一筆點數皆合法（對應 bundle HQ）。 */
export function isAllocationTreeValid(allocations: TalentAllocationMap): boolean {
  for (const [id, pts] of Object.entries(allocations)) {
    if (pts <= 0) continue;
    const rare = RUNE_TALENTS.find(entry => entry.id === id);
    if (rare) {
      if (rare.cost !== pts || !runePrerequisite(rare, allocations)) return false;
      continue;
    }
    const node = TALENT_CATALOG[id];
    if (
      !node ||
      pts > node.maxRank ||
      !meetsRowRequirement(node, allocations) ||
      !meetsPrerequisites(node, allocations) ||
      !hasNoPathConflict(node, allocations)
    ) {
      return false;
    }
  }
  return true;
}

/** 重置指定職業頁籤的所有天賦配點（保留其他職業血統的配點）。 */
export function resetJobTalents(
  allocations: TalentAllocationMap,
  jobId: JobId,
): Record<string, number> {
  const next: Record<string, number> = {};
  for (const [id, pts] of Object.entries(allocations)) {
    if (pts > 0 && talentOwner(id) !== jobId) {
      next[id] = pts;
    }
  }
  return next;
}

/**
 * 重置二轉專精鎖定（消耗 200 卡普拉點數，清除該二轉職業全部天賦並解除 spec 鎖定）。
 */
export function resetSpecialization(
  allocations: TalentAllocationMap,
  promotionJobId: JobId,
  kafra: number,
  lockedSpec: number | undefined,
): TalentSpecResetResult {
  if (lockedSpec === undefined) {
    return {
      ok: false,
      reason: 'no_spec_to_reset',
      kafraRemaining: kafra,
      talents: { ...allocations },
      spec: undefined,
    };
  }
  if (kafra < SPEC_RESET_KAFRA_COST) {
    return {
      ok: false,
      reason: 'insufficient_kafra',
      kafraRemaining: kafra,
      talents: { ...allocations },
      spec: undefined,
    };
  }
  return {
    ok: true,
    kafraRemaining: kafra - SPEC_RESET_KAFRA_COST,
    talents: resetJobTalents(allocations, promotionJobId),
    spec: undefined,
  };
}

/** 按節點目錄識別職業，避免靠識別碼前綴推測所屬池。 */
function talentOwner(id: string): JobId | undefined {
  return TALENT_CATALOG[id]?.job ?? RUNE_TALENTS.find(node => node.id === id)?.job;
}

/** 驗證符文、職業與前置。只有整個節點都付得起時才允許分配。 */
export function canBuyRuneTalent(
  id: string, job: JobId, level: number, allocations: TalentAllocationMap, keys: ReadonlySet<string>,
  profile?: AdvancedProfile,
): boolean {
  const node = RUNE_TALENTS.find(entry => entry.id === id);
  return !!node && !allocations[id] && keys.has(node.rune) && runePrerequisite(node, allocations) &&
    getRemainingTalentPoints(job, level, allocations, node.job, profile) >= node.cost;
}

/** 依最終穿戴結果一次重驗所有稀有節點。退點只刪除投入，重載不會累加預算。 */
export function reconcileRuneTalents(
  job: JobId, level: number, allocations: TalentAllocationMap, keys: ReadonlySet<string>, profile?: AdvancedProfile,
): TalentAllocationMap {
  let next = allocations;
  for (const node of RUNE_TALENTS) {
    if (!Object.hasOwn(allocations, node.id)) continue;
    const without = { ...next };
    delete without[node.id];
    if (allocations[node.id] !== node.cost || !canBuyRuneTalent(node.id, job, level, without, keys, profile)) {
      next = without;
    }
  }
  return next;
}

/** 對完成換裝的角色重驗一次。未投入稀有節點時不掃描倉庫，不改動舊角色格式。 */
export function refreshRuneTalents<T extends CharacterV1>(character: T, inventory: readonly GearInstance[]): T {
  if (!character.talents || !RUNE_TALENTS.some(node => Object.hasOwn(character.talents!, node.id))) return character;
  const job = character.promotion ?? (character.job === 'novice' ? JobId.Swordsman : character.job);
  const talents = reconcileRuneTalents(job, character.jobLevel ?? 1, character.talents,
    equippedRuneKeys(character, inventory), character);
  return talents === character.talents ? character : { ...character, talents };
}
