import { chestItemsByGroup } from './chest-item-descriptions';
import { sumRunItemPoints } from './run-item-bonuses';
import { EXPANDED_RUN_ITEM_LIST, EXPANDED_RUN_ITEM_SPECS } from './data/expanded-run-items.data';
import { resolveRunItemIconUrl } from '@shared/lib/assets';

// 原作 main 的 uf 與 soul_linker 的 cm。普通卡採用中性色膠囊與白底。

const categories = {
  potion: 'Poción',
  elixir: 'Elixir',
  blessing: 'Bendición',
  dish: 'Plato',
  deity: 'Artefacto',
} as const;

/** 原作五類寶箱道具的槽位。 */
type Category = keyof typeof categories;

/** 組合說明所需的效果樣板及比例。 */
interface ChestCopyEntry {
  readonly id: string;
  readonly slot: Category;
  readonly min: readonly string[];
  readonly scales?: readonly (number | null)[];
  readonly expanded?: boolean;
}

const items = new Map<string, ChestCopyEntry>([
  ...(Object.keys(categories) as Category[]).flatMap((category) =>
    chestItemsByGroup(category).map((item) => [item.id, item] as const),
  ),
  ...EXPANDED_RUN_ITEM_LIST.map((item) => [item.id, item] as const),
]);

/** 原作 Li 優先使用 potion、elixir 和 blessing 的專用 runitems 素材（擴充 E4 道具一律走 items/<id>.png）。 */
export function chestItemIcon(itemId: string | null | undefined, fallback = ''): string {
  const item = itemId ? items.get(itemId) : undefined;
  if (!item?.expanded && (item?.slot === 'potion' || item?.slot === 'elixir' || item?.slot === 'blessing')) {
    return resolveRunItemIconUrl(item.id);
  }
  return fallback;
}

// 依現行 RUN_ITEM_SPECS 的欄位順序，將神器的抽選值轉成效果文字使用的單位。
const artifactScales: Readonly<Partial<Record<string, readonly number[]>>> = {
  g_avarice: [1, 0.4],
  g_war: [1, 0.1],
  g_executioner: [0.1, 1],
  g_might: [0.1, 0.2],
  g_thought: [0.1, 0.2],
  g_memory: [0.1, 0.1, 0.25],
  g_bulwark: [0.06, 0.5],
  g_wind: [0.5, 0.3],
  g_life: [0.2, 0.5],
  g_wisdom: [0.5, 0.4],
  g_binding: [1, 1],
  g_trickery: [0.3, 1.5],
  g_torment: [1, 1],
};

const unitItems = new Set(['p_regen', 'p_armor', 'p_pickup', 'e_hp']);
const number = /\d+(?:[.,]\d+)?/;
const effectNumber = /[+−-]?\d+(?:[.,]\d+)?(?:\s?%)?/;

/** 依舊有強化值與本次抽選值組合原作的道具效果。 */
export function chestCardCopy(
  itemId: string | undefined,
  amount: string | number | undefined,
  previous: readonly number[],
  translate: (key: string) => string,
): { readonly slot: Category; readonly typeKey: string; readonly lines: readonly string[] } | undefined {
  const item = itemId ? items.get(itemId) : undefined;
  if (!item) return undefined;
  const value = typeof amount === 'number' && Number.isFinite(amount) ? amount : undefined;
  const isExpanded = Boolean(EXPANDED_RUN_ITEM_SPECS[item.id]);
  const unitScale = !isExpanded && (item.slot === 'dish' || unitItems.has(item.id)) ? 1 : 100;
  const scales = item.scales ?? artifactScales[item.id];
  const rolls = value === undefined ? previous : [...previous, value];
  return {
    slot: item.slot,
    typeKey: categories[item.slot],
    lines: item.min.map((template, index) => {
      if (rolls.length === 0) return '';
      const explicitScale = scales?.[index];
      if (explicitScale === null) {
        return translate(template);
      }
      const scale = explicitScale ?? unitScale;
      const format = (values: readonly number[]) => translate(template.replace(number,
        String(sumRunItemPoints(values, scale))));
      const next = format(rolls);
      if (value === undefined || !previous.length) return next;
      const before = format(previous).match(effectNumber)?.[0];
      return before ? next.replace(effectNumber, (after) => before === after ? after : before + ' → ' + after) : next;
    }).filter(Boolean),
  };
}
