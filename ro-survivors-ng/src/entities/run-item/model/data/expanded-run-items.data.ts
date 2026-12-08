/**
 * E4 擴充料理與消耗品靜態定義表（5 種，併入原作寶箱道具池並沿用既有槽位、品質分級與整局生效規則）。
 *
 * - 全數使用 `game-assets/items/` 既有圖示（554、12216、525、12204、607），不新增圖片。
 * - `expanded: true`：非擴充模式完全不進入寶箱池、不影響原作數值與 RNG。
 * - 依 scripts/check-data-localization.mjs 規範，本資料檔內字串字面值不得包含 CJK 字元。
 */

export const ExpandedRunItemSlot = {
  Potion: 'potion',
  Elixir: 'elixir',
  Blessing: 'blessing',
  Dish: 'dish',
} as const;
/** 由 ExpandedRunItemSlot 常數取得可用值。 */
export type ExpandedRunItemSlot = (typeof ExpandedRunItemSlot)[keyof typeof ExpandedRunItemSlot];

export interface ExpandedRunItemEffect {
  readonly key: string;
  readonly ratio: number;
}

export interface ExpandedRunItemSpec {
  readonly id: string;
  readonly slot: ExpandedRunItemSlot;
  /** 西班牙文語系鍵（顯示名稱）。 */
  readonly name: string;
  readonly icon: number;
  readonly range: readonly [number, number];
  readonly unit: boolean;
  readonly expanded: true;
  readonly source: string;
  /** 寶箱三選一顯示用範本（依品質上下限，對齊 `chest-item-descriptions.ts`）。 */
  readonly min: readonly string[];
  readonly max: readonly string[];
  /** 各範本行的數值乘數；`null` 代表固定敘述，不代入數值。 */
  readonly scales?: readonly (number | null)[];
  readonly effects: readonly ExpandedRunItemEffect[];
}

export const EXPANDED_RUN_ITEM_LIST: readonly ExpandedRunItemSpec[] = [
  // 1. 艾草麻糬（dish 槽、圖示 554）：全擴充異常狀態抗性 +10% ~ +20%（疊加上限 80%）
  {
    id: 'd_mugwort_mochi',
    slot: 'dish',
    name: 'Mochi de artemisa',
    icon: 554,
    range: [0.1, 0.2],
    unit: false,
    expanded: true,
    source: 'RO Mochi (item 554) adapted for E4 dish slot',
    min: ['+10% de resistencia a estados alterados'],
    max: ['+20% de resistencia a estados alterados'],
    scales: [100],
    effects: [{ key: 'ext.statusResist', ratio: 1 }],
  },

  // 2. 敏捷祝福卷軸（blessing 槽、圖示 12216）：移速 +5% ~ +15%、FLEE +2% ~ +6%，緩速與詛咒減速減半
  {
    id: 'b_agi_scroll',
    slot: 'blessing',
    name: 'Pergamino de agilidad',
    icon: 12216,
    range: [0.05, 0.15],
    unit: false,
    expanded: true,
    source: 'RO Increase Agility Lv10 Scroll (item 12216) adapted for E4 blessing slot',
    min: [
      '+5% de velocidad de movimiento',
      '+2% de Flee',
      'Reduce a la mitad la ralentización y la maldición',
    ],
    max: [
      '+15% de velocidad de movimiento',
      '+6% de Flee',
      'Reduce a la mitad la ralentización y la maldición',
    ],
    scales: [100, 40, null],
    effects: [
      { key: 'speedMult', ratio: 1 },
      { key: 'flee', ratio: 0.4 },
      { key: 'ext.slowResistHalf', ratio: 1 },
    ],
  },

  // 3. 萬能藥膳（elixir 槽、圖示 525）：中毒、出血、石化持續傷害減免 30% ~ 50%（滿品質即減半，疊加上限 75%）
  {
    id: 'e_panacea_broth',
    slot: 'elixir',
    name: 'Caldo de panacea',
    icon: 525,
    range: [0.3, 0.5],
    unit: false,
    expanded: true,
    source: 'RO Panacea (item 525) adapted for E4 elixir slot',
    min: ['-30% de daño continuo de veneno, sangrado y petrificación'],
    max: ['-50% de daño continuo de veneno, sangrado y petrificación'],
    scales: [100],
    effects: [{ key: 'ext.statusDotReduction', ratio: 1 }],
  },

  // 4. 龍息元素燉鍋（dish 槽、圖示 12204）：水、火、風、地四屬性傷害減免 10% ~ 20%（疊加上限 60%）
  {
    id: 'd_dragon_stew',
    slot: 'dish',
    name: 'Estofado de aliento de dragón',
    icon: 12204,
    range: [0.1, 0.2],
    unit: false,
    expanded: true,
    source: 'RO Dragon Breath Cocktail (item 12204) adapted for E4 elemental dish slot',
    min: ['-10% de daño de Agua, Fuego, Viento y Tierra'],
    max: ['-20% de daño de Agua, Fuego, Viento y Tierra'],
    scales: [100],
    effects: [{ key: 'ext.elem4Reduction', ratio: 1 }],
  },

  // 5. 天地樹果釀（potion 槽、圖示 607）：每局一次，HP <= 20% 時回復 25% ~ 45% MaxHP（中位品質 35%）並清除所有擴充異常狀態
  {
    id: 'p_yggdrasil_brew',
    slot: 'potion',
    name: 'Brebaje de Yggdrasil',
    icon: 607,
    range: [0.25, 0.45],
    unit: false,
    expanded: true,
    source: 'RO Yggdrasil Berry (item 607) adapted for E4 potion slot',
    min: ['Recupera un 25% HP máximo y limpia estados al bajar del 20% HP (1 vez por partida)'],
    max: ['Recupera un 45% HP máximo y limpia estados al bajar del 20% HP (1 vez por partida)'],
    scales: [100],
    effects: [{ key: 'ext.yggdrasilBrewHeal', ratio: 1 }],
  },
];

export const EXPANDED_RUN_ITEM_SPECS: Readonly<Record<string, ExpandedRunItemSpec>> =
  Object.fromEntries(EXPANDED_RUN_ITEM_LIST.map((item) => [item.id, item]));
