/**
 * 裝備詞綴明細共用規則（對齊原作 Ri / #cp-eq-current）。
 * 先列出固定屬性，再列出隨機屬性。數值照原作 VX 取精煉後的值，
 * 固定值、百分點與加速點數沿用戰鬥數值。
 */

import {
  getAffixStatEffects, getEffectiveItemTier, getGearBaseBonuses, getRareImplicitEffects,
  ForgeSkillEffectKind, FORGE_QUALITIES, forgeQualityForState, readForgeState,
  getGearAffixRefineMultiplier, getGearInnateRefineMultiplier, isSkillLevelTarget, SKILL_LEVEL_NAMES,
  type GearAffix, type GearInstance,
} from '@game/equipment';
import { SKILL_LEVEL_AFFIX } from '@game/items';
import type { Translator } from '@web/adapters/locale';

const AFFIX_NUMBER_FORMAT = new Intl.NumberFormat('en', { useGrouping: false, maximumFractionDigits: 1 });

const PRIMARY_STAT_KEYS = new Set(['str', 'agi', 'vit', 'int', 'dex', 'luk']);

const AFFIX_LABEL_KEYS: Readonly<Record<string, string>> = {
  str: 'attribute.stat.str',
  agi: 'attribute.stat.agi',
  vit: 'attribute.stat.vit',
  int: 'attribute.stat.int',
  dex: 'attribute.stat.dex',
  luk: 'attribute.stat.luk',
  crit: 'equipment.affix.crit',
  critDmg: 'equipment.affix.critMult',
  damageReduction: 'equipment.affix.damageReduction',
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
  'crit', 'critDmg', 'damageReduction', 'pierce', 'area', 'spd', 'flee', 'discovery',
  'dmg', 'exp', 'zeny', 'dodge',
]);

const EFFECT_LABEL_KEYS: Readonly<Record<string, string>> = {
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
  expMult: 'equipment.affix.exp',
  pierceChance: 'equipment.affix.pierce',
  pickupRadius: 'equipment.affix.pickup',
  potionMult: 'equipment.affix.potionMult',
  projSpeedMult: 'equipment.affix.projSpeedMult',
  reachMult: 'equipment.affix.reachMult',
  regen: 'equipment.affix.regen',
  speedMult: 'equipment.affix.spd',
  stunChance: 'equipment.affix.stunChance',
  zenyMult: 'equipment.affix.zeny',
};

const EFFECT_PERCENT_STATS = new Set<string>([
  'areaMult', 'bossUndeadMult', 'critChance', 'critMult', 'damageMult',
  'damageReduction', 'discovery', 'dotDmg', 'doubleChance', 'flee',
  'expMult', 'lowHpDamage', 'maxHpPct', 'pierceChance', 'potionMult', 'projSpeedMult', 'reachMult',
  'speedMult', 'stunChance', 'zenyMult',
]);

/** 一列裝備效果及其來源。來源區別固定與隨機屬性。 */
export interface GearAffixLine {
  readonly text: string;
  readonly source: 'fixed' | 'random';
}

/** 把裝備屬性加上固定或隨機標記，供清單及文字提示共用。 */
export function formatGearAffixLine(line: GearAffixLine): string {
  if (line.source === 'fixed') return `◆ ${line.text}`;
  if (line.source === 'random') return `◇ ${line.text}`;
  return line.text;
}

/** 翻譯新制裝備的條件技能效果，供詞條候選與裝備說明共用。 */
export function formatForgeSkillAffix(affix: GearAffix, translate: Translator): string | undefined {
  const { stat, skill, value } = affix;
  const percent = Number(fmtPercent(value));
  if (stat.startsWith('more_')) return translate('equipment.growth.more',
    { tag: translate('skill.tag.' + stat.slice(5)), percent });
  if (stat === 'extraEcho') return translate('equipment.growth.echoRate', { percent });
  if (stat.startsWith('damage_') || stat.startsWith('shape_') || stat.startsWith('resist_')) {
    const tag = stat.split('_')[1];
    const label = translate('skill.tag.' + tag);
    return translate(stat.startsWith('resist_') ? 'equipment.growth.resist' : 'equipment.growth.damage',
      { tag: label, percent });
  }
  if (stat === 'attackRate' || stat === 'echoRate') return translate('equipment.growth.' + stat, { percent });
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

/** 將內部比例換算成畫面上的百分點。 */
function fmtPercent(value: number): string {
  return formatGearAffixValue(value * 100);
}

/** 將顯示值四捨五入到一位小數，省略尾零。非零加成至少顯示 0.1。 */
export function formatGearAffixValue(value: number): string {
  const rounded = AFFIX_NUMBER_FORMAT.format(Number(value.toPrecision(12)));
  return value !== 0 && (rounded === '0' || rounded === '-0') ? String(Math.sign(value) / 10) : rounded;
}

/** 將已換算的裝備效果或差值顯示為其屬性的百分點或固定點數。 */
export function formatGearStatEffect(stat: string, value: number, translate: Translator): string {
  return formatLabeled(stat, value, EFFECT_LABEL_KEYS, EFFECT_PERCENT_STATS, translate);
}

/** 顯示原作順序的詞綴與精煉後數值。新制顯示實例已套用品質的詞條。 */
export function buildGearAffixLines(
  gear: {
    readonly itemId: number;
    readonly tier?: number;
    readonly affixPoolRules?: 1 | 2;
    readonly refine?: number;
    readonly affixes?: readonly unknown[];
    readonly forge?: unknown;
    readonly refinement?: GearInstance['refinement'];
    readonly qualityUpgrade?: GearInstance['qualityUpgrade'];
  },
  translate: Translator,
  skillName?: (skillId: string) => string,
): GearAffixLine[] {
  const forge = readForgeState(gear);
  if (forge) {
    const quality = forgeQualityForState(forge, gear.refine ?? 0);
    const fixedSlots = gear.qualityUpgrade?.fixedCount ?? FORGE_QUALITIES[quality].fixed;
    return ((gear.affixes ?? []) as readonly GearAffix[]).map((affix, index) => ({
      text: formatAffix(affix, 1, translate, skillName),
      // materializeForge 依序保存固定欄位與已取得的隨機欄位。
      source: index < fixedSlots ? 'fixed' : 'random',
    }));
  }
  const lines: GearAffixLine[] = [];
  const refineMult = getGearAffixRefineMultiplier(gear);
  const innateMult = getGearInnateRefineMultiplier(gear);
  const tier = getEffectiveItemTier(gear);

  // 未替換的固定詞綴沿用原語系文字。替換值與戰鬥效果共用。
  for (const bonus of getGearBaseBonuses(gear.itemId, gear.affixPoolRules)) {
    const effects = bonus.effects.filter(({ stat }) => !gear.qualityUpgrade?.replacedInnate?.includes(stat));
    if (bonus.text && effects.length === bonus.effects.length) {
      lines.push({ text: translate(bonus.text), source: 'fixed' });
      continue;
    }
    for (const { stat, value } of effects) {
      lines.push({
        text: formatGearStatEffect(stat, value * innateMult, translate),
        source: 'fixed',
      });
    }
  }

  // 稀有內建詞條也屬於固定屬性，並套用精煉倍率。
  for (const effect of getRareImplicitEffects(gear.itemId, tier, gear.affixPoolRules)) {
    if (gear.qualityUpgrade?.replacedInnate?.includes(effect.stat)) continue;
    const refined = effect.value * innateMult;
    lines.push({
      text: formatGearStatEffect(effect.stat, refined, translate),
      source: 'fixed',
    });
  }

  // 隨機詞綴（主要素質乘倍率後取整）
  const affixes = (gear.affixes ?? []) as readonly GearAffix[];
  const format = gear.affixPoolRules === undefined ? formatAffix : formatSlotGearAffix;
  for (const [index, affix] of affixes.entries()) {
    const text = format(affix, refineMult, translate, skillName);
    lines.push({ text, source: index < (gear.qualityUpgrade?.fixedCount ?? 0) ? 'fixed' : 'random' });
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
  const points = stat === 'haste' || stat === 'castHaste' ? value * 100 : value;
  return `+${formatGearAffixValue(PRIMARY_STAT_KEYS.has(stat) ? Math.round(points) : points)} ${label}`;
}

/** 依詞綴類型取得語系 key 並套用精煉倍率。 */
export function formatAffix(
  affix: GearAffix,
  refineMult: number,
  translate: Translator,
  skillName?: (skillId: string) => string,
): string {
  if (affix.stat === SKILL_LEVEL_AFFIX && affix.value === 1 && isSkillLevelTarget(affix.skill)) {
    return translate('equipment.affix.skillLevel', { skill: translate(SKILL_LEVEL_NAMES[affix.skill]) });
  }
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
  const value = effect.stat === 'haste' || effect.stat === 'castHaste' ? effect.value * 100 : effect.value;
  return formatLabeled(affix.stat, value * refineMult, AFFIX_LABEL_KEYS, AFFIX_PERCENT_STATS, translate);
}

/** 格式化部位詞綴。此規則的拾取半徑是比例，需顯示為百分比。 */
export function formatSlotGearAffix(
  affix: GearAffix,
  refineMult: number,
  translate: Translator,
  skillName?: (skillId: string) => string,
): string {
  return affix.stat === 'pickup'
    ? `+${fmtPercent(affix.value * refineMult)}% ${translate('equipment.affix.pickupPercent')}`
    : formatAffix(affix, refineMult, translate, skillName);
}
