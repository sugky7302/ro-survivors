import { type AdvancedProfile } from '../characters/advancement';
import { JobId } from '../jobs/job.constants';
import { matchesTalentRoute } from '../skills/advanced-skills.catalog';
import type { TalentBranchDefinition } from './talent-branches.schema';
import { TALENT_EFFECT_DETAILS } from './talent-effects.catalog';
import type { TalentAllocationMap } from './talent.types';
import {
  TALENT_BRANCHES_BY_JOB,
  TALENT_CATALOG,
  TALENT_JOB_META,
  TALENT_MIN_COLUMNS,
  TALENT_POINTS_PER_ROW,
  TALENT_RANK_POINT_CAPS,
} from './talents.catalog';
import type { TalentNodeDefinition } from './talents.schema';
import { GUNPOWDER_BASH } from './gunpowder-bash';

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

const retiredEffects = new Set([
  'critChance', 'critMult', 'damageMult', 'haste', 'maxHp', 'maxHpPct',
  'armor', 'areaMult', 'reachMult', 'castHaste', 'doubleChance',
  'dmg', 'cd', 'area', 'reach', 'cast', 'double', 'critBonus', 'critDmg',
  'hybridDmg', 'graceDmg', 'poisonDmg', 'poisonMult', 'hindDmg', 'epPoison',
  'areaSkillDmg', 'danceReach', 'blessHaste', 'blessCrit', 'quickenCrit',
  'detectDamage', 'detectCrit', 'drumArmor', 'drumPower', 'impoPower',
  'magniPower', 'furyHaste', 'furyCrit', 'cloakCrit', 'cloakDmg', 'wpHaste', 'unionPower',
]);

/** 合併各等級和武器附加效果，避免把混合機制誤認為純數值卡。 */
function hasOnlyRetiredEffects(node: TalentNodeDefinition): boolean {
  // learn 會解鎖技能。舊樹的 start 只指定開局技能，不是抽卡後的附加效果。
  if (node.learn) return false;
  const detail = TALENT_EFFECT_DETAILS[node.id];
  const effects = [
    ...node.extKeys ?? [],
    ...[node.statPerRank, node.mod?.per, detail?.modOwn, ...node.statByRank ?? [],
      ...detail?.modHitByRank ?? [], ...detail?.extByRank ?? [],
      ...detail?.gearStat?.statByRank ?? [], ...detail?.gearStat?.extByRank ?? [],
    ].flatMap(rank => Object.keys(rank ?? {})),
  ];
  // 火焰箭原本就有燃燒。其他火系技能靠燃燒天賦新增命中效果。
  return effects.length > 0 && effects.every(key =>
    retiredEffects.has(key) || (key === 'burn' && node.mod?.skill === 'fire_arrow'));
}

const retiredIds = new Set(Object.values(TALENT_CATALOG).filter(hasOnlyRetiredEffects).map(node => node.id));

/** 判斷目錄節點是否可供新配點與抽卡使用。歷史節點仍供舊局還原。 */
export function isPoolTalent(node: TalentNodeDefinition | undefined): boolean {
  return !!node && node.id !== GUNPOWDER_BASH.id && !retiredIds.has(node.id);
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
  return allJobTalents(jobId).filter(node => isPoolTalent(node) && matchesTalentRoute(node, hero));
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
    if (pts <= 0 || retiredIds.has(id)) continue;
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
    if (pts <= 0 || retiredIds.has(id)) continue;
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

/** 一次解鎖一張卡。技能條件在抽卡時依本局實際習得的技能判定。 */
export function canAllocateTalent(
  node: TalentNodeDefinition,
  currentJobId: JobId,
  jobLevel: number,
  allocations: TalentAllocationMap,
  _legacySpec?: number,
  profile?: AdvancedProfile,
): boolean {
  return (
    isPoolTalent(node) && matchesTalentRoute(node, profile) &&
    !allocations[node.id] &&
    getRemainingTalentPoints(currentJobId, jobLevel, allocations, node.job, profile) >= talentCost(node)
  );
}

/** 依原天賦樹的深度固定分級。一轉與二轉的最深列分別為 6 和 9。 */
export function talentRarity(node: TalentNodeDefinition): number {
  // 保留原有四張特殊連動卡的定價。
  if (node.id === 'mage.2.resonance' || node.id === 'mage.2.echo') return 2;
  if (node.id === 'mage.0.firebolt_bolts' || node.id === 'mage.1.eternal_winter') return 1;
  if (TALENT_JOB_META[node.job]?.rank === 2) return Math.min(4, Math.floor(node.row / 2));
  return Math.min(4, Math.max(0, node.row - 2));
}

/** 一次支付整張卡的解鎖費用，稀有度不影響戰鬥中的效果等級。 */
export function talentCost(node: TalentNodeDefinition): number {
  return talentRarity(node) + 1;
}

/** 退回整張卡並全額退點。 */
export function canDeallocateTalent(node: TalentNodeDefinition, allocations: TalentAllocationMap): boolean {
  return !!allocations[node.id];
}

/** 解鎖局內卡片資格。二轉首次選擇會鎖定專精。 */
export function allocateTalent(
  talentId: string,
  currentJobId: JobId,
  jobLevel: number,
  allocations: TalentAllocationMap,
  legacySpec?: number,
  profile?: AdvancedProfile,
): { readonly changed: boolean; readonly talents: Record<string, number>; readonly spec: number | undefined } {
  const node = TALENT_CATALOG[talentId];
  if (!node || !canAllocateTalent(node, currentJobId, jobLevel, allocations, legacySpec, profile)) {
    return { changed: false, talents: { ...allocations }, spec: legacySpec };
  }
  const next: Record<string, number> = {
    ...allocations,
    [talentId]: talentCost(node),
  };
  return { changed: true, talents: next, spec: legacySpec };
}

/** 移除解鎖並全額退點。 */
export function deallocateTalent(
  talentId: string,
  allocations: TalentAllocationMap,
): { readonly changed: boolean; readonly talents: Record<string, number> } {
  const node = TALENT_CATALOG[talentId];
  if (!node || !canDeallocateTalent(node, allocations)) {
    return { changed: false, talents: { ...allocations } };
  }
  const next: Record<string, number> = { ...allocations };
  delete next[talentId];
  return { changed: true, talents: next };
}

/** 將舊配點轉為一次性解鎖，退還超額點數，不自動補扣不足的費用。 */
export function sanitizeTalentAllocations(
  entries: readonly (readonly [string, number])[],
  currentJobId: JobId,
  jobLevel: number,
  legacySpec?: number,
  profile?: AdvancedProfile,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, paid] of entries) {
    const node = TALENT_CATALOG[id];
    if (node && Number.isInteger(paid) && paid >= talentCost(node) &&
        canAllocateTalent(node, currentJobId, jobLevel, out, legacySpec, profile)) {
      out[id] = talentCost(node);
    }
  }
  return out;
}

/** 讀取角色、預設或開局資料時統一轉換舊等級。裝備資格另依最終穿戴清單驗證。 */
export function normalizeTalentPool(
  saved: TalentAllocationMap, job: JobId, level: number, spec?: number, profile?: AdvancedProfile,
): Record<string, number> {
  const pool = sanitizeTalentAllocations(Object.entries(saved), job, level, spec, profile);
  return pool;
}

/** 驗證解鎖費用，舊樹的列數與路線不再限制卡池。 */
export function isAllocationTreeValid(allocations: TalentAllocationMap): boolean {
  return Object.entries(allocations).every(([id, paid]) => {
    const node = TALENT_CATALOG[id];
    return !!node && isPoolTalent(node) && talentCost(node) === paid;
  });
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

/** 按節點目錄識別職業，避免靠識別碼前綴推測所屬池。 */
function talentOwner(id: string): JobId | undefined {
  return TALENT_CATALOG[id]?.job;
}
