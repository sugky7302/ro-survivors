/** 卡片正規化鑲嵌部位（對應 bundle UX 輸出） */
export const CardCompoundSlot = {
  Weapon: 'weapon',
  Headgear: 'headgear',
  Armor: 'armor',
  Shield: 'shield',
  Garment: 'garment',
  Shoes: 'shoes',
  Accessory: 'accessory',
} as const;
/** 由 CardCompoundSlot 常數取得可用值。 */
export type CardCompoundSlot = (typeof CardCompoundSlot)[keyof typeof CardCompoundSlot];

/** 與 `@entities/monster` `MonsterElement` 結構相容之 RO 十大屬性識別碼。 */
export const CardTargetElement = {
  Neutral: 'neutral',
  Water: 'water',
  Earth: 'earth',
  Fire: 'fire',
  Wind: 'wind',
  Poison: 'poison',
  Holy: 'holy',
  Shadow: 'shadow',
  Ghost: 'ghost',
  Undead: 'undead',
} as const;
/** 由 CardTargetElement 常數取得可用值。 */
export type CardTargetElement = (typeof CardTargetElement)[keyof typeof CardTargetElement];

/** 與 `@entities/monster` `MonsterRace` 結構相容之 RO 十大種族識別碼。 */
export const CardTargetRace = {
  Formless: 'formless',
  Undead: 'undead',
  Brute: 'brute',
  Plant: 'plant',
  Insect: 'insect',
  Fish: 'fish',
  Demon: 'demon',
  Demihuman: 'demihuman',
  Angel: 'angel',
  Dragon: 'dragon',
} as const;
/** 由 CardTargetRace 常數取得可用值。 */
export type CardTargetRace = (typeof CardTargetRace)[keyof typeof CardTargetRace];

/** 與 `@entities/monster` `MonsterSize` 結構相容之 RO 三種體型識別碼。 */
export const CardTargetSize = {
  Small: 'small',
  Medium: 'medium',
  Large: 'large',
} as const;
/** 由 CardTargetSize 常數取得可用值。 */
export type CardTargetSize = (typeof CardTargetSize)[keyof typeof CardTargetSize];

/** 擴充卡片對一般怪物可施加的 E3 玩家對怪物異常狀態（與 `@entities/status-effect` 結構相容）。 */
export const CardStatusInflictId = {
  Sleep: 'sleep',
  Curse: 'curse',
  Silence: 'silence',
  Freeze: 'freeze',
} as const;
/** 由 CardStatusInflictId 常數取得可用值。 */
export type CardStatusInflictId = (typeof CardStatusInflictId)[keyof typeof CardStatusInflictId];
