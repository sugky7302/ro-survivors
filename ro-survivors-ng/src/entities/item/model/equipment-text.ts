import { formatItemDisplayName, getEquipmentById } from './equipment.rules';
import { buildGearAffixLines, type GearAffixLine } from './gear-affix-lines';
import { RUNES } from './runes';
import { isRuneId, matchRuneWord } from './runes.rules';
import type { GearAffix } from './types';
import type { Locale, TranslationArgs } from '@shared/lib/i18n';

/** 多層語系 key 的查找介面。 */
type TranslateKey = (key: string, args?: TranslationArgs) => string;

/** 保留既有裝備顯示格式所使用的資料欄位。 */
interface GearTextInput {
  readonly itemId: number;
  readonly tier?: number;
  readonly refine?: number;
  readonly affixes?: readonly unknown[];
  readonly cards?: readonly (number | null)[];
  readonly forge?: unknown;
  readonly runes?: readonly (string | null)[];
}

/** 主屬性前綴與後綴共用的語系 key。 */
const SUFFIX_KEYS: Readonly<Record<string, string>> = {
  "of Strength": 'equipment.affixSuffix.str',
  "of Agility": 'equipment.affixSuffix.agi',
  "of Vitality": 'equipment.affixSuffix.vit',
  "of Intelligence": 'equipment.affixSuffix.int',
  "of Dexterity": 'equipment.affixSuffix.dex',
  "of Luck": 'equipment.affixSuffix.luk',
};

/** 隨機及內建詞綴的名稱 key。 */
const AFFIX_KEYS: Readonly<Record<string, string>> = {
  "STR": 'attribute.stat.str',
  "AGI": 'attribute.stat.agi',
  "VIT": 'attribute.stat.vit',
  "INT": 'attribute.stat.int',
  "DEX": 'attribute.stat.dex',
  "LUK": 'attribute.stat.luk',
  "Crítico": 'equipment.affix.crit',
  "Perforación": 'equipment.affix.pierce',
  "Celeridad": 'equipment.affix.cd',
  "Área": 'equipment.affix.area',
  "HP máximo": 'equipment.affix.hp',
  "Armadura": 'equipment.affix.armor',
  "Velocidad": 'equipment.affix.spd',
  "Evasión": 'equipment.affix.flee',
  "Descubrimiento": 'equipment.affix.discovery',
  "Ataque básico": 'equipment.affix.basic',
  "Daño": 'equipment.affix.dmg',
  "Vel. de casteo": 'equipment.affix.cast',
  "Regeneración": 'equipment.affix.regen',
  "Alcance de recogida": 'equipment.affix.pickup',
  "Experiencia": 'equipment.affix.exp',
  "Zeny": 'equipment.affix.zeny',
  "Esquiva": 'equipment.affix.dodge',
  "Daño a jefes y no-muertos": 'equipment.affix.bossUndeadMult',
  "Daño crítico": 'equipment.affix.critMult',
  "Reducción de daño": 'equipment.affix.damageReduction',
  "Daño en el tiempo": 'equipment.affix.dotDmg',
  "Doble": 'equipment.affix.doubleChance',
  "Proyectiles": 'equipment.affix.extraProjectiles',
  "Daño a baja vida": 'equipment.affix.lowHpDamage',
  "Curación de pociones": 'equipment.affix.potionMult',
  "Vel. de proyectil": 'equipment.affix.projSpeedMult',
  "Alcance": 'equipment.affix.reachMult',
  "Aturdimiento": 'equipment.affix.stunChance',
};

/** 查找背包、裝備與方案面板的裝備名稱。 */
export function equipmentNameKey(itemId: number): string {
  return `equipment.${itemId}.name`;
}

/** 依既有語系組字規則顯示名稱、精煉值及詞綴。 */
export function formatKeyedGearName(gear: GearTextInput, translate: TranslateKey, locale: Locale): string {
  const definition = getEquipmentById(gear.itemId);
  const baseName = definition
    ? translate(definition.englishName && definition.englishName !== definition.name
      ? `equipment.${gear.itemId}.displayName` : equipmentNameKey(gear.itemId))
    : undefined;
  return formatItemDisplayName(
    { ...gear, affixes: gear.affixes as readonly GearAffix[] | undefined },
    (suffix) => SUFFIX_KEYS[suffix] ? translate(SUFFIX_KEYS[suffix]) : suffix,
    locale,
    baseName,
  );
}

/** 將共用數值格式器產出的靜態詞條與屬性標籤對應到多層 key。 */
export function buildKeyedGearAffixLines(
  gear: GearTextInput,
  translate: TranslateKey,
  skillNameKey: (id: string) => string,
): GearAffixLine[] {
  const bonuses = getEquipmentById(gear.itemId)?.bonuses;
  const lines = buildGearAffixLines(gear, (source, args) => {
    const index = bonuses?.findIndex(({ text }) => text === source) ?? -1;
    const key = index >= 0 ? `equipment.${gear.itemId}.effect.${index + 1}` : AFFIX_KEYS[source];
    return key ? translate(key, args) : /^(skill|equipment)\./.test(source) ? translate(source, args) : source;
  }, skillNameKey);
  if (!gear.runes?.length) return lines;
  for (const id of gear.runes) {
    if (!isRuneId(id)) continue;
    lines.push({ text: translate('equipment.rune.detail', {
      name: translate(RUNES[id].nameKey), effect: translate(RUNES[id].effectKey),
    }), starred: false });
  }
  const word = matchRuneWord({ ...gear, cards: gear.cards ?? [] });
  if (word) lines.push({ text: translate('equipment.rune.detail', {
    name: translate(word.nameKey), effect: translate(word.effectKey),
  }), starred: true });
  return lines;
}
