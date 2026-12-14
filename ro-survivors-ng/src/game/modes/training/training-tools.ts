import { PRIMARY_STATS, type PrimaryStat } from '../../characters';
import {
  MONSTER_ELEMENTS, MONSTER_RACES, MONSTER_SIZES, MonsterElement, MonsterRace, MonsterSize,
} from '../../monsters/monster-attributes';

/** 對應魔物目錄的訓練目標。只有蟻后會主動攻擊。 */
export const PracticeTarget = { Poring: 'poring', Maya: 'maya' } as const;
/** 限制訓練場可生成的魔物，避免載入一般關卡的其他首領。 */
export type PracticeTarget = (typeof PracticeTarget)[keyof typeof PracticeTarget];

/** 假人的生命、防禦與命中分類。 */
export interface DummySetup {
  readonly hp: number;
  readonly defense: number;
  readonly magicDefense: number;
  readonly element: MonsterElement;
  readonly race: MonsterRace;
  readonly size: MonsterSize;
}

/** 表單初次開啟時顯示的假人設定。 */
export const DEFAULT_DUMMY_SETUP: DummySetup = {
  hp: 10_000, defense: 0, magicDefense: 0,
  element: MonsterElement.Neutral, race: MonsterRace.Formless, size: MonsterSize.Medium,
};

/** 交給訓練頁處理的可序列化意圖。 */
export type TrainingIntent =
  | { readonly type: 'replaceDummies'; readonly count: number; readonly setup: DummySetup }
  | { readonly type: 'updateDummies'; readonly setup: DummySetup }
  | { readonly type: 'challengeMaya' }
  | { readonly type: 'clearDummies' }
  | { readonly type: 'grantRunItem'; readonly itemId: string; readonly quality: number }
  | { readonly type: 'useRunItem'; readonly instanceId: string }
  | { readonly type: 'setSkill'; readonly skillId: string; readonly level: number }
  | { readonly type: 'removeSkill'; readonly skillId: string }
  | { readonly type: 'setTalent'; readonly talentId: string; readonly rank: number }
  | { readonly type: 'setStat'; readonly stat: PrimaryStat; readonly value: number }
  | { readonly type: 'setLevel'; readonly level: number };

/** 工具選單的一個項目。 */
export interface TrainingOption {
  readonly id: string;
  readonly nameKey: string;
}

/** 有等級上限的技能或天賦選項。 */
export interface TrainingRankOption extends TrainingOption {
  readonly maxRank: number;
}

/** 每個可用假人的識別碼及設定。 */
export interface TrainingDummyView {
  readonly id: string;
  readonly setup: DummySetup;
}

/** 工具表單需要的選項及目前訓練狀態。 */
export interface TrainingToolsView {
  readonly skillOptions: readonly TrainingRankOption[];
  readonly talentOptions: readonly TrainingRankOption[];
  readonly runItemOptions: readonly TrainingOption[];
  readonly availableRunItems: readonly TrainingOption[];
  readonly dummies: readonly TrainingDummyView[];
  readonly level: number;
  readonly status: 'pendingArena' | 'ready';
}

/** 可顯示給玩家的驗證錯誤。 */
export type TrainingErrorKey = `training.errors.${'invalidValue' | 'dummyCount' | 'skillNotInJob' |
  'skillLevelUnsupported' | 'talentUnavailable' | 'talentRankUnsupported' | 'itemUnavailable'}`;

/** 提交意圖的結果。拒絕時提供可翻譯的原因。 */
export type TrainingToolResult = { readonly ok: true } | { readonly ok: false; readonly key: TrainingErrorKey };

/** 驗證成功時附上可安全提交的意圖。 */
export type TrainingIntentValidation =
  | { readonly ok: true; readonly intent: TrainingIntent }
  | Extract<TrainingToolResult, { ok: false }>;

/** 可召喚的假人數量上限。 */
export const MAX_TRAINING_DUMMIES = 20;
/** 升級工具與現有測試指令共用的戰鬥等級、素質上限。 */
export const MAX_TRAINING_VALUE = 999;
/** 驗證失敗時使用的一般數值錯誤。 */
const INVALID_VALUE = { ok: false, key: 'training.errors.invalidValue' } as const;

/** 確認輸入可供欄位查詢。 */
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 驗證數量或等級是否為指定範圍內的整數。 */
function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** 驗證怪物分類及素質。複製核准欄位以隔離表單參照。 */
function validateSetup(raw: unknown): DummySetup | undefined {
  if (!record(raw)) return undefined;
  const { hp, defense, magicDefense } = raw;
  const element = MONSTER_ELEMENTS.find((id) => id === raw['element']);
  const race = MONSTER_RACES.find((id) => id === raw['race']);
  const size = MONSTER_SIZES.find((id) => id === raw['size']);
  if (!integer(hp, 1, Number.MAX_SAFE_INTEGER) || !integer(defense, 0, Number.MAX_SAFE_INTEGER) ||
    !integer(magicDefense, 0, Number.MAX_SAFE_INTEGER) || !element || !race || !size) return undefined;
  return { hp, defense, magicDefense, element, race, size };
}

/** 依目前訓練選項驗證表單或外部提交的意圖。 */
export function validateTrainingIntent(raw: unknown, view: TrainingToolsView): TrainingIntentValidation {
  if (!record(raw)) return INVALID_VALUE;
  const type = raw['type'];
  switch (type) {
    case 'replaceDummies':
    case 'updateDummies': {
      const count = raw['count'];
      if (type === 'replaceDummies' && !integer(count, 1, MAX_TRAINING_DUMMIES)) {
        return { ok: false, key: 'training.errors.dummyCount' };
      }
      const setup = validateSetup(raw['setup']);
      if (!setup) return INVALID_VALUE;
      return { ok: true, intent: type === 'replaceDummies' && typeof count === 'number'
        ? { type, count, setup } : { type: 'updateDummies', setup } };
    }
    case 'challengeMaya':
    case 'clearDummies':
      return { ok: true, intent: { type } };
    case 'setSkill':
    case 'removeSkill': {
      const skill = view.skillOptions.find(({ id }) => id === raw['skillId']);
      if (!skill) return { ok: false, key: 'training.errors.skillNotInJob' };
      if (type === 'removeSkill') return { ok: true, intent: { type, skillId: skill.id } };
      const level = raw['level'];
      return integer(level, 1, skill.maxRank)
        ? { ok: true, intent: { type, skillId: skill.id, level } }
        : { ok: false, key: 'training.errors.skillLevelUnsupported' };
    }
    case 'setTalent': {
      const talent = view.talentOptions.find(({ id }) => id === raw['talentId']);
      if (!talent) return { ok: false, key: 'training.errors.talentUnavailable' };
      const rank = raw['rank'];
      return integer(rank, 0, talent.maxRank)
        ? { ok: true, intent: { type, talentId: talent.id, rank } }
        : { ok: false, key: 'training.errors.talentRankUnsupported' };
    }
    case 'grantRunItem': {
      const item = view.runItemOptions.find(({ id }) => id === raw['itemId']);
      if (!item) return { ok: false, key: 'training.errors.itemUnavailable' };
      const quality = raw['quality'];
      return integer(quality, 0, 4) ? { ok: true, intent: { type, itemId: item.id, quality } } : INVALID_VALUE;
    }
    case 'useRunItem': {
      const item = view.availableRunItems.find(({ id }) => id === raw['instanceId']);
      return item ? { ok: true, intent: { type, instanceId: item.id } }
        : { ok: false, key: 'training.errors.itemUnavailable' };
    }
    case 'setStat': {
      const stat = PRIMARY_STATS.find((id) => id === raw['stat']);
      const value = raw['value'];
      return stat && integer(value, 0, MAX_TRAINING_VALUE) ? { ok: true, intent: { type, stat, value } } : INVALID_VALUE;
    }
    case 'setLevel': {
      const level = raw['level'];
      return integer(level, 1, MAX_TRAINING_VALUE) ? { ok: true, intent: { type, level } } : INVALID_VALUE;
    }
    default:
      return INVALID_VALUE;
  }
}
