import { formatItemDisplayName, isRuneId, matchRuneWord, RUNES, type GearAffix } from '@game/equipment';
import type { GearInstance } from '@game/inventory';
import { RUNE_TALENTS } from '@game/skills';
import type { Locale, TranslationArgs } from '@web/adapters/locale';
import { buildGearAffixLines, type GearAffixLine } from './gear-affix-lines';
export { equipmentNameKey } from '@game/equipment';

/** 多層語系 key 的查找介面。 */
type TranslateKey = (key: string, args?: TranslationArgs) => string;

/** 保留既有裝備顯示格式所使用的資料欄位。 */
interface GearTextInput {
  readonly itemId: number;
  readonly tier?: number;
  readonly affixPoolRules?: 1 | 2;
  readonly refine?: number;
  readonly affixes?: readonly unknown[];
  readonly cards?: readonly (number | null)[];
  readonly forge?: unknown;
  readonly baseProgress?: GearInstance['baseProgress'];
  readonly runes?: readonly (string | null)[];
}

/** 依既有語系組字規則顯示名稱、精煉值及詞綴。 */
export function formatKeyedGearName(gear: GearTextInput, translate: TranslateKey, locale: Locale): string {
  return formatItemDisplayName(
    { ...gear, affixes: gear.affixes as readonly GearAffix[] | undefined },
    translate,
    locale,
  );
}

// 同一裝備有多個掉落 ID。合併檢索結果時使用系列的第一個 ID。
const equipmentGroupIds: Readonly<Partial<Record<number, number>>> = {
  1105: 1104,
  1108: 1107,
  1118: 1117,
  1127: 1126,
  1202: 1201,
  1208: 1207,
  1209: 1207,
  1214: 1213,
  1217: 1216,
  1218: 1216,
  1220: 1219,
  1221: 1219,
  1277: 1258,
  1302: 1301,
  1309: 1304,
  1352: 1351,
  1408: 1407,
  1409: 1407,
  1461: 1460,
  1479: 1477,
  1502: 1501,
  1505: 1504,
  1506: 1504,
  1518: 1517,
  1602: 1601,
  1612: 1610,
  1663: 1648,
  1702: 1701,
  1708: 1707,
  1711: 1710,
  1806: 1805,
  2102: 2101,
  2104: 2103,
  2108: 2107,
  2221: 2220,
  2227: 2226,
  2302: 2301,
  2304: 2303,
  2306: 2305,
  2308: 2307,
  2322: 2321,
  2324: 2323,
  2329: 2328,
  2336: 2335,
  2359: 2337,
  2404: 2403,
  2406: 2405,
  2504: 2503,
  2506: 2505,
  2623: 2603,
  2625: 2605,
  2626: 2608,
  2715: 2609,
  5167: 2264,
  13030: 13001,
  13152: 13151,
  13435: 1133,
  20813: 2509,
};

/** 回傳百科合併同系列裝備所用的顯示識別碼。 */
export function equipmentGroupId(id: number): number {
  return equipmentGroupIds[id] ?? id;
}

/** 依素材識別碼顯示目錄名稱，未登錄的素材顯示其原名。 */
export function translateItemAssetName(id: number, name: string, translate: TranslateKey): string {
  const key = `equipment.${id}.assetName`;
  const localized = translate(key);
  return localized === key ? name : localized;
}

/** 列出裝備詞綴。 */
export function buildKeyedGearAffixLines(
  gear: GearTextInput,
  translate: TranslateKey,
  skillNameKey: (id: string) => string,
): GearAffixLine[] {
  const lines = buildGearAffixLines(gear, translate, skillNameKey);
  if (!gear.runes?.length) return lines;
  for (const id of gear.runes) {
    if (gear.baseProgress) {
      const node = RUNE_TALENTS.find(entry => entry.rune === id);
      if (node) lines.push({ text: translate('talent.pool.card') + ' · ' + translate(node.name), source: 'rune' });
      continue;
    }
    if (!isRuneId(id)) continue;
    lines.push({ text: translate('equipment.rune.detail', {
      name: translate(RUNES[id].nameKey), effect: translate(RUNES[id].effectKey),
    }), source: 'rune' });
  }
  if (gear.baseProgress) return lines;
  const word = matchRuneWord({ ...gear, cards: gear.cards ?? [] });
  if (word) lines.push({ text: translate('equipment.rune.detail', {
    name: translate(word.nameKey), effect: translate(word.effectKey),
  }), source: 'rune-word' });
  return lines;
}
