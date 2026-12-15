import { getJobLineage } from '../talents/talent.rules';
import type { JobId } from '../jobs/job.constants';
import {
  CAPACITY_BY_TIER, MAX_CONVERT_RUNES, MAX_LAYOUTS, NAMED_SKILL_WEIGHT, RESONANCE_COUNT, RESONANCE_DISCOUNT,
} from './rune-board.constants';
import { BOARD_RUNES } from './rune-board.catalog';
import type { BoardLayout, BoardRuneDef, RuneBoardResult, RuneBoardState, RuneLevels } from './rune-board.types';

/** 計算容量所需的最小角色資料。 */
export interface RuneBoardCharacter {
  readonly job: JobId | 'novice';
  readonly promotion?: JobId;
  readonly advancedJob?: string;
}

/** 建立空的符文盤。 */
export function createRuneBoard(): RuneBoardState {
  return { version: 1, inventory: {}, levels: {}, layouts: [[]], active: 0 };
}

/** 容量只來自職階：一轉 8、二轉 12、進階二轉 14。裝備不加容量。 */
export function boardCapacity(character: RuneBoardCharacter): number {
  if (character.advancedJob) return CAPACITY_BY_TIER.advanced;
  return character.promotion ? CAPACITY_BY_TIER.second : CAPACITY_BY_TIER.first;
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

/** 取得盤面中已知的符文，略過未知 id。 */
function known(layout: BoardLayout): readonly BoardRuneDef[] {
  return layout.flatMap((id) => (BOARD_RUNES[id] ? [BOARD_RUNES[id]] : []));
}

/** 達成流派共鳴的流派集合：同流派職業符文滿 3 顆。 */
export function resonantSchools(layout: BoardLayout): ReadonlySet<string> {
  const counts = new Map<string, number>();
  for (const rune of known(layout)) {
    if (rune.kind === 'class' && rune.school) counts.set(rune.school, (counts.get(rune.school) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, n]) => n >= RESONANCE_COUNT).map(([school]) => school));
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

/** 依等級計算基礎費用。滿級為目錄費用，費用與等級成正比，至少 1。 */
export function levelCost(rune: BoardRuneDef, level: number): number {
  return Math.max(1, Math.ceil(rune.cost * Math.min(level, maxRuneLevel(rune)) / maxRuneLevel(rune)));
}

/** 盤面中單顆符文的有效費用，依等級計算，共鳴時減免但不低於 1。 */
export function effectiveCost(rune: BoardRuneDef, resonant: ReadonlySet<string>, level = maxRuneLevel(rune)): number {
  const discount = rune.kind === 'class' && rune.school && resonant.has(rune.school) ? RESONANCE_DISCOUNT : 0;
  return Math.max(1, levelCost(rune, level) - discount);
}

/** 盤面已用容量。levels 省略時，每顆符文以 1 級計算。 */
export function usedCapacity(layout: BoardLayout, levels: RuneLevels = {}): number {
  const resonant = resonantSchools(layout);
  return known(layout).reduce((sum, rune) => sum + effectiveCost(rune, resonant, runeLevel(rune, levels)), 0);
}

/** 盤面是否合法：不重複、符文存在、轉換最多一顆且未超過容量。 */
export function isLayoutValid(layout: BoardLayout, capacity: number, levels: RuneLevels = {}): boolean {
  const runes = known(layout);
  return runes.length === layout.length && new Set(layout).size === layout.length
    && runes.filter((rune) => rune.module === 'convert').length <= MAX_CONVERT_RUNES
    && usedCapacity(layout, levels) <= capacity;
}

/** 取代指定盤面。 */
function withLayout(state: RuneBoardState, index: number, layout: BoardLayout): RuneBoardState {
  return { ...state, layouts: state.layouts.map((current, i) => (i === index ? layout : current)) };
}

/** 拾取符文時直接加入庫存。 */
export function addRune(state: RuneBoardState, id: string, count = 1): RuneBoardState {
  if (!BOARD_RUNES[id] || count < 1) return state;
  return { ...state, inventory: { ...state.inventory, [id]: Math.min(Number.MAX_SAFE_INTEGER, (state.inventory[id] ?? 0) + count) } };
}

/** 把符文放上目前盤面。庫存不會因放上而減少，同名不疊加。 */
export function placeRune(state: RuneBoardState, character: RuneBoardCharacter, id: string): RuneBoardResult {
  const rune = BOARD_RUNES[id];
  if (!rune) return { ok: false, reason: 'unknownRune' };
  if (!(state.inventory[id] > 0)) return { ok: false, reason: 'notOwned' };
  const layout = state.layouts[state.active];
  if (!layout) return { ok: false, reason: 'layoutIndex' };
  if (layout.includes(id)) return { ok: false, reason: 'duplicate' };
  if (!canUseRune(rune, boardLineage(character))) return { ok: false, reason: 'jobMismatch' };
  if (rune.module === 'convert' && known(layout).some((other) => other.module === 'convert')) {
    return { ok: false, reason: 'convertLimit' };
  }
  const next = [...layout, id];
  if (usedCapacity(next, state.levels) > boardCapacity(character)) return { ok: false, reason: 'overCapacity' };
  return { ok: true, state: withLayout(state, state.active, next) };
}

/** 移除符文，免費且完整退回。若移除會打破共鳴而超出容量，則拒絕。 */
export function removeRune(state: RuneBoardState, character: RuneBoardCharacter, id: string): RuneBoardResult {
  const layout = state.layouts[state.active];
  if (!layout) return { ok: false, reason: 'layoutIndex' };
  if (!layout.includes(id)) return { ok: false, reason: 'notPlaced' };
  const next = layout.filter((placed) => placed !== id);
  if (usedCapacity(next, state.levels) > boardCapacity(character)) return { ok: false, reason: 'resonanceBreak' };
  return { ok: true, state: withLayout(state, state.active, next) };
}

/** 新增一組空白盤面，最多 3 組，並切換過去。 */
export function addLayout(state: RuneBoardState): RuneBoardResult {
  if (state.layouts.length >= MAX_LAYOUTS) return { ok: false, reason: 'layoutIndex' };
  return { ok: true, state: { ...state, layouts: [...state.layouts, []], active: state.layouts.length } };
}

/** 城鎮內一鍵切換盤面。 */
export function switchLayout(state: RuneBoardState, index: number): RuneBoardResult {
  if (!Number.isInteger(index) || index < 0 || index >= state.layouts.length) return { ok: false, reason: 'layoutIndex' };
  return { ok: true, state: { ...state, active: index } };
}

/** 目前盤面上生效的符文。 */
export function activeRunes(state: RuneBoardState): readonly BoardRuneDef[] {
  return known(state.layouts[state.active] ?? []);
}

/** 以標籤彙整增幅符文的加算增傷百分比，只進加算池。 */
export function ampByTag(runes: readonly BoardRuneDef[]): Readonly<Record<string, number>> {
  const total: Record<string, number> = {};
  for (const rune of runes) {
    if (rune.module === 'amp' && rune.tag && rune.ampPct) total[rune.tag] = (total[rune.tag] ?? 0) + rune.ampPct;
  }
  return total;
}

/** 指名技能的學習權重。持有指名符文的招式為 200，其餘回傳 undefined 沿用預設。 */
export function namedSkillWeights(runes: readonly BoardRuneDef[]): ReadonlyMap<string, number> {
  return new Map(runes.flatMap((rune) => (rune.skill ? [[rune.skill, NAMED_SKILL_WEIGHT] as const] : [])));
}

/** 讀檔時清理盤面：丟棄未知符文、重複項、不可用與超出容量的符文，保持其餘順序。 */
export function sanitizeRuneBoard(raw: unknown, character: RuneBoardCharacter): RuneBoardState {
  const source = raw && typeof raw === 'object' ? raw as Partial<RuneBoardState> : {};
  const inventory: Record<string, number> = {};
  for (const [id, count] of Object.entries(source.inventory ?? {})) {
    if (BOARD_RUNES[id] && Number.isSafeInteger(count) && count > 0) inventory[id] = count;
  }
  const levels: Record<string, number> = {};
  for (const [id, level] of Object.entries(source.levels ?? {})) {
    const rune = BOARD_RUNES[id];
    if (rune && inventory[id] && Number.isInteger(level) && level > 1) levels[id] = runeLevel(rune, { [id]: level });
  }
  const lineage = boardLineage(character);
  const capacity = boardCapacity(character);
  const layouts = (Array.isArray(source.layouts) ? source.layouts : []).slice(0, MAX_LAYOUTS).map((layout): BoardLayout => {
    const kept: string[] = [];
    for (const id of Array.isArray(layout) ? layout : []) {
      const rune = BOARD_RUNES[id];
      if (!rune || kept.includes(id) || !(inventory[id] > 0) || !canUseRune(rune, lineage)) continue;
      const next = [...kept, id];
      if (isLayoutValid(next, capacity, levels)) kept.push(id);
    }
    return kept;
  });
  const safe = layouts.length ? layouts : [[]];
  const active = Number.isInteger(source.active) && (source.active as number) >= 0 && (source.active as number) < safe.length
    ? source.active as number : 0;
  return { version: 1, inventory, levels, layouts: safe, active };
}

/** 把盤面上由天賦轉成的符文還原為對應等級的配點，供既有戰鬥計算沿用，不經點數與前置檢查。 */
export function boardTalentAllocations(state: RuneBoardState): Readonly<Record<string, number>> {
  const result: Record<string, number> = {};
  for (const rune of activeRunes(state)) if (rune.talentId) result[rune.talentId] = runeLevel(rune, state.levels);
  return result;
}

/** 升一級。需持有、未達最高級；若已在盤面上，升級後的費用不得超出容量。資源扣除由呼叫端負責。 */
export function upgradeRune(state: RuneBoardState, character: RuneBoardCharacter, id: string): RuneBoardResult {
  const rune = BOARD_RUNES[id];
  if (!rune) return { ok: false, reason: 'unknownRune' };
  if (!(state.inventory[id] > 0)) return { ok: false, reason: 'notOwned' };
  const level = runeLevel(rune, state.levels);
  if (level >= maxRuneLevel(rune)) return { ok: false, reason: 'maxLevel' };
  const next = { ...state, levels: { ...state.levels, [id]: level + 1 } };
  const layout = state.layouts[state.active] ?? [];
  if (layout.includes(id) && usedCapacity(layout, next.levels) > boardCapacity(character)) {
    return { ok: false, reason: 'overCapacity' };
  }
  return { ok: true, state: next };
}
