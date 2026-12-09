/**
 * 裝備詞綴明細共用規則（對齊原作 Ri / #cp-eq-current）。
 * 回傳「靜態詞條 → 稀有內建（★）→ 隨機詞綴」文字清單；數值照原作 VX 取精煉後的值，
 * 精煉後的固定值與百分點均取整數顯示。
 */

import {
  getAffixStatEffects,
  getEffectiveItemTier,
  getEquipmentById,
  getRareImplicitEffects,
} from './equipment.rules';
import { ForgeSkillEffectKind } from './forge-skill-effect';
import { readForgeState } from './forge.rules';
import { getRefineMultiplier } from './refine.rules';
import type { GearAffix } from './types';
import type { Translator } from '@shared/lib/i18n/catalog';

const PRIMARY_STAT_KEYS = new Set(['str', 'agi', 'vit', 'int', 'dex', 'luk']);

const AFFIX_LABEL_KEYS: Readonly<Record<string, string>> = {
  str: 'attribute.stat.str',
  agi: 'attribute.stat.agi',
  vit: 'attribute.stat.vit',
  int: 'attribute.stat.int',
  dex: 'attribute.stat.dex',
  luk: 'attribute.stat.luk',
  crit: 'equipment.affix.crit',
  pierce: 'equipment.affix.pierce',
  cd: 'equipment.affix.cd',
  area: 'equipment.affix.area',
  hp: 'equipment.affix.hp',
  armor: 'equipment.affix.armor',
  spd: 'equipment.affix.spd',
  flee: 'equipment.affix.flee',
  discovery: 'equipment.affix.discovery',
  basic: 'equipment.affix.basic',
  dmg: 'equipment.affix.dmg',
  cast: 'equipment.affix.cast',
  regen: 'equipment.affix.regen',
  pickup: 'equipment.affix.pickup',
  exp: 'equipment.affix.exp',
  zeny: 'equipment.affix.zeny',
  dodge: 'equipment.affix.dodge',
};

const AFFIX_PERCENT_STATS = new Set<string>([
  'crit', 'pierce', 'cd', 'area', 'spd', 'flee', 'discovery',
  'dmg', 'cast', 'exp', 'zeny', 'dodge',
]);

const RARE_IMPLICIT_LABELS: Readonly<Record<string, string>> = {
  str: 'attribute.stat.str',
  agi: 'attribute.stat.agi',
  vit: 'attribute.stat.vit',
  int: 'attribute.stat.int',
  dex: 'attribute.stat.dex',
  luk: 'attribute.stat.luk',
  areaMult: 'equipment.affix.area',
  armor: 'equipment.affix.armor',
  bossUndeadMult: 'equipment.affix.bossUndeadMult',
  castHaste: 'equipment.affix.cast',
  critChance: 'equipment.affix.crit',
  critMult: 'equipment.affix.critMult',
  damageMult: 'equipment.affix.dmg',
  damageReduction: 'equipment.affix.damageReduction',
  discovery: 'equipment.affix.discovery',
  dotDmg: 'equipment.affix.dotDmg',
  doubleChance: 'equipment.affix.doubleChance',
  extraProjectiles: 'equipment.affix.extraProjectiles',
  flee: 'equipment.affix.flee',
  haste: 'equipment.affix.cd',
  lowHpDamage: 'equipment.affix.lowHpDamage',
  maxHp: 'equipment.affix.hp',
  maxHpPct: 'equipment.affix.hp',
  pickupRadius: 'equipment.affix.pickup',
  potionMult: 'equipment.affix.potionMult',
  projSpeedMult: 'equipment.affix.projSpeedMult',
  reachMult: 'equipment.affix.reachMult',
  regen: 'equipment.affix.regen',
  speedMult: 'equipment.affix.spd',
  stunChance: 'equipment.affix.stunChance',
  zenyMult: 'equipment.affix.zeny',
};

const RARE_IMPLICIT_PERCENT = new Set<string>([
  'areaMult', 'bossUndeadMult', 'critChance', 'critMult', 'damageMult',
  'damageReduction', 'discovery', 'dotDmg', 'doubleChance', 'flee',
  'lowHpDamage', 'maxHpPct', 'potionMult', 'projSpeedMult', 'reachMult',
  'speedMult', 'stunChance', 'zenyMult',
]);

/** 一列裝備詞綴及其內建詞綴標記。 */
export interface GearAffixLine {
  readonly text: string;
  readonly starred: boolean;
}

/** 翻譯新制裝備的條件技能效果，供詞條候選與裝備說明共用。 */
export function formatForgeSkillAffix(affix: GearAffix, translate: Translator): string | undefined {
  const { stat, skill, value } = affix;
  const percent = Math.round(value * 100);
  switch (stat) {
    case ForgeSkillEffectKind.Element:
      return translate('equipment.forge.skillElement', { element: translate(`skill.tag.${skill}`), percent });
    case ForgeSkillEffectKind.Summon:
    case ForgeSkillEffectKind.Healing:
      return translate(`equipment.forge.${stat}`, { percent });
    default:
      return undefined;
  }
}

/** 將效果值格式化為整數百分點。 */
function fmtPercent(value: number): string {
  return String(Math.round(value * 100));
}

/** 將固定值格式化為整數。 */
function fmtFlat(value: number): string {
  return String(Math.round(value));
}

/** 顯示原作順序的詞綴與精煉後數值。新制顯示實例已套用品質的詞條。 */
export function buildGearAffixLines(
  gear: {
    readonly itemId: number;
    readonly tier?: number;
    readonly refine?: number;
    readonly affixes?: readonly unknown[];
    readonly forge?: unknown;
  },
  translate: Translator,
  skillName?: (skillId: string) => string,
): GearAffixLine[] {
  if (readForgeState(gear)) {
    return ((gear.affixes ?? []) as readonly GearAffix[]).map((affix) => ({
      text: formatAffix(affix, 1, translate, skillName),
      starred: false,
    }));
  }
  const lines: GearAffixLine[] = [];
  const def = getEquipmentById(gear.itemId);
  const refineMult = getRefineMultiplier(gear.refine ?? 0);
  const tier = getEffectiveItemTier(gear);

  // 靜態詞條（翻譯鍵，原作 vL 亦乘精煉倍率，但文字為固定描述）
  for (const bonus of def?.bonuses ?? []) {
    lines.push({ text: translate(bonus.text), starred: false });
  }

  // 稀有內建詞條（★，乘精煉倍率）
  for (const effect of getRareImplicitEffects(gear.itemId, tier)) {
    const refined = effect.value * refineMult;
    lines.push({
      text: formatLabeled(effect.stat, refined, RARE_IMPLICIT_LABELS, RARE_IMPLICIT_PERCENT, translate),
      starred: true,
    });
  }

  // 隨機詞綴（主要素質乘倍率後取整）
  for (const affix of (gear.affixes ?? []) as readonly GearAffix[]) {
    lines.push({ text: formatAffix(affix, refineMult, translate, skillName), starred: false });
  }

  return lines;
}

/** 以屬性 key 顯示帶正號的固定值或百分點。 */
function formatLabeled(
  stat: string,
  value: number,
  labels: Readonly<Record<string, string>>,
  percentSet: ReadonlySet<string>,
  translate: Translator,
): string {
  const label = translate(labels[stat] ?? stat);
  if (percentSet.has(stat)) {
    return `+${fmtPercent(value)}% ${label}`;
  }
  return `+${fmtFlat(value)} ${label}`;
}

/** 依詞綴類型取得語系 key 並套用精煉倍率。 */
function formatAffix(
  affix: GearAffix,
  refineMult: number,
  translate: Translator,
  skillName?: (skillId: string) => string,
): string {
  const forgeText = formatForgeSkillAffix(affix, translate);
  if (forgeText) return forgeText;
  if (affix.stat === 'skill' && affix.skill) {
    const name = translate(skillName ? skillName(affix.skill) : affix.skill);
    return `+${fmtPercent(affix.value * refineMult)}% ${name}`;
  }
  if (affix.stat === 'basic') {
    const label = translate('equipment.affix.basic');
    return `+${fmtPercent(affix.value * refineMult)}% ${label}`;
  }
  const effect = getAffixStatEffects([affix])[0];
  if (!effect) return '';
  const refined = effect.value * refineMult;
  if (PRIMARY_STAT_KEYS.has(effect.stat)) {
    const label = translate(AFFIX_LABEL_KEYS[affix.stat] ?? affix.stat);
    return `+${Math.round(refined)} ${label}`;
  }
  const label = translate(AFFIX_LABEL_KEYS[affix.stat] ?? affix.stat);
  if (AFFIX_PERCENT_STATS.has(affix.stat)) {
    return `+${fmtPercent(refined)}% ${label}`;
  }
  return `+${fmtFlat(refined)} ${label}`;
}
