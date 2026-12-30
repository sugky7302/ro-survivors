import type { RandomStream } from '@engine';
import { DIFFICULTY_SLIDERS, TIER3_MODIFIERS } from '../../difficulty/difficulty.catalog';
import { normalizeDifficulty } from '../../difficulty/difficulty.rules';
import type { DifficultyConfig } from '../../difficulty/difficulty.types';
import { HUNT_LEVELS, OATH_LEVEL, allowsHuntModifier, huntLevel, huntModifiers, huntRewards } from '../../difficulty/hunt-rewards';
import { getWorldEntryForStage, type WorldEntry } from '../../stages/world-map.catalog';
import { WorldEntryMode } from '../../stages/world-map.constants';

/** 新局只接受目前開放的難度。只有地獄可以啟用誓約。 */
export function prepareHunt(entry: WorldEntry, config: DifficultyConfig) {
  const hunt = buildHunt(entry, config);
  if (!hunt) return null;
  const { level, modifiers } = hunt.selection;
  if (!HUNT_LEVELS.some(current => current === level) || (level !== OATH_LEVEL && modifiers.length)) return null;
  return hunt;
}

/** 驗證當局倍率與關卡限制。只供還原、開發試玩與正式入場驗證共用。 */
export function buildHunt(entry: WorldEntry, config: DifficultyConfig) {
  const { gate, entryId, regionId, floorId, stageId } = entry;
  if (!gate || entry.mode !== WorldEntryMode.Hunt) return null;
  const normalized = normalizeDifficulty({ ...config });
  if (DIFFICULTY_SLIDERS.some(({ key }) => normalized[key] !== config[key]) ||
    TIER3_MODIFIERS.some(({ key }) => normalized[key] !== config[key]) ||
    normalized.easy !== config.easy) return null;
  const hasBoss = !!gate.mvp?.id || gate.minis.length > 0;
  const modifiers = huntModifiers(config);
  if (modifiers.some(key => !allowsHuntModifier(key, gate.tier, !!config.easy, hasBoss))) return null;
  const selection = { version: gate.huntEncounter ? 2 as const : gate.huntDropVersion ?? 1 as const, entryId, regionId, floorId, stageId, level: huntLevel(config), modifiers };
  return { selection, rewards: huntRewards(config, gate.tier, hasBoss) };
}

/** 已核對的狩獵設定。獎勵只在開局及還原時計算。 */
export type Hunt = NonNullable<ReturnType<typeof prepareHunt>>;

/** 固定資料版本及下一次抽取狀態。倍率由遊戲規則重建，不採信匯入檔提供的數值。 */
export interface HuntSnapshot {
  readonly selection: Hunt['selection'];
  readonly seed: number;
  readonly rng: ReturnType<NonNullable<RandomStream['capture']>>;
}

/** 只允許可重建的 32 位元種子及亂數狀態。 */
function isUint32(value: unknown): value is number {
  return typeof value === 'number' && (value >>> 0) === value;
}

/** 驗證匯入或續玩的狩獵快照。不同入口、過新版本、重複規則或亂數遺失均不得續玩。 */
export function restoreHunt(
  saved: unknown, stage: string, expanded: boolean, difficulty: unknown,
): Hunt | null {
  const record = saved as Partial<HuntSnapshot> | null;
  if (!record?.selection || !isUint32(record.seed) || !isUint32(record.rng?.state) ||
    !['lcg', 'mulberry32'].includes(record.rng.mode) || !difficulty || typeof difficulty !== 'object') return null;
  const entry = getWorldEntryForStage(stage, expanded);
  const hunt = entry && buildHunt(entry, difficulty as DifficultyConfig);
  if (!hunt) return null;
  const { version, entryId, regionId, floorId, stageId, level, modifiers } = record.selection;
  const expected = hunt.selection;
  // 第 1 版是區域更新前的狩獵。保留原波次、首領與卡片抽取順序。
  return (version === expected.version || version === 1) && entryId === expected.entryId && regionId === expected.regionId &&
    floorId === expected.floorId && stageId === stage && level === expected.level && Array.isArray(modifiers) &&
    modifiers.length === expected.modifiers.length && modifiers.every((key, index) => key === expected.modifiers[index])
    ? { ...hunt, selection: { ...expected, version } } : null;
}
