/**
 * 擴充內容（E2）種族／屬性／體型卡片靜態資料（共 6 張，獨立於原作 `CARD_CATALOG`）。
 *
 * 素材來源：
 * - 卡圖複製自使用者先前專案 `my-ro-survivors/public/assets/cards/<id>.png` 至
 *   `ro-survivors-ng/public/expansion/cards/<id>.png`（不更動原作 `game-assets`）。
 * - 僅收錄在 RO 官方確實具備種族／屬性／體型傷害或減傷效果之卡片，每筆皆附 RO 來源與
 *   roidv.com 台版名稱核對依據（見 `docs/content-expansion/PLAN.md` 第 5 節）。
 * - 所有卡片皆標記 `expanded: true`，非擴充模式下完全排除。
 */

import type { CardStatusInflictModifier, ExpandedCardDefinition } from '../card-modifiers';
import type { CardCompoundSlot } from '../types';

/** 擴充卡片怪物掉落對應紀錄（不更動原作 `MONSTER_CARDS` 與 `MONSTER_CARD_DROPS`）。 */
export interface ExpandedCardDrop {
  readonly monsterId: string;
  readonly cardId: number;
  readonly slot: CardCompoundSlot;
  readonly tier: number;
  readonly expanded: true;
}

/** 擴充內容（E2／E6）卡片目錄（共 8 張）。 */
export const EXPANDED_CARD_CATALOG: Readonly<Record<number, ExpandedCardDefinition>> = {
  4071: {
    id: 4071,
    name: 'Orc Zombie Card',
    englishName: 'Orc Zombie Card',
    monster: 'orc_zombie',
    compound: 'garment',
    tier: 2,
    image: 'expansion/cards/4071.png',
    expanded: true,
    source: 'RO official (roidv.com / RateMyServer: Garment, Undead property resistance +30%, FLEE +5)',
    bonuses: [
      {
        effects: [{ stat: 'flee', value: 0.05 }],
        text: '+5% de Flee',
      },
    ],
    defenseModifiers: [
      {
        kind: 'elementResist',
        target: 'undead',
        value: 0.3,
        expanded: true,
        text: '-30% de daño de elemento No muerto',
      },
    ],
  },
  4116: {
    id: 4116,
    name: 'Isis Card',
    englishName: 'Isis Card',
    monster: 'isis',
    compound: 'garment',
    tier: 2,
    image: 'expansion/cards/4116.png',
    expanded: true,
    source: 'RO official (roidv.com / RateMyServer: Garment, Shadow property resistance +30%, FLEE +5)',
    bonuses: [
      {
        effects: [{ stat: 'flee', value: 0.05 }],
        text: '+5% de Flee',
      },
    ],
    defenseModifiers: [
      {
        kind: 'elementResist',
        target: 'shadow',
        value: 0.3,
        expanded: true,
        text: '-30% de daño de elemento Sombra',
      },
    ],
  },
  4126: {
    id: 4126,
    name: 'Minorous Card',
    englishName: 'Minorous Card',
    monster: 'minorous',
    compound: 'weapon',
    tier: 2,
    image: 'expansion/cards/4126.png',
    expanded: true,
    source: 'RO official (roidv.com / RateMyServer: Weapon, +15% damage to Large size, ATK +5)',
    bonuses: [
      {
        effects: [{ stat: 'atk', value: 5 }],
        text: '+5 ATK',
      },
    ],
    attackModifiers: [
      {
        kind: 'size',
        target: 'large',
        value: 0.15,
        expanded: true,
        text: '+15% de daño a Grande',
      },
    ],
  },
  4188: {
    id: 4188,
    name: 'Leib Olmai Card',
    englishName: 'Leib Olmai Card',
    monster: 'leib_olmai',
    compound: 'headgear',
    tier: 2,
    image: 'expansion/cards/4188.png',
    expanded: true,
    source: 'RO official (roidv.com / RateMyServer / Divine Pride: Headgear, Fire property resistance +10%; Red Blood drop omitted)',
    bonuses: [],
    defenseModifiers: [
      {
        kind: 'elementResist',
        target: 'fire',
        value: 0.1,
        expanded: true,
        text: '-10% de daño de elemento Fuego',
      },
    ],
  },
  4318: {
    id: 4318,
    name: 'Stormy Knight Card',
    englishName: 'Stormy Knight Card',
    monster: 'stormy_knight',
    compound: 'weapon',
    tier: 3,
    image: 'expansion/cards/4318.png',
    expanded: true,
    source: 'RO official (iRO Wiki / RateMyServer / roidv.com: Weapon, 20% chance to Freeze target on physical attack; 2% auto-cast Lv1 Storm Gust not implemented)',
    bonuses: [],
    statusInflicts: [
      {
        statusId: 'freeze',
        chance: 0.2,
        expanded: true,
        text: '+20% de probabilidad de congelar al golpear',
      },
    ],
  },
  4324: {
    id: 4324,
    name: 'Garm Card',
    englishName: 'Garm Card',
    monster: 'hatii',
    compound: 'armor',
    tier: 3,
    image: 'expansion/cards/4324.png',
    expanded: true,
    source: 'RO official (iRO Wiki / RateMyServer / roidv.com: Armor, 50% chance to Freeze melee physical attacker when hit; Garm Baby set bonus not implemented)',
    bonuses: [],
    statusOnHitTaken: [
      {
        statusId: 'freeze',
        chance: 0.5,
        melee: true,
        expanded: true,
        text: '+50% de probabilidad de congelar al atacante cuerpo a cuerpo',
      },
    ],
  },
  4340: {
    id: 4340,
    name: 'Teddy Bear Card',
    englishName: 'Teddy Bear Card',
    monster: 'teddy_bear',
    compound: 'shield',
    tier: 2,
    image: 'expansion/cards/4340.png',
    expanded: true,
    source: 'RO official (roidv.com / Divine Pride: Shield, -30% damage from Undead race)',
    bonuses: [],
    defenseModifiers: [
      {
        kind: 'raceResist',
        target: 'undead',
        value: 0.3,
        expanded: true,
        text: '-30% de daño de raza No muerto',
      },
    ],
  },
  4375: {
    id: 4375,
    name: 'Orc Baby Card',
    englishName: 'Orc Baby Card',
    monster: 'orc_baby',
    compound: 'garment',
    tier: 2,
    image: 'expansion/cards/4375.png',
    expanded: true,
    source: 'RO official (roidv.com / Divine Pride: Garment, Neutral property resistance +10%, FLEE +10; +9 refine bonus deferred)',
    bonuses: [
      {
        effects: [{ stat: 'flee', value: 0.1 }],
        text: '+10% de Flee',
      },
    ],
    defenseModifiers: [
      {
        kind: 'elementResist',
        target: 'neutral',
        value: 0.1,
        expanded: true,
        text: '-10% de daño de elemento Neutro',
      },
    ],
  },
};

/**
 * 擴充卡片怪物掉落表（獨立於原作掉落表，僅於擴充內容開啟時生效）。
 * - `stormy_knight`（玩具工廠 MVP）掉落 4318 Stormy Knight Card（冰暴騎士卡片）；
 * - `hatii`（玩具工廠高階 Mini）掉落 4324 Garm Card（卡崙卡片）；
 * - 其餘 6 張 E2 擴充卡片（4071/4116/4126/4188/4340/4375）維持由頭目擴充卡池隨機抽選。
 */
export const EXPANDED_CARD_DROPS: readonly ExpandedCardDrop[] = [
  { monsterId: 'stormy_knight', cardId: 4318, slot: 'weapon', tier: 3, expanded: true },
  { monsterId: 'hatii', cardId: 4324, slot: 'armor', tier: 3, expanded: true },
];

/**
 * 原作既有卡片（CARD_CATALOG 119 張）於擴充內容開啟時附加的 RO 攻擊異常狀態詞綴（E3 方案 A）。
 * 經逐一比對 119 張原作卡片之 RO 官方效果：
 * - 睡眠（sleep）：#4024 Plankton Card（浮游生物卡片，武器）— RO 原作攻擊時 5% 機率令目標睡眠（ATK +5）。
 * - 詛咒（curse）：原作 119 張中無對應攻擊詛咒卡（RO 為 #4062 Magnolia Card，未收錄）。
 * - 沉默（silence）：原作 119 張中無對應攻擊沉默卡（RO 為 #4057 Metaller Card，未收錄）。
 * 關閉擴充內容時完全不套用，維持原作行為與黃金值不變。
 */
export const ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS: Readonly<
  Record<number, readonly CardStatusInflictModifier[]>
> = {
  4024: [
    {
      statusId: 'sleep',
      chance: 0.05,
      expanded: true,
      text: '+5% de probabilidad de dormir al golpear',
    },
  ],
};
