import { formatLocale, type Locale, type TranslationArgs, type Translator } from '@shared/lib/i18n';
import { ACTIVE_SKILL_SPECS } from './data/skill-specs.data';
import { SKILL_WIKI_DESC_KEYS } from './data/skill-wiki-meta.data';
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

/** 原作 soul_linker-JI7_ZzFw.js 的 Eo() 普攻說明。 */
const BASIC_DESCRIPTIONS: Readonly<Record<string, string>> = {
  "atk_bow": "Dispara una flecha al enemigo más cercano.",
  "atk_gun": "Dispara una bala al enemigo más cercano.",
  "atk_shuriken": "Lanza un shuriken que atraviesa a un enemigo.",
  "atk_rod": "Proyectil mágico hacia el enemigo más cercano.",
  "atk_infused": "Proyectil mágico del elemento infusionado (+75% de daño; fuego +1 objetivo, hielo +20% de perforación, rayo +2 proyectiles); con varias infusiones, las combina en un solo disparo con todo y más daño (+150% con dos, +225% con tres).",
  "atk_sword": "Tajo al enemigo más cercano.",
  "atk_twohand": "Tajo lento y muy potente.",
  "atk_axe": "Hachazo pesado que empuja al enemigo.",
  "atk_axe2": "Hachazo lento y brutal que empuja al enemigo.",
  "atk_spear": "Estocada larga al enemigo más cercano.",
  "atk_lance": "Estocada larga y muy potente.",
  "atk_dagger": "Puñaladas muy rápidas al enemigo más cercano.",
  "atk_blunt": "Golpe contundente que empuja.",
  "atk_fist": "Golpes y patadas rápidos a corta distancia.",
  "atk_katar": "Dos cuchillas a la vez: golpes rápidos al enemigo más cercano.",
  "atk_knuckle": "Puñetazos muy rápidos al enemigo más cercano.",
  "atk_book": "Golpe con el libro que empuja al enemigo.",
  "atk_instrument": "Una nota que vuela hasta el enemigo más cercano.",
  "atk_whip": "Latigazo largo al enemigo más cercano."
};

/** 取得原作首級技能說明的語系鍵。 */
export function skillTooltipDescription(skillId: string): string {
  return BASIC_DESCRIPTIONS[skillId] ?? SKILL_WIKI_DESC_KEYS[skillId] ?? getSkill(skillId)?.desc ?? '';
}

/** 技能提示在 HUD 更新時會重用各語系的數字格式。 */
const statFormatters = new Map<Locale, {
  readonly integer: Intl.NumberFormat;
  readonly seconds: Intl.NumberFormat;
  readonly percent: Intl.NumberFormat;
  readonly signedPercent: Intl.NumberFormat;
}>();

/** 依介面語系格式化技能數值與加成。 */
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
