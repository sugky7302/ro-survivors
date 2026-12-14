import { RUNES, RUNE_WORDS, type RuneEffects, type RuneId, type RuneWord } from './runes.catalog';
import { getEquipmentById } from './equipment.rules';
import { ForgeSocketKind, quoteForgeSocket, type ForgeSocketGear } from './forge-sockets.rules';
import { ForgeSkillEffectKind, type ForgeSkillEffect } from './forge-skill-effect';
import { EquipmentSlotId } from './equipment.types';
import { readForgeState } from './forge.rules';

/** 符文之語在配裝中的固定預設優先序。 */
export const RUNE_WORD_SLOT_ORDER = [EquipmentSlotId.Weapon, EquipmentSlotId.Shield, EquipmentSlotId.Armor,
  EquipmentSlotId.Garment, EquipmentSlotId.Shoes] as const;

/** 疾風翎只接受已驗證主投射物計數的兩個技能。 */
export const WIND_FEATHER_SKILLS = ['arrow_repel', 'shuriken'] as const;

/** 疾風翎目前允許指派的技能。 */
export type WindFeatherSkill = typeof WIND_FEATHER_SKILLS[number];

/** 配裝依指定的 UID 套用一組符文之語。null 表示關閉。 */
export interface RuneWordSelection {
  readonly uid: string | null;
  readonly skill?: WindFeatherSkill;
}

/** 舊局使用當時的星瀾裝備資格。 */
interface RuneWordRules {
  readonly legacyStarTide?: boolean;
}

/** 可辨識符文資料才允許新增鑲嵌。既有未知 ID 仍可清除。 */
export function isRuneId(value: unknown): value is RuneId {
  return typeof value === 'string' && Object.hasOwn(RUNES, value);
}

/** 依裝備現有資格與孔序查找仍可完成的配方。 */
export function possibleRuneWords(gear: ForgeSocketGear, rules?: RuneWordRules): readonly RuneWord[] {
  if (gear.baseProgress) return [];
  const quote = quoteForgeSocket(gear, ForgeSocketKind.Rune);
  const slots = gear.runes ?? [];
  const name = getEquipmentById(gear.itemId)?.slot;
  if (!quote || !name || !quote.limit || slots.length > quote.limit) return [];
  return RUNE_WORDS.filter((word) => word.slots.includes(name) && word.runes.length <= quote.limit &&
    word.quality <= quote.quality &&
    (!rules?.legacyStarTide || word.id !== 'starTide' || readForgeState(gear)?.legacyRelic) &&
    slots.every((rune, index) => rune === null || rune === word.runes[index]));
}

/** 只有開頭孔序完整且尾端空白時才成立。 */
export function matchRuneWord(gear: ForgeSocketGear, rules?: RuneWordRules): RuneWord | undefined {
  return possibleRuneWords(gear, rules).find((word) => word.runes.every((rune, index) => gear.runes?.[index] === rune));
}

/** 可穿戴裝備依欄位排列，避免使用倉庫順序作為預設。 */
export function equippedRuneWords(
  equipped: Readonly<Record<string, string>>, inventory: readonly (ForgeSocketGear & { readonly uid: string })[],
  rules?: RuneWordRules,
): readonly { readonly uid: string; readonly word: RuneWord }[] {
  return RUNE_WORD_SLOT_ORDER.flatMap((slot) => {
    const gear = inventory.find(({ uid }) => uid === equipped[slot]);
    if (!gear || getEquipmentById(gear.itemId)?.slot !== slot) return [];
    const word = matchRuneWord(gear, rules);
    return word ? [{ uid: gear.uid, word }] : [];
  });
}

/** 指定失效時停用。沒有指定時採用既定欄位順序。 */
export function activeRuneWord(
  equipped: Readonly<Record<string, string>>, inventory: readonly (ForgeSocketGear & { readonly uid: string })[],
  selection?: RuneWordSelection,
  rules?: RuneWordRules,
) {
  const words = equippedRuneWords(equipped, inventory, rules);
  if (selection) return words.find(({ uid }) => uid === selection.uid);
  return words[0];
}

/** 單枚符文全身按 ID 去重。追加效果只採用選定配方。 */
export function collectRuneEffects(
  equipped: readonly ForgeSocketGear[], word?: RuneWord, assignedSkill?: WindFeatherSkill,
) {
  const ids = new Set<RuneId>();
  for (const gear of equipped) {
    if (gear.baseProgress) continue;
    const quote = quoteForgeSocket(gear, ForgeSocketKind.Rune);
    if (!quote?.limit) continue;
    for (const rune of (gear.runes ?? []).slice(0, quote.limit)) if (isRuneId(rune)) ids.add(rune);
  }
  const effects: RuneEffects[] = [...ids].map((id) => RUNES[id].effects);
  if (word) effects.push(word.effects);
  const skills: ForgeSkillEffect[] = effects.flatMap((effect) => effect.skills ?? []);
  if (word?.assignsSkill && assignedSkill && WIND_FEATHER_SKILLS.includes(assignedSkill)) {
    skills.push({ stat: ForgeSkillEffectKind.Projectile, skill: assignedSkill, value: 1 });
  }
  /** 合併所有符文效果對指定屬性的加成，忽略未提供該屬性的效果。 */
  const sum = (key: 'hp' | 'armor' | 'speed' | 'pickup') => effects.reduce((value, effect) => value + (effect[key] ?? 0), 0);
  return { hp: Math.min(0.10, sum('hp')), armor: Math.min(2, sum('armor')), speed: Math.min(0.10, sum('speed')),
    pickup: Math.min(0.15, sum('pickup')), skills };
}
