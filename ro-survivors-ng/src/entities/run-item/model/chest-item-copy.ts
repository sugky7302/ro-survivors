import { chestItemsByGroup } from './chest-item-descriptions';
import { sumRunItemPoints } from './run-item-bonuses';
import { EXPANDED_RUN_ITEM_LIST } from './expanded-run-item-data';
import { formatRunItemEffectText, formatRunItemEffectValue, type ChestItemEffect, type NumericChestItemEffect } from './run-item-effect';
import { formatSignedStatValue, formatStatValue, roundStatComparison, type Locale, type Translator } from '@shared/lib/i18n';
import type { StatDeltaRow } from '@shared/ui';
import { resolveRunItemIconUrl } from '@shared/lib/assets';

// 原作 main 的 uf 與 soul_linker 的 cm。普通卡採用中性色膠囊與白底。

const categories = {
  potion: 'battle.ui.potion',
  elixir: 'battle.ui.elixir',
  blessing: 'battle.ui.blessing',
  dish: 'battle.ui.dish',
  deity: 'battle.ui.artifact',
} as const;

/** 原作五類寶箱道具的槽位。 */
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
  ...EXPANDED_RUN_ITEM_LIST.map((item) => [item.id, { ...item, effects: item.displayEffects }] as const),
]);

/** 用戰鬥中的有效倍率差表示的道具效果。 */
const MULTIPLIER_EFFECTS = new Set<NumericChestItemEffect['kind']>([
  'area', 'zeny', 'moveSpeed', 'meleeReach', 'damage', 'critDamage', 'dotDamage', 'damageTaken',
  'exp', 'pierceDamage', 'fleeDamage', 'statusDamageTaken', 'elementDamageTaken',
]);

/** 原作 Li 優先使用 potion、elixir 和 blessing 的專用 runitems 素材（擴充 E4 道具一律走 items/<id>.png）。 */
export function chestItemIcon(itemId: string | null | undefined, fallback = ''): string {
  const item = itemId ? items.get(itemId) : undefined;
  if (!item?.expanded && (item?.slot === 'potion' || item?.slot === 'elixir' || item?.slot === 'blessing')) {
    return resolveRunItemIconUrl(item.id);
  }
  return fallback;
}

/** 依已持有道具與本次抽選值提供效果列。選卡可傳入有效倍率與數值的前後比較。 */
export function chestCardCopy(
  itemId: string | undefined,
  amount: string | number | undefined,
  previous: readonly number[],
  translate: Translator,
  locale: Locale = 'zh-TW',
  totals?: (kind: NumericChestItemEffect['kind']) =>
    { readonly before: number; readonly after: number; readonly unit?: NumericChestItemEffect['unit'] } | undefined,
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
      const next = sumRunItemPoints(rolls, effect.scale) * sign;
      const projected = value === undefined ? undefined : totals?.(effect.kind);
      const projectedDelta = projected && (
        MULTIPLIER_EFFECTS.has(effect.kind) || (effect.kind === 'maxHp' && effect.unit === 'percent')
      ) ? roundStatComparison(projected.before, projected.after) : undefined;
      const current = value !== undefined && previous.length ? sumRunItemPoints(previous, effect.scale) * sign : undefined;
      const added = value === undefined ? next : sumRunItemPoints([value], effect.scale) * sign;
      effectRows.push({
        label: translate(projected && effect.kind === 'pierceDamage'
          ? 'global.runItemEffect.pierceDamage.pickerLabel' : `global.runItemEffect.${effect.kind}.label`),
        amount: projectedDelta
          ? formatSignedStatValue(projectedDelta.amount, locale, projected?.unit)
          : formatRunItemEffectValue(effect, added, locale),
        ...(projected ? {
          current: formatStatValue(projectedDelta?.before ?? projected.before, locale, projected.unit),
          after: formatStatValue(projectedDelta?.after ?? projected.after, locale, projected.unit),
        } : current === undefined ? {} : {
          current: formatStatValue(current, locale, effect.unit),
          after: formatStatValue(next, locale, effect.unit),
        }),
      });
    }
  }
  return { slot: item.slot, typeKey: categories[item.slot], lines, effectRows };
}
