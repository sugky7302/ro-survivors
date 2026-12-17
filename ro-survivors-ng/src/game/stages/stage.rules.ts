/**
 * 關卡解鎖與查詢純規則函式。
 * 來源對齊：main-B5fPZH1M.js (Xm, Ym, Ch, xn, Th, BA)
 * 不直接存取 localStorage，僅提供儲存鍵值產生與純陣列正規化。
 */

import type { JobId } from '../jobs';
import { MONSTER_LEVEL_CALIBRATION } from '../monsters/monster-level.calibration';
import { monsterLevelRatio, parseLevelRange, resolveMonsterLevel } from '../monsters/monster-level.rules';
import { getWorldEntryForStage } from './world-map.catalog';
import { evaluateWorldEntry } from './world-map.rules';
import {
  EXPANDED_STAGES, EXPANDED_STAGE_ENCOUNTERS, EXPANSION_GEAR_DROPS, EXPANSION_GEAR_SOURCES,
  PYRAMID_GEAR_SOURCES, SPECIAL_STAGES, STAGES, STAGES_SEEN_KEY_PREFIX, STAGE_ENCOUNTERS,
} from './stages.catalog';
import type { StageEncounterDetails } from './stage-encounters.schema';
import type { SpecialStageDefinition, StageBossSpawn, StageDefinition, StageTier } from './stages.schema';
import type { StageUnlockProgressInput, StageUnlockStatus } from './stage.types';
import { STANDALONE_WEAPON_DROPS } from '../loot/monster-drops.catalog';

export { hasDefeatedMvp } from './world-map.rules';

const expandedStageIds = new Set(EXPANDED_STAGES.map(({ id }) => id));
const stagesWithExpansion = [
  ...STAGES.filter(({ id }) => !expandedStageIds.has(id)),
  ...EXPANDED_STAGES,
];
const encountersWithExpansion: Readonly<Partial<Record<string, StageEncounterDetails>>> = {
  ...STAGE_ENCOUNTERS,
  ...EXPANDED_STAGE_ENCOUNTERS,
};

/** 擴充圖鑑掉落來源，讓金字塔同來源的怪物同步顯示新武器。 */
function withStandaloneWeapons(
  entries: Readonly<Partial<Record<string, StageEncounterDetails>>>,
): Readonly<Partial<Record<string, StageEncounterDetails>>> {
  const updated = { ...entries };
  for (const [id, entry] of Object.entries(entries)) {
    const drops = STANDALONE_WEAPON_DROPS[PYRAMID_GEAR_SOURCES[id] ?? id];
    if (entry && drops) updated[id] = { ...entry, gear: [...new Set([...entry.gear, ...drops.map((drop) => drop.id)])] };
  }
  return updated;
}

const standaloneEncounters = withStandaloneWeapons(STAGE_ENCOUNTERS);
const standaloneExpandedEncounters = withExpansionGear(withStandaloneWeapons(encountersWithExpansion));

/** 合併擴充遭遇的裝備預覽，保留各怪物自己的卡片與其他預覽資料。 */
function withExpansionGear(
  entries: Readonly<Partial<Record<string, StageEncounterDetails>>>,
): Readonly<Partial<Record<string, StageEncounterDetails>>> {
  const updated = { ...entries };
  const monsterIds = new Set([...Object.keys(EXPANSION_GEAR_DROPS), ...Object.keys(EXPANSION_GEAR_SOURCES)]);
  for (const id of monsterIds) {
    const entry = entries[id];
    const added = EXPANSION_GEAR_DROPS[id] ?? [];
    const sourceId = EXPANSION_GEAR_SOURCES[id];
    const inherited = sourceId ? STAGE_ENCOUNTERS[sourceId]?.gear ?? [] : [];
    const gear = [...new Set([...(entry?.gear ?? []), ...added.map((drop) => drop.id), ...inherited])];
    updated[id] = { ...entry, gear };
  }
  return updated;
}

/** 依擴充內容設定取得關卡遭遇與掉寶預覽。 */
export function getStageEncounters(
  expandedContent = false,
): Readonly<Partial<Record<string, StageEncounterDetails>>> {
  return expandedContent ? standaloneExpandedEncounters : standaloneEncounters;
}

/** 依擴充內容設定取得可列出的關卡。擴充版會取代相同 ID 的原作預告。 */
export function listStages(expandedContent = false): readonly StageDefinition[] {
  return expandedContent ? stagesWithExpansion : STAGES;
}

/** 依關卡 ID 查詢一般／季節關卡定義 */
export function getStageById(stageId: string, expandedContent = false): StageDefinition | undefined {
  return listStages(expandedContent).find((stage) => stage.id === stageId);
}

/** 依關卡 ID 查詢索引位置（找不到回傳 -1） */
export function getStageIndexById(stageId: string, expandedContent = false): number {
  return listStages(expandedContent).findIndex((stage) => stage.id === stageId);
}

/** 依 ID 查詢劇情或特殊模式關卡（sunken_story / endless / mvp_arena） */
export function getSpecialStageById(stageId: string): SpecialStageDefinition | undefined {
  return SPECIAL_STAGES[stageId];
}

/** 依場次版本取得特殊關卡的首領順序，舊場次保留原有排程索引。 */
export function listSpecialStageBosses(
  stage: SpecialStageDefinition, options?: { readonly arenaChallengeRules: boolean },
): readonly StageBossSpawn[] {
  const base = stage.mvp ? [...stage.minis, stage.mvp] : stage.minis;
  return options?.arenaChallengeRules && stage.arenaChallenges ? [...base, ...stage.arenaChallenges] : base;
}

/** 取得關卡的顯示名稱 key。未知的舊關卡保留原識別碼。 */
export function getStageDisplayName(stageId: string = 'prontera'): string {
  const special = SPECIAL_STAGES[stageId];
  if (special) return special.name;
  const stage = getStageById(stageId, true);
  if (stage) return stage.name;
  return stageId;
}

/** 保留舊選關索引介面。索引只選取當前關卡，前置條件一律按 ID 查詢。 */
export function evaluateStageUnlock(
  progress: StageUnlockProgressInput,
  stageIndex: number,
  expandedContent = false,
  legacyGearScore = false,
): StageUnlockStatus | null {
  const stage = listStages(expandedContent)[stageIndex];
  return stage ? evaluateStageUnlockById(progress, stage.id, expandedContent, legacyGearScore) : null;
}

/** 以正式關卡 ID 查詢地圖入口。未知或停用的入口不提供入場資格。 */
export function evaluateStageUnlockById(
  progress: StageUnlockProgressInput,
  stageId: string,
  expandedContent = false,
  legacyGearScore = false,
): StageUnlockStatus | null {
  const entry = getWorldEntryForStage(stageId, expandedContent);
  return entry ? evaluateWorldEntry(progress, entry, legacyGearScore) : null;
}

/** 取得關卡建議最高等級（對應 bundle Ch，預設 10） */
export function getStageMaxLevel(stageId: string): number {
  const stage = stagesWithExpansion.find((entry) => entry.id === stageId || entry.story === stageId);
  const matches = stage?.levels.match(/\d+/g);
  const last = matches ? matches[matches.length - 1] : undefined;
  return last ? Number(last) : 10;
}

/** 動態等級：超出關卡建議等級每 1 級，怪物血量加 6%、傷害加 4%；最多算 30 級。 */
export const DYNAMIC_LEVEL_HP_STEP = 0.06;
export const DYNAMIC_LEVEL_DAMAGE_STEP = 0.04;
export const DYNAMIC_LEVEL_MAX_OVER = 30;

/**
 * 通關後的關卡依角色等級調整怪物強度。
 * 未通關、故事、競技場、無盡與訓練不套用（呼叫端排除），回傳 undefined 代表維持原設計。
 * 等級不高於關卡建議上限時也維持原設計，不會比原本更簡單。
 */
export function resolveDynamicLevel(
  stageId: string, characterLevel: number, stagesCleared: readonly string[] | undefined,
): { readonly hp: number; readonly damage: number; readonly mobLevel: number } | undefined {
  if (!stagesCleared?.includes(stageId)) return undefined;
  const over = Math.min(DYNAMIC_LEVEL_MAX_OVER, characterLevel - getStageMaxLevel(stageId));
  if (!(over > 0)) return undefined;
  return { hp: 1 + over * DYNAMIC_LEVEL_HP_STEP, damage: 1 + over * DYNAMIC_LEVEL_DAMAGE_STEP, mobLevel: characterLevel };
}

/** 關卡的建議等級範圍；最低等級就是入場下限。 */
export function getStageLevelRange(stageId: string): { readonly min: number; readonly max: number } {
  // 狩獵遭遇有自己的等級範圍（例如迷宮 48–52），以入口實際使用的關卡為準，與入場下限一致。
  const hunt = getWorldEntryForStage(stageId, true)?.gate;
  const stage = hunt ?? stagesWithExpansion.find((entry) => entry.id === stageId || entry.story === stageId);
  return stage ? parseLevelRange(stage.levels) : { min: 1, max: 10 };
}

/**
 * 怪物等級規則：進關時怪物與首領的數值倍率。角色等級不低於關卡最低等級，上限不設。
 * 故事、競技場、無盡與訓練由呼叫端排除。普通難度在建議等級上限使用該關校準值，經驗倍率為 1。
 */
export function resolveMonsterLevelScale(
  stageId: string, characterLevel: number, difficulty = 'normal',
  calibration: { readonly hp: number; readonly damage: number } = MONSTER_LEVEL_CALIBRATION[stageId] ?? { hp: 1, damage: 1 },
): { readonly hp: number; readonly damage: number; readonly exp: number; readonly mobLevel: number; readonly curveHp: true } {
  const { min, max } = getStageLevelRange(stageId);
  const monsterLevel = resolveMonsterLevel(characterLevel, min, difficulty);
  const ratio = monsterLevelRatio(monsterLevel, max);
  // 血量不再用「手寫血量 × 等級比」，而是每隻怪依怪物等級曲線算（見 createRuntimeMonster），這裡只留校準倍率。
  return { hp: calibration.hp, damage: ratio.damage * calibration.damage, exp: ratio.exp, mobLevel: monsterLevel, curveHp: true };
}

/** 取得關卡階級 Tier 1..4（對應 bundle xn，預設 1） */
export function getStageTier(stageId: string): StageTier {
  const stage = stagesWithExpansion.find((entry) => entry.id === stageId || entry.story === stageId);
  return stage?.tier ?? 1;
}

/** T3 關卡的職業經驗門檻用二轉等級，其餘關卡用一轉等級。 */
export function stageJobRank(tier: StageTier): 1 | 2 {
  return tier >= 3 ? 2 : 1;
}

/** 取得該關卡若設有隱藏職業解鎖時對應的關卡定義（對應 bundle ox 的純查詢部分） */
export function findSecretJobStage(jobId: JobId): StageDefinition | null {
  return STAGES.find((stage) => stage.secret?.job === jobId) ?? null;
}

/** 產生指定角色 ID 的 stages-seen 儲存鍵名（對應 bundle BA） */
export function getStagesSeenStorageKey(charId: string): string {
  return `${STAGES_SEEN_KEY_PREFIX}${charId}`;
}

/** 驗證並去重已看過的關卡 ID 清單 */
export function normalizeSeenStages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const validIds = new Set(stagesWithExpansion.map((stage) => stage.id));
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && validIds.has(item)) {
      seen.add(item);
    }
  }
  return [...seen];
}
