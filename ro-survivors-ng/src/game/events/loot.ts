import type { MessageArgs } from './story';

/** 地面可拾取物種類。 */
export const BattlePickupKind = {
  Gem: 'gem',
  Meat: 'meat',
  Magnet: 'magnet',
  Zeny: 'zeny',
  Chest: 'chest',
  Gear: 'gear',
  Card: 'card',
  Egg: 'egg',
  Jewel: 'jewel',
  Ball: 'ball',
  Shrine: 'shrine',
} as const;
/** 由 BattlePickupKind 常數取得可用值。 */
export type BattlePickupKind = (typeof BattlePickupKind)[keyof typeof BattlePickupKind];

/** 獎勵與經驗結算通知，裝備詞綴保持存檔中的原始資料。 */
export type LootEvent =
  | { readonly type: 'chest_open' }
  | {
      readonly type: 'loot_message';
      readonly key: string;
      readonly args?: MessageArgs;
    }
  | { readonly type: 'chest_insufficient_zeny'; readonly have: number; readonly cost: number }
  | {
      readonly type: 'char_exp';
      readonly defId: string;
      readonly mobLevel: number;
      /** 等級差懲罰取用的角色等級。 */
      readonly charLevel: number;
      readonly baseGain: number;
      readonly jobGain: number;
    }
  | { readonly type: 'level_up'; readonly level: number }
  | {
      readonly type: 'pickup';
      readonly kind: BattlePickupKind;
      readonly x: number;
      readonly y: number;
      readonly value: number;
      readonly itemId?: number;
    }
  | {
      readonly type: 'drop_reveal';
      readonly id: string;
      readonly kind: 'gear' | 'card' | 'egg';
      readonly itemId: number;
      readonly quality: number;
      readonly tier?: number;
      readonly affixes?: readonly unknown[];
      readonly affixPoolRules?: 1 | 2;
      /** 本局一般掉落使用 T1～T7 詞綴階級；`false` 代表舊續玩或舊重播。 */
      readonly affixTierRules?: boolean;
    };
