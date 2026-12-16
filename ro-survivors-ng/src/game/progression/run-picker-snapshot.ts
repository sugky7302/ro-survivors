import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import type { MessageArgs } from '../events/story';
import legacyLabels from './legacy-run-labels.json';
import type { BattlePickerChoice, BattlePickerState, BattlePickerUpgradeLine } from './picker-state';
import type { BattleSkillUpgradeEntry } from '../skills/skill-state';

const sources = new Set<BattlePickerState['source']>(['level', 'chest', 'bank']);
/** 舊快照的 `deity` 卡仍視為有效，讀檔時由還原流程略過，其他選項照常保留。 */
const kinds = new Set<string>(['new_skill', 'upgrade_skill', 'passive', 'run_item', 'deity', 'heal', 'zeny']);

const textKeys: Readonly<Record<string, string>> = legacyLabels.text;
const numberKeys: Readonly<Record<string, string>> = legacyLabels.number;

/** 將 v1 快照中的顯示文字換成 key 和插值參數。未知文字保留給匯入玩家。 */
function migrateLabel(source: string, args?: MessageArgs): { key: string; args?: MessageArgs } {
  if (Object.hasOwn(textKeys, source)) return { key: textKeys[source], args };
  const values: Record<number, number> = {};
  let index = 0;
  const template = source.replace(/\d+(?:,\d+)?/g, (value) => {
    values[index] = Number(value.replace(',', '.'));
    return `{${index++}}`;
  });
  if (index && Object.hasOwn(numberKeys, template)) {
    return { key: numberKeys[template], args: { ...values, ...args } };
  }
  return { key: source, args };
}

/** 遷移選卡快照的效果子項，保留升級數值及順序。 */
function migrateUpgradePart(part: BattlePickerUpgradeLine['part']): BattlePickerUpgradeLine['part'] {
  const migrated = typeof part.text === 'string' ? migrateLabel(part.text, part.textArgs) : undefined;
  return {
    ...part,
    ...(migrated ? { text: migrated.key, textArgs: migrated.args } : {}),
    ...(Array.isArray(part.parts) ? { parts: part.parts.map(migrateUpgradePart) } : {}),
  };
}

/** 讀取武器強化時遷移舊效果名稱。既有階級、屬性和加成維持原值。 */
export function migrateUpgradeEntry(entry: BattleSkillUpgradeEntry): BattleSkillUpgradeEntry {
  if (typeof entry.effect !== 'string') return entry;
  const migrated = migrateLabel(entry.effect, entry.effectArgs);
  return { ...entry, effect: migrated.key, effectArgs: migrated.args };
}

/** 依 v1 選卡欄位重新組裝已遷移的顯示資料。 */
function migratePickerChoice(choice: BattlePickerChoice): BattlePickerChoice {
  const description = migrateLabel(choice.descriptionKey, choice.descriptionArgs);
  const effect = typeof choice.effect === 'string' ? migrateLabel(choice.effect, choice.effectArgs) : undefined;
  return {
    ...choice,
    titleKey: migrateLabel(choice.titleKey).key,
    descriptionKey: description.key,
    descriptionArgs: description.args,
    badgeKey: typeof choice.badgeKey === 'string' ? migrateLabel(choice.badgeKey).key : undefined,
    freshKey: typeof choice.freshKey === 'string' ? migrateLabel(choice.freshKey).key : undefined,
    subKey: typeof choice.subKey === 'string' ? migrateLabel(choice.subKey).key : undefined,
    ...(effect ? { effect: effect.key, effectArgs: effect.args } : {}),
    ...(Array.isArray(choice.lines) ? {
      lines: choice.lines.map((line) => line?.part ? { ...line, part: migrateUpgradePart(line.part) } : line),
    } : {}),
  };
}

/** 將本機選卡存為 v1 手牌欄位，原作仍可讀取其類別和費用。 */
export function savePickerHand(picker: BattlePickerState | null): RunSnapshotV1['hand'] {
  if (!picker || !sources.has(picker.source)) return undefined;
  return picker.source === 'chest'
    ? { chest: [], cost: picker.chestCost, angular: picker }
    : { level: [], angular: picker };
}

/** 驗證手牌結構。舊原作未包含 Angular 手牌時，由模擬器依進度重擲。 */
export function loadPickerHand(hand: RunSnapshotV1['hand']): BattlePickerState | null {
  const picker = hand?.['angular'] as BattlePickerState | undefined;
  if (!picker || !sources.has(picker.source) || !Array.isArray(picker.choices) || !picker.choices.length ||
      !picker.choices.every((choice) => choice && kinds.has(choice.kind) &&
        typeof choice.id === 'string' && typeof choice.targetId === 'string' &&
        typeof choice.titleKey === 'string' && typeof choice.descriptionKey === 'string' &&
        typeof choice.icon === 'string' && Number.isFinite(choice.rarity))) {
    return null;
  }
  return { ...picker, choices: picker.choices.map(migratePickerChoice) };
}

/** 使用存檔中的有效次數，欄位無效時採職業預設值。 */
export function readPerkCount(left: unknown, id: string, fallback: number): number {
  if (!left || typeof left !== 'object' || !Object.hasOwn(left, id)) return fallback;
  const value = (left as Record<string, unknown>)[id];
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}
