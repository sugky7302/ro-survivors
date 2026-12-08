/**
 * 裝備實體型別定義。
 * 裝備職業限制沿用公開的職業識別碼。
 */
import type { JobId } from '@entities/job/@x/item';
import type { ForgeSkillEffectKind } from './forge-skill-effect';


/** 角色身上的 10 個裝備欄位 ID（含雙飾品欄 acc1 / acc2） */
export const EquipmentSlotId = {
  HeadTop: 'head_top',
  HeadMid: 'head_mid',
  HeadLow: 'head_low',
  Armor: 'armor',
  Weapon: 'weapon',
  Shield: 'shield',
  Garment: 'garment',
  Shoes: 'shoes',
  Acc1: 'acc1',
  Acc2: 'acc2',
} as const;
/** 由 EquipmentSlotId 常數取得可用值。 */
export type EquipmentSlotId = (typeof EquipmentSlotId)[keyof typeof EquipmentSlotId];

/** 裝備定義上的歸屬欄位種類（acc1 / acc2 共用 'acc'） */
export const GearSlotKind = {
  HeadTop: 'head_top',
  HeadMid: 'head_mid',
  HeadLow: 'head_low',
  Armor: 'armor',
  Weapon: 'weapon',
  Shield: 'shield',
  Garment: 'garment',
  Shoes: 'shoes',
  Acc: 'acc',
} as const;
/** 由 GearSlotKind 常數取得可用值。 */
export type GearSlotKind = (typeof GearSlotKind)[keyof typeof GearSlotKind];

/** 裝備欄位中繼資料 */
export interface EquipmentSlotDefinition {
  readonly id: EquipmentSlotId;
  readonly name: string;
  readonly gear: GearSlotKind;
}

/** 裝備稀有度／品質索引（0=普通 .. 4=傳說, 5=聖物） */
export const RarityIndex = {
  Common: 0,
  Uncommon: 1,
  Rare: 2,
  Epic: 3,
  Legendary: 4,
  Relic: 5,
} as const;
/** 由 RarityIndex 常數取得可用值。 */
export type RarityIndex = (typeof RarityIndex)[keyof typeof RarityIndex];

/** 稀有度定義 */
export interface RarityDefinition {
  readonly index: RarityIndex;
  readonly name: string;
  readonly nameF: string;
  readonly cls: 'r0' | 'r1' | 'r2' | 'r3' | 'r4' | 'r5';
  readonly color: number;
  readonly hex: string;
  readonly mult: number;
  readonly baseMult: number;
  readonly weight: number;
}

/** 裝備階級（Tier 1..3） */
export type ItemTier = 1 | 2 | 3;

/** 裝備階級倍率定義 */
export interface ItemTierDefinition {
  readonly tier: ItemTier;
  readonly mult: number;
  readonly weaponMult: number;
}

/** 職業成長主軸（用於裝備分數權重，避免跨 entity 匯入 job） */
export const JobScalingKind = {
  Melee: 'melee',
  Ranged: 'ranged',
  Magic: 'magic',
} as const;
/** 由 JobScalingKind 常數取得可用值。 */
export type JobScalingKind = (typeof JobScalingKind)[keyof typeof JobScalingKind];

/** 單一數值加成（對角色屬性表的線性增量） */
export interface ItemStatEffect {
  readonly stat: string;
  readonly value: number;
}

/** 裝備靜態詞條／效果定義 */
export interface ItemBonusDefinition {
  readonly effects: readonly ItemStatEffect[];
  readonly text: string;
}

/** 裝備原生基礎數值（來自 bundle Lo[id].base） */
export interface ItemBaseStats {
  readonly atk?: number;
  readonly matk?: number;
  readonly def?: number;
  readonly wlv?: number;
  readonly elv?: number;
}

/** 靜態裝備定義（對應 bundle Lo[id] 與 manifest.items[id]） */
export interface EquipmentDefinition {
  readonly id: number;
  readonly name: string;
  readonly englishName?: string;
  readonly icon?: string;
  readonly slot: GearSlotKind;
  readonly cardSlots: number;
  readonly bonuses: readonly ItemBonusDefinition[];
  readonly base?: ItemBaseStats;
  readonly starter?: boolean;
  readonly rare?: boolean;
  readonly relic?: boolean;
  readonly jobs?: readonly JobId[];
  readonly wtype?: string;
  readonly covers?: readonly GearSlotKind[];
}

/** 主屬性詞綴鍵值 */
export const PrimaryAffixStat = {
  Str: 'str',
  Agi: 'agi',
  Vit: 'vit',
  Int: 'int',
  Dex: 'dex',
  Luk: 'luk',
} as const;
/** 由 PrimaryAffixStat 常數取得可用值。 */
export type PrimaryAffixStat = (typeof PrimaryAffixStat)[keyof typeof PrimaryAffixStat];

/** 副屬性詞綴鍵值 */
export const SecondaryAffixStat = {
  Crit: 'crit',
  Pierce: 'pierce',
  Cd: 'cd',
  Area: 'area',
  Hp: 'hp',
  Armor: 'armor',
  Spd: 'spd',
  Flee: 'flee',
  Discovery: 'discovery',
} as const;
/** 由 SecondaryAffixStat 常數取得可用值。 */
export type SecondaryAffixStat = (typeof SecondaryAffixStat)[keyof typeof SecondaryAffixStat];

/** 舊版相容詞綴鍵值 */
export const LegacyAffixStat = {
  Dmg: 'dmg',
  Cast: 'cast',
  Regen: 'regen',
  Pickup: 'pickup',
  Exp: 'exp',
  Zeny: 'zeny',
  Dodge: 'dodge',
} as const;
/** 由 LegacyAffixStat 常數取得可用值。 */
export type LegacyAffixStat = (typeof LegacyAffixStat)[keyof typeof LegacyAffixStat];

/** 裝備隨機詞綴的 stat 欄位允許值 */
export type AffixStatKey =
  | PrimaryAffixStat
  | SecondaryAffixStat
  | LegacyAffixStat
  | ForgeSkillEffectKind
  | 'skill'
  | 'basic';

/** 裝備實例上的隨機詞綴 */
export interface GearAffix {
  readonly stat: AffixStatKey;
  readonly value: number;
  readonly skill?: string;
  /** 條件修飾同時要求的技能標籤。 */
  readonly tags?: readonly string[];
}

/** 裝備實例（存檔格式與 save-transfer.js 相容） */
export interface GearInstance {
  readonly uid: string;
  readonly itemId: number;
  readonly quality?: number;
  readonly tier?: number;
  readonly ilvl?: number;
  /** 試驗精煉狀態。使用前由裝備規則驗證。 */
  readonly forge?: unknown;
  readonly refine?: number;
  readonly cards: readonly (number | null)[];
  readonly affixes?: readonly GearAffix[];
  readonly jewels?: readonly (string | null)[];
}

/** 精煉分類 */
export type RefineKind = 'weapon' | 'armor';

/** 精煉礦石物品 ID */
export type RefineOreId = 1010 | 1011 | 984 | 985 | 7620 | 7619;

/** 精煉礦石定義 */
export interface RefineOreDefinition {
  readonly id: RefineOreId;
  readonly key:
    | 'phracon'
    | 'emveretarcon'
    | 'oridecon'
    | 'elunium'
    | 'enrichedOridecon'
    | 'enrichedElunium';
  readonly name: string;
  readonly price: number | null;
  readonly description: string;
}

/** 單次精煉結算結果（純函式回傳，不就地修改原實例） */
export interface RefineAttemptResult {
  readonly attempted: boolean;
  readonly success: boolean;
  /** 精煉失敗且超過安全值時爆裝銷毀。 */
  readonly destroyed: boolean;
  readonly fromLevel: number;
  readonly toLevel: number;
  readonly oreId: RefineOreId | null;
  readonly chance: number;
  readonly instance: GearInstance;
}

/** 計算後的裝備基礎 ATK / MATK / DEF */
export interface ComputedItemBaseStats {
  readonly atk: number;
  readonly matk: number;
  readonly def: number;
}

/** 技能傷害詞綴解析結果 */
export interface SkillDamageAffix {
  readonly skill: string;
  readonly dmg: number;
}

/** 稀有裝備階級隱性加成定義（對應 bundle YO） */
export interface RareImplicitDefinition {
  readonly key: string;
  readonly stat: string;
  readonly baseValue: number;
}
