import { expeditionTiming, weaponTiming } from '@game';
import { formatLocale, type Locale, type TranslationArgs, type Translator } from '@web/adapters/locale';
import {
  ACTIVE_SKILL_SPECS, skillTooltipStatsRows, type SkillTag, type SkillType, type SkillTooltipStat,
} from '@game/skills';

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
  /** 本局已選、作用在此技能上的天賦（翻譯 key）。 */
  readonly talents?: readonly { readonly name: string; readonly description: string }[];
}

/** 技能提示在 HUD 更新時會重用各語系的數字格式。 */
const statFormatters = new Map<Locale, {
  readonly integer: Intl.NumberFormat;
  readonly seconds: Intl.NumberFormat;
  readonly percent: Intl.NumberFormat;
  readonly signedPercent: Intl.NumberFormat;
}>();

/** 依介面語系格式化技能提示。所有計數列只顯示實際值。 */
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
    if (!stat.format) return { label, value };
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
  id: string, locale: Locale, translate: Translator,
): SkillTooltipRow[] {
  const spec = ACTIVE_SKILL_SPECS[id];
  return spec ? formatSkillTooltipStats(skillTooltipStatsRows(spec), locale, translate) : [];
}

/** 共用出征規則的時間預覽。武器攻速及溢出只出現在普攻明細。 */
export function timingRows(
  id: string, basic: boolean, stats: { agi: number; dex: number; int: number; castHaste: number; flatAspd?: number; attackRate?: number },
): SkillTooltipRow[] {
  if (!ACTIVE_SKILL_SPECS[id]) return [];
  /** 顯示到毫秒，避免將極短的有效詠唱誤報為零。 */
  const seconds = (ms: number) => Number((ms / 1000).toFixed(3)) + ' s';
  if (basic) {
    const attack = weaponTiming({ agi: stats.agi, flat: stats.flatAspd, percent: stats.attackRate });
    return [
      { label: 'skill.timing.attack', value: seconds(attack.intervalMs) + ' · ' + (1000 / attack.intervalMs).toFixed(2) + '/s' },
      { label: 'skill.timing.speed', value: attack.aspd.toFixed(2) + ' / 193' },
      { label: 'skill.timing.bonus', value: '+' + Number((attack.bonus * 100).toFixed(2)) + '%' },
    ];
  }
  const phases = expeditionTiming(id, { dex: stats.dex, int: stats.int, castReduction: stats.castHaste });
  return [
    { label: 'skill.timing.interval', value: seconds(phases.intervalMs) + ' · ' + (1000 / phases.intervalMs).toFixed(2) + '/s' },
    { label: 'skill.timing.cast', value: seconds(phases.castMs) },
    { label: 'skill.timing.action', value: seconds(phases.actionMs) },
    { label: 'skill.timing.cooldown', value: seconds(phases.cooldownMs) },
  ];
}
