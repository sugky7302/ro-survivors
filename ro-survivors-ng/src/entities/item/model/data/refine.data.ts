/**
 * 裝備精煉與基礎數值計算常數資料。
 * 來源：ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js 及 soul_linker-JI7_ZzFw.js
 * 識別名稱：zs, I5, Ut, hb, mb, P_, q_, __, I_, R_, vU (xJ)
 */

import type { GearSlotKind, RefineOreDefinition, RefineOreId } from '../types';

/** 精煉上限等級（對應 bundle zs） */
export const MAX_REFINE_LEVEL = 10;

/** 精煉成功率表（索引 0 對應 +0 -> +1，索引 9 對應 +9 -> +10，單位 %，對應 bundle I5） */
export const REFINE_SUCCESS_RATES: readonly number[] = [
  100, 100, 100, 100, 90, 80, 60, 40, 30, 20,
];

/** 精煉安全值（對應 bundle j_() = 4） */
export const SAFE_REFINE_LEVEL = 4;

/** 每級精煉的加成遞增量（對應 bundle P_） */
export const REFINE_STAT_STEPS: readonly number[] = [
  0.04, 0.04, 0.04, 0.04, 0.06, 0.06, 0.06, 0.12, 0.12, 0.12,
];

/** 精煉礦石 ID 對照表（對應 bundle Ut） */
export const REFINE_ORE_IDS = {
  phracon: 1010,
  emveretarcon: 1011,
  oridecon: 984,
  elunium: 985,
  enrichedOridecon: 7620,
  enrichedElunium: 7619,
} as const satisfies Record<string, RefineOreId>;

/** 精煉礦石商店單價（Zeny，對應 bundle hb） */
export const REFINE_ORE_PRICES: Readonly<Partial<Record<RefineOreId, number>>> = {
  1010: 15,
  1011: 40,
  984: 350,
  985: 250,
};

/** 精煉礦石完整中繼資料（對應 bundle Ut / hb / mb） */
export const REFINE_ORES: readonly RefineOreDefinition[] = [
  {
    id: 1010,
    key: 'phracon',
    name: '強化武器金屬-級數一',
    price: 15,
    description: '精煉任何裝備從 +1 至 +4',
  },
  {
    id: 1011,
    key: 'emveretarcon',
    name: '強化武器金屬-級數二',
    price: 40,
    description: '精煉任何裝備從 +5 至 +7',
  },
  {
    id: 984,
    key: 'oridecon',
    name: '神之金屬',
    price: 350,
    description: '精煉武器從 +8 至 +10',
  },
  {
    id: 985,
    key: 'elunium',
    name: '鋁',
    price: 250,
    description: '精煉護甲、盾牌、披肩、鞋子與頭飾從 +8 至 +10',
  },
  {
    id: 7620,
    key: 'enrichedOridecon',
    name: '濃縮神之金屬',
    price: null,
    description: '鐵匠已不再使用此礦石',
  },
  {
    id: 7619,
    key: 'enrichedElunium',
    name: '濃縮鋁',
    price: null,
    description: '鐵匠已不再使用此礦石',
  },
];

/** 各武器類型在基礎攻擊區間 [25, 45] 的權重係數（對應 bundle q_） */
export const WEAPON_TYPE_POWER_WEIGHTS: Readonly<Record<string, number>> = {
  단검: 0,
  너클: 0.15,
  채찍: 0.15,
  악기: 0.2,
  책: 0.25,
  롯드: 0.3,
  클럽: 0.3,
  검: 0.35,
  창: 0.4,
  도끼: 0.45,
  활: 0.55,
  권총: 0.55,
  라이플: 0.7,
  카타르: 0.75,
  수리검: 0.75,
  샷건: 0.85,
  양손검: 0.9,
  양손창: 0.95,
  양손도끼: 1,
};

/** 魔法武器類型集合（主屬性為 MATK，ATK 為其 0.4 倍，對應 bundle __ / I_） */
export const MAGIC_WEAPON_TYPES: ReadonlySet<string> = new Set(['롯드', '책']);

/** 魔法武器物理 ATK 與 MATK 比例（對應 bundle I_） */
export const MAGIC_WEAPON_ATK_RATIO = 0.4;

/** 防具各欄位 Tier 1 基礎 DEF（對應 bundle R_） */
export const SLOT_BASE_DEF: Readonly<Partial<Record<GearSlotKind, number>>> = {
  armor: 4,
  shield: 3,
  head_top: 2,
  garment: 2,
  shoes: 2,
};

/** 防禦轉換減傷公式常數 def / (def + 80)（對應 bundle vU / xJ） */
export const DEF_FORMULA_CONSTANT = 80;
