import { PrimaryAffixStat, SecondaryAffixStat, LegacyAffixStat, SlotAffixStat, SKILL_LEVEL_AFFIX } from '../items/item-identifiers';
import { ForgeSkillEffectKind } from './forge-skill-effect';

/** 裝備欄位中繼資料 */
export type { EquipmentSlotDefinition } from '../items/rarity.schema';

export type { ItemTier } from '../items/item-tier.types';

/** 裝備階級倍率定義 */
export type { ItemTierDefinition } from '../items/rarity.schema';

/** 職業成長主軸，用於裝備分數權重。 */
export const JobScalingKind = {
  Melee: 'melee',
  Ranged: 'ranged',
  Magic: 'magic',
} as const;
/** 由 JobScalingKind 常數取得可用值。 */
export type JobScalingKind = (typeof JobScalingKind)[keyof typeof JobScalingKind];

/** 單一數值加成（對角色屬性表的線性增量） */
export type { ItemStatEffect } from './equipment.schema';

/** 裝備靜態詞條／效果定義 */
export type { ItemBonusDefinition } from './equipment.schema';

/** 裝備原生基礎數值（來自 bundle Lo[id].base） */
export type { ItemBaseStats } from './equipment.schema';

/** 靜態裝備定義（對應 bundle Lo[id] 與 manifest.items[id]） */
export type { EquipmentDefinition } from './equipment.schema';

export const AffixStatKey = {
  ...PrimaryAffixStat,
  ...SecondaryAffixStat,
  ...LegacyAffixStat,
  ...SlotAffixStat,
  // 技能範圍與一般範圍分別使用 skillArea 和 area，不能互相覆寫。
  SkillElement: ForgeSkillEffectKind.Element,
  SkillShapeDamage: ForgeSkillEffectKind.ShapeDamage,
  SkillSummon: ForgeSkillEffectKind.Summon,
  SkillHealing: ForgeSkillEffectKind.Healing,
  SkillArea: ForgeSkillEffectKind.Area,
  SkillCooldown: ForgeSkillEffectKind.Cooldown,
  SkillProjectile: ForgeSkillEffectKind.Projectile,
  SkillLevel: SKILL_LEVEL_AFFIX,
  Skill: 'skill',
  Basic: 'basic',
} as const;

/** 裝備隨機詞綴接受的屬性及技能鍵，包含舊版存檔可用的鍵。 */
export type AffixStatKey = (typeof AffixStatKey)[keyof typeof AffixStatKey]
  | (typeof import('./base-progress').EXALTED_STATS)[number]
  | (typeof import('./base-progress').BASE_AFFIX_STATS)[number];

/** 裝備實例上的隨機詞綴 */
export interface GearAffix {
  /** 嫁接後保留來源印記識別碼，禁止再萃取。 */
  readonly graft?: string;
  readonly stat: AffixStatKey;
  /** 詞綴階級 T1–T7；舊制詞綴沒有此欄位。 */
  readonly tier?: number;
  readonly value: number;
  readonly skill?: string;
  /** 條件修飾同時要求的技能標籤。 */
  readonly tags?: readonly string[];
}

/** 普通裝備首次使用拆分後的精煉時，固定舊詞綴倍率並保存保底。 */
export interface RefinementState {
  readonly version: 1;
  readonly legacyAffixLevel: number;
  readonly failures: number;
}

/** 保存新版逐條鑄造的已付費候選與剩餘操作所需的資料。 */
export interface TieredForgeCraft {
  readonly version: 1;
  readonly used: number;
  readonly locks: readonly number[];
  readonly pending?: {
    readonly index: number;
    readonly stat: string;
    readonly tier: number;
    readonly before: number;
    readonly value: number;
  };
}

/** 保存已物化的詞綴結構與升階前的原生孔位品質。 */
export interface GearQualityUpgrade {
  readonly version: 1;
  readonly fixedCount: number;
  readonly randomCount: number;
  readonly socketQuality: number;
  /** 已改為可重擲固定詞綴的底材效果識別碼。 */
  readonly replacedInnate?: readonly string[];
  /** 缺省時尚未用新版鑄造。 */
  readonly craft?: TieredForgeCraft;
}

/** 裝備實例（存檔格式與 save-transfer.js 相容） */
export interface GearInstance {
  /** 僅新制掉落記錄基底，舊裝備由遷移流程處理。 */
  readonly baseProgress?: import('../equipment/base-progress').BaseProgress;
  readonly uid: string;
  readonly itemId: number;
  readonly quality?: number;
  readonly tier?: number;
  readonly ilvl?: number;
  /** 識別一般裝備的部位詞綴版本。 */
  readonly affixPoolRules?: 1 | 2;
  /** 試驗精煉狀態。使用前由裝備規則驗證。 */
  readonly forge?: unknown;
  /** 缺省時以舊精煉等級計算詞綴，供舊續玩與重播使用。 */
  readonly refinement?: RefinementState;
  /** 升階後的詞綴版型與原生孔位資訊。 */
  readonly qualityUpgrade?: GearQualityUpgrade;
  readonly refine?: number;
  readonly cards: readonly (number | null)[];
  readonly affixes?: readonly GearAffix[];
  /** 裝備效果 ID（傳說的小幅效果、遺物的改變玩法效果）；舊裝備沒有此欄位。 */
  readonly gearEffects?: readonly string[];
  readonly jewels?: readonly (string | null)[];
}

export const RefineKind = {
  Weapon: 'weapon',
  Armor: 'armor',
} as const;

/** 區分精煉時套用的武器或防具規則。 */
export type RefineKind = (typeof RefineKind)[keyof typeof RefineKind];

/** 精煉礦石物品 ID */
export type RefineOreId = 1010 | 1011 | 984 | 985 | 7620 | 7619;

/** 精煉礦石定義 */
export type { RefineOreDefinition } from './refine.schema';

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
export type { RareImplicitDefinition } from './equipment.schema';

export { EquipmentSlotId, GearSlotKind, RarityIndex, PrimaryAffixStat, SecondaryAffixStat, LegacyAffixStat } from '../items/item-identifiers';
