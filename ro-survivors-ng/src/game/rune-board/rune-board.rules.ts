import { getJobLineage } from '../talents/talent.rules';
import type { JobId } from '../jobs/job.constants';
import { MAX_REWARDED_RUNS, NAMED_SKILL_WEIGHT } from './rune-board.constants';
import { BOARD_RUNES } from './rune-board.catalog';
import type { BoardRuneDef, RuneBoardResult, RuneBoardState, RuneLevels } from './rune-board.types';

/** 計算符文點數所需的最小角色資料。 */
export interface RuneBoardCharacter {
  readonly job: JobId | 'novice';
  readonly promotion?: JobId;
  /** 目前職業的 Job 等級。 */
  readonly jobLevel?: number;
  /** 轉職前的一轉 Job 等級，轉職後仍計入符文點數。 */
  readonly baseJobLevel?: number;
  /** 成就解鎖的額外符文點數。 */
  readonly bonusPoints?: number;
}

/** 建立空的符文存檔。 */
export function createRuneBoard(): RuneBoardState {
  return { version: 1, inventory: {}, levels: {} };
}

/** 取得角色可使用職業符文的職業線。 */
export function boardLineage(character: RuneBoardCharacter): readonly string[] {
  const job = character.promotion ?? character.job;
  return job === 'novice' ? [] : getJobLineage(job);
}

/** 符文是否可由此角色使用。 */
export function canUseRune(rune: BoardRuneDef, lineage: readonly string[]): boolean {
  return rune.kind === 'generic' || (rune.jobs ?? []).some((job) => lineage.includes(job));
}

/** 符文點數總量：Job 等級 1 級 1 點（轉職前的一轉等級仍計入），加上成就解鎖的額外點數。 */
export function runePointsTotal(character: RuneBoardCharacter): number {
  const level = (value: number | undefined) => (Number.isFinite(value) ? Math.max(0, Math.floor(value as number)) : 0);
  return level(character.jobLevel) + level(character.baseJobLevel) + level(character.bonusPoints);
}

/** 由 level 升到下一級要花的點數，等於目前等級。1→2 花 1，2→3 花 2，依此類推。 */
export function upgradeCost(level: number): number {
  return Math.max(1, Math.floor(level));
}

/** 單顆符文累計投入的點數。1 級為 0。 */
export function runePointsInvested(level: number): number {
  let total = 0;
  for (let current = 1; current < level; current += 1) total += upgradeCost(current);
  return total;
}

/** 符文最高等級。轉換自天賦的符文對應原天賦階數，其餘為 1。 */
export function maxRuneLevel(rune: BoardRuneDef): number {
  return Math.max(1, rune.maxRank ?? 1);
}

/** 符文目前等級，未記錄視為 1，並限制在合法範圍。 */
export function runeLevel(rune: BoardRuneDef, levels: RuneLevels = {}): number {
  const level = levels[rune.id];
  return Number.isInteger(level) ? Math.min(maxRuneLevel(rune), Math.max(1, level as number)) : 1;
}

/** 已花費的符文點數：所有持有符文的累計投入。 */
export function runePointsSpent(state: RuneBoardState): number {
  return Object.entries(state.levels).reduce((sum, [id, level]) => {
    const rune = BOARD_RUNES[id];
    return sum + (rune && state.inventory[id] > 0 ? runePointsInvested(runeLevel(rune, { [id]: level })) : 0);
  }, 0);
}

/** 剩餘可用的符文點數。 */
export function runePointsFree(state: RuneBoardState, character: RuneBoardCharacter): number {
  return runePointsTotal(character) - runePointsSpent(state);
}

/** 拾取符文時直接加入庫存。 */
export function addRune(state: RuneBoardState, id: string, count = 1): RuneBoardState {
  if (!BOARD_RUNES[id] || count < 1) return state;
  return { ...state, inventory: { ...state.inventory, [id]: Math.min(Number.MAX_SAFE_INTEGER, (state.inventory[id] ?? 0) + count) } };
}

/** 升一級，花費點數。需持有、未達最高級、點數足夠。 */
export function upgradeRune(state: RuneBoardState, character: RuneBoardCharacter, id: string): RuneBoardResult {
  const rune = BOARD_RUNES[id];
  if (!rune) return { ok: false, reason: 'unknownRune' };
  if (!(state.inventory[id] > 0)) return { ok: false, reason: 'notOwned' };
  const level = runeLevel(rune, state.levels);
  if (level >= maxRuneLevel(rune)) return { ok: false, reason: 'maxLevel' };
  if (runePointsFree(state, character) < upgradeCost(level)) return { ok: false, reason: 'notEnoughPoints' };
  return { ok: true, state: { ...state, levels: { ...state.levels, [id]: level + 1 } } };
}

/** 降一級並全額退回該級點數，免費。 */
export function downgradeRune(state: RuneBoardState, id: string): RuneBoardResult {
  const rune = BOARD_RUNES[id];
  if (!rune) return { ok: false, reason: 'unknownRune' };
  const level = runeLevel(rune, state.levels);
  if (level <= 1) return { ok: false, reason: 'minLevel' };
  const { [id]: _removed, ...rest } = state.levels;
  return { ok: true, state: { ...state, levels: level - 1 > 1 ? { ...rest, [id]: level - 1 } : rest } };
}

/** 指名技能的學習權重。持有指名符文的招式為 200，其餘不列出，沿用預設。 */
export function namedSkillWeights(runes: readonly BoardRuneDef[]): ReadonlyMap<string, number> {
  return new Map(runes.flatMap((rune) => (rune.skill ? [[rune.skill, NAMED_SKILL_WEIGHT] as const] : [])));
}

/** 點數不足時（例如成就點數被收回）從等級最高者開始降級，直到不超支。 */
function trimToPoints(state: RuneBoardState, character: RuneBoardCharacter): RuneBoardState {
  let next = state;
  while (runePointsFree(next, character) < 0) {
    const top = Object.entries(next.levels).sort((a, b) => b[1] - a[1])[0];
    const result = top && downgradeRune(next, top[0]);
    if (!result || !result.ok) break;
    next = result.state;
  }
  return next;
}

/** 讀檔時清理：丟棄未知與不可用的符文、非法等級，點數超支時從高等級降級。舊版的盤面欄位一併忽略。 */
export function sanitizeRuneBoard(raw: unknown, character: RuneBoardCharacter): RuneBoardState {
  const source = raw && typeof raw === 'object' ? raw as Partial<RuneBoardState> : {};
  const lineage = boardLineage(character);
  const inventory: Record<string, number> = {};
  for (const [id, count] of Object.entries(source.inventory ?? {})) {
    const rune = BOARD_RUNES[id];
    if (rune && canUseRune(rune, lineage) && Number.isSafeInteger(count) && count > 0) inventory[id] = count;
  }
  const levels: Record<string, number> = {};
  for (const [id, level] of Object.entries(source.levels ?? {})) {
    const rune = BOARD_RUNES[id];
    const clamped = rune && inventory[id] && Number.isInteger(level) ? runeLevel(rune, { [id]: level }) : 1;
    if (clamped > 1) levels[id] = clamped;
  }
  const rewardedRuns = Array.isArray(source.rewardedRuns)
    ? source.rewardedRuns.filter((id): id is string => typeof id === 'string').slice(-MAX_REWARDED_RUNS) : [];
  const board: RuneBoardState = { version: 1, inventory, levels, ...(rewardedRuns.length && { rewardedRuns }) };
  return runePointsFree(board, character) >= 0 ? board : trimToPoints(board, character);
}
