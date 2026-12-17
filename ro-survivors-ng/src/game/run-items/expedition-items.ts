import { RUN_ITEM_SPECS } from './run-item-specs.catalog';
import type { RunItemSpec } from './run-item-specs.schema';
import type { BattleRunItemSlotEntry, BattleRunItemSlotId } from '../characters/player-state';

/** 祕藥只調整指定收益。選卡、結算與事件分別讀取，避免混入一般裝備尋寶率。 */
export const ELIXIR_BASE = { luck: 0.1, greed: 0.1, exalted: 0.05, exploration: 0.05 } as const;

export const ELIXIR_DESCRIPTIONS = Object.entries(ELIXIR_BASE).map(([key, amount], index) => ({
  id: 'elixir_' + key, slot: 'elixir' as const, name: 'battle.elixir.' + key,
  icon: [501, 546, 12259, 504][index],
  effects: [{ kind: key as keyof typeof ELIXIR_BASE, scale: 100, min: amount * 100, max: amount * 400, unit: 'percent' as const }],
}));

export const ELIXIRS: RunItemSpec[] = Object.entries(ELIXIR_BASE).map(([key, amount], index) => ({
  id: 'elixir_' + key, slot: 'elixir', name: 'battle.elixir.' + key,
  icon: [501, 546, 12259, 504][index], range: [amount, amount * 4], unit: false, effects: [],
}));

// 舊局的其他道具仍可讀取，但不再抽到獨立的金幣、拾取或尋寶加成。
const retired = new Set(['p_greed', 'p_discovery', 'p_pickup', 'b_plenty']);
export const EXPEDITION_ITEMS = [
  ...Object.values(RUN_ITEM_SPECS).filter(item => item.slot !== 'elixir' && !retired.has(item.id)),
  ...ELIXIRS,
];
export const EXPEDITION_ITEM_BY_ID = new Map(EXPEDITION_ITEMS.map(item => [item.id, item]));
export const BAG_SLOTS = ['bag1', 'bag2', 'bag3', 'bag4', 'bag5', 'bag6'] as const;

/** 讀取已選取的原始增量，不在重抽或續玩時修改快照。 */
export function elixirBonus(slots: ReadonlyMap<BattleRunItemSlotId, BattleRunItemSlotEntry>, key: keyof typeof ELIXIR_BASE): number {
  for (const entry of slots.values()) {
    if (entry.item === 'elixir_' + key) return entry.vals.reduce((sum, value) => sum + value, 0);
  }
  return 0;
}

/** 同物永遠回原位。新物才受六格、兩種藥水與一種祕藥限制。 */
export function bagDestination(
  slots: ReadonlyMap<BattleRunItemSlotId, Pick<BattleRunItemSlotEntry, 'item'>>, id: string,
): BattleRunItemSlotId | undefined {
  const spec = EXPEDITION_ITEM_BY_ID.get(id);
  if (!spec) return undefined;
  let same = 0;
  for (const [key, entry] of slots) {
    if (entry.item === id) return key;
    if ((EXPEDITION_ITEM_BY_ID.get(entry.item) ?? RUN_ITEM_SPECS[entry.item])?.slot === spec.slot) same++;
  }
  if (slots.size >= 6 || (spec.slot === 'potion' && same >= 2) || (spec.slot === 'elixir' && same)) return undefined;
  return BAG_SLOTS.find(key => !slots.has(key));
}

// 出征只在抽取新卡時套用此基值，舊局的抽取範圍與已儲存的增量保持原值。
const expeditionPotionBases = new Map([
  ['p_dmg', 0.1],
  ['p_hp', 0.05],
]);

/** 單次道具增量依品質決定。傳說只消耗一次二選一亂數。 */
export function itemIncrement(spec: RunItemSpec, rarity: number, rng: () => number): number {
  const base = expeditionPotionBases.get(spec.id) ?? spec.range[0];
  const multiplier = rarity === 4 ? (rng() < 0.5 ? 3.5 : 4) : 1 + rarity * 0.5;
  return Number((base * multiplier).toFixed(8));
}
