import {
  ELIXIR_DESCRIPTIONS, chestItemsByGroup, sumRunItemPoints, EXPANDED_RUN_ITEM_LIST, type ChestItemEffect,
  type NumericChestItemEffect,
} from '@game/items';
import { formatRunItemEffectText, formatRunItemEffectValue } from './run-item-effect';
import { formatStatValue, type Locale, type Translator } from '@web/adapters/locale';
import type { StatDeltaRow } from '@web/ui/controls';
import { resolveRunItemIconUrl } from '@web/adapters/assets';

// 原作 main 的 uf 與 soul_linker 的 cm。普通卡採用中性色膠囊與白底。

const categories = {
  potion: 'battle.ui.potion',
  elixir: 'battle.ui.elixir',
  blessing: 'battle.ui.blessing',
  dish: 'battle.ui.dish',
} as const;

/** 四類寶箱道具的槽位。 */
type Category = keyof typeof categories;

/** 組合說明所需的效果樣板及比例。 */
interface ChestCopyEntry {
  readonly id: string;
  readonly slot: Category;
  readonly effects: readonly ChestItemEffect[];
  readonly expanded?: boolean;
}

const items = new Map<string, ChestCopyEntry>([
  ...(Object.keys(categories) as Category[]).flatMap((category) =>
    chestItemsByGroup(category).map((item) => [item.id, item] as const),
  ),
  ...ELIXIR_DESCRIPTIONS.map(item => [item.id, item] as const),
  ...EXPANDED_RUN_ITEM_LIST.map((item) => [item.id, { ...item, effects: item.displayEffects }] as const),
]);

/** 原作 Li 優先使用 potion、elixir 和 blessing 的專用 runitems 素材（擴充 E4 道具一律走 items/<id>.png）。 */
export function chestItemIcon(itemId: string | null | undefined, fallback = ''): string {
  const item = itemId ? items.get(itemId) : undefined;
  if (!itemId?.startsWith('elixir_') && !item?.expanded && (item?.slot === 'potion' || item?.slot === 'elixir' || item?.slot === 'blessing')) {
    return resolveRunItemIconUrl(item.id);
  }
  return fallback;
}

/** 依已持有道具與本次抽選值提供效果列。選卡可提供相同單位的局內卡片加總。 */
export function chestCardCopy(
  itemId: string | undefined,
  amount: string | number | undefined,
  previous: readonly number[],
  translate: Translator,
  locale: Locale = 'zh-TW',
  runTotalForEffect?: (kind: NumericChestItemEffect['kind']) => number | undefined,
): {
  readonly slot: Category;
  readonly typeKey: string;
  readonly lines: readonly string[];
  readonly effectRows: readonly StatDeltaRow[];
} | undefined {
  const item = itemId ? items.get(itemId) : undefined;
  if (!item) return undefined;
  const value = typeof amount === 'number' && Number.isFinite(amount) ? amount : undefined;
  const rolls = value === undefined ? previous : [...previous, value];
  const effectRows: StatDeltaRow[] = [];
  const lines: string[] = [];
  if (rolls.length) {
    for (const effect of item.effects) {
      if (effect.kind === 'halfSlowAndCurse') {
        lines.push(formatRunItemEffectText(effect, translate));
        continue;
      }
      const sign = effect.min < 0 ? -1 : 1;
      const next = sumRunItemPoints(rolls, effect.scale, effect.kind) * sign;
      const total = value === undefined ? undefined : runTotalForEffect?.(effect.kind);
      const runTotal = total === undefined || effect.kind === 'lifesteal' ? total : Math.sign(total) * Math.round(Math.abs(total));
      const current = value !== undefined && previous.length ? sumRunItemPoints(previous, effect.scale, effect.kind) * sign : undefined;
      const added = value === undefined ? next : sumRunItemPoints([value], effect.scale, effect.kind) * sign;
      effectRows.push({
        label: translate(`global.runItemEffect.${effect.kind}.label`),
        amount: formatRunItemEffectValue(effect, added, locale),
        ...(runTotal !== undefined ? {
          current: effect.unit === 'percent' ? formatRunItemEffectValue(effect, runTotal, locale)
            : formatStatValue(runTotal, locale, effect.unit),
          after: effect.unit === 'percent' ? formatRunItemEffectValue(effect, runTotal + added, locale)
            : formatStatValue(runTotal + added, locale, effect.unit),
        } : current === undefined ? {} : {
          current: formatStatValue(current, locale, effect.unit, { maximumFractionDigits: 2 }),
          after: formatStatValue(next, locale, effect.unit, { maximumFractionDigits: 2 }),
        }),
      });
    }
  }
  return { slot: item.slot, typeKey: categories[item.slot], lines, effectRows };
}
