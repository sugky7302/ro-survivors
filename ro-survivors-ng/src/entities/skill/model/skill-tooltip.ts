import { formatLocale, type Locale, type TranslationArgs, type Translator } from '@shared/lib/i18n';
import { ACTIVE_SKILL_SPECS } from './skill-specs';
import { BASIC_SKILL_BATTLE_DESCRIPTIONS, BASIC_SKILL_DESCRIPTIONS, SKILL_WIKI_DESC_KEYS } from './skill-wiki-meta';
import { getSkill } from './skill-rules';
import type { SkillTag, SkillType } from './skill';
import { skillTooltipStatsRows, type SkillTooltipStat } from './skill-tooltip-stats';

/** 技能提示中的一列數值。呼叫端可先套用語系及數值格式。 */
export interface SkillTooltipRow {
  readonly label: string;
  readonly value: string;
}

/** 技能提示內容。局內道具可另外提供品質階供標題著色。 */
export interface SkillTooltipData {
  readonly id: string;
  readonly nameKey?: string;
  readonly quality?: number;
  readonly icon?: string;
  readonly level?: number;
  readonly type?: SkillType;
  readonly tags?: readonly SkillTag[];
  readonly descriptionKey?: string;
  readonly descriptionArgs?: TranslationArgs;
  readonly rows?: readonly SkillTooltipRow[];
  readonly upgrades?: readonly string[];
}

/**
 * 取得首級說明的語言 key。
 * 戰鬥提示的普攻說明沿用戰鬥介面既有文字。
 */
export function skillTooltipDescription(skillId: string, context: 'general' | 'battle' = 'general'): string {
  const basics = context === 'battle' ? BASIC_SKILL_BATTLE_DESCRIPTIONS : BASIC_SKILL_DESCRIPTIONS;
  return basics[skillId] ?? SKILL_WIKI_DESC_KEYS[skillId] ?? getSkill(skillId)?.desc ?? '';
}

/** 技能提示在 HUD 更新時會重用各語系的數字格式。 */
const statFormatters = new Map<Locale, {
  readonly integer: Intl.NumberFormat;
  readonly seconds: Intl.NumberFormat;
  readonly percent: Intl.NumberFormat;
  readonly signedPercent: Intl.NumberFormat;
}>();

/** 依介面語系格式化技能提示。主要命中計數只顯示實際值。 */
export function formatSkillTooltipStats(
  stats: readonly SkillTooltipStat[], locale: Locale, translate: Translator,
): SkillTooltipRow[] {
  if (!stats.length) return [];
  let formatters = statFormatters.get(locale);
  if (!formatters) {
    const languageTag = formatLocale(locale, 'interface');
    formatters = {
      integer: new Intl.NumberFormat(languageTag, { maximumFractionDigits: 0 }),
      seconds: new Intl.NumberFormat(languageTag, { maximumFractionDigits: 2 }),
      percent: new Intl.NumberFormat(languageTag, { style: 'percent', maximumFractionDigits: 0 }),
      signedPercent: new Intl.NumberFormat(languageTag, {
        style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero',
      }),
    };
    statFormatters.set(locale, formatters);
  }
  const { integer, seconds, percent, signedPercent } = formatters;
  return stats.map(({ labelKey: label, ...stat }) => {
    if ('textKey' in stat) return { label, value: translate(stat.textKey) };

    const value = stat.format === 'seconds' ? seconds.format(stat.value) + ' s'
      : stat.format === 'percent' ? percent.format(stat.value)
      : stat.format === 'modifier' ? signedPercent.format(stat.value)
      : integer.format(stat.value);
    if (label === 'skill.tooltip.targets' || label === 'skill.tooltip.hitsPerTarget' ||
        label === 'skill.tooltip.projectiles') return { label, value };
    const bonus = stat.bonus ?? 0;
    if (stat.capped) return { label, value: translate('skill.tooltip.cappedValue', { value }) };
    if (stat.radiusMeters !== undefined) {
      return { label, value: value + ' · ' + integer.format(stat.radiusMeters) + ' m' };
    }
    if (Math.abs(bonus) < 0.005) return { label, value };
    const signed = stat.format === 'seconds' ? signedPercent.format(bonus)
      : (bonus > 0 ? '+' : '') + integer.format(bonus);
    return { label, value: translate('skill.tooltip.totalWithBonus', { total: value, bonus: signed }) };
  });
}

/** 讀取靜態技能說明使用的基礎數值。 */
export function baseSkillTooltipRows(
  id: string, locale: Locale, translate: Translator, rank = 1,
): SkillTooltipRow[] {
  const spec = ACTIVE_SKILL_SPECS[id];
  return spec ? formatSkillTooltipStats(skillTooltipStatsRows(spec, { rank }), locale, translate) : [];
}
