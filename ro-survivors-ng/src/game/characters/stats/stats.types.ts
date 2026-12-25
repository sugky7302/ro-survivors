import type { ForgeSkillEffect } from '../../equipment/forge-skill-effect';
import type { SkillModDelta } from '../../skills';

/** 角色實戰完整屬性表（對齊 bundle bJ） */
export interface BattlePlayerStats {
  readonly str: number;
  readonly agi: number;
  readonly vit: number;
  readonly int: number;
  readonly dex: number;
  readonly luk: number;
  readonly atk: number;
  readonly matk: number;
  readonly atkRanged: number;
  readonly def: number;
  readonly mdef: number;
  readonly perfectFlee: number;
  /** 僅用於合格的金幣與掉落，不能直接合併到所有抽取權重。 */
  readonly luckGoldBonus: number;
  readonly luckDiscoveryBonus: number;
  /** 穿戴實例的尋寶原值，含固有效果與詞綴，未加入套裝或局內加成。 */
  readonly gearDiscovery: number;
  readonly armor: number;
  readonly maxHp: number;
  readonly maxHpPct: number;
  /** 固定攻速只縮短普攻間隔。 */
  readonly flatAspd?: number;
  readonly attackRate?: number;
  readonly elementResists?: Readonly<Record<string, number>>;
  readonly damageMult: number;
  /** 面板傷害已含此倍率。命中時拆回精煉乘區，以免放大或漏算其他加算效果。 */
  readonly refineMultiplier?: number;
  /** 幽靈波利的防禦轉換與溢出無屬性抗性的全技能增傷。 */
  readonly ghostDefense?: boolean;
  readonly exaltedDamage?: Readonly<Record<string, number>>;
  readonly masteryBonus?: number;
  readonly ghostBonus?: number;
  readonly damageReduction: number;
  readonly critChance: number;
  readonly critMult: number;
  readonly doubleChance: number;
  readonly pierceChance: number;
  readonly flee: number;
  readonly speedMult: number;
  readonly speedBase: number;
  readonly haste: number;
  readonly castHaste: number;
  readonly areaMult: number;
  readonly areaBase: number;
  readonly areaRun: number;
  readonly reachMult: number;
  readonly reachBase: number;
  readonly projSpeedMult: number;
  readonly extraProjectiles: number;
  readonly pickupRadius: number;
  readonly regen: number;
  readonly regenStill: number;
  readonly regenMoving: number;
  readonly regen5: number;
  readonly regenPct5: number;
  readonly lifesteal: number;
  readonly levelUpHeal: number;
  readonly expMult: number;
  readonly zenyMult: number;
  readonly discovery: number;
  readonly potionMult: number;
  readonly potionDropMult: number;
  readonly bossUndeadMult: number;
  readonly bossEliteMult: number;
  readonly lowHpDamage: number;
  readonly lowHpBleed: number;
  readonly poisonDmg: number;
  readonly dotDmg: number;
  readonly poisonStack: number;
  readonly poisonTime: number;
  readonly poisonSlow: number;
  readonly poisonVuln: number;
  readonly poisonSpread: number;
  readonly stunChance: number;
  readonly petrifyChance: number;
  readonly revives: number;
  readonly chestDiscount: number;
  readonly freeChest: number;
  readonly extraGemChance: number;
  /** 技能專屬增幅（來自裝備詞綴、寶石與天賦，skillId -> 數值修飾） */
  readonly skillMods: Readonly<Record<string, Readonly<BattleSkillModDelta>>>;
  /** 新制戰鬥獨立記錄裝備部分，避免把天賦計入預算。 */
  readonly equipmentSkillMods?: Readonly<Record<string, Readonly<BattleSkillModDelta>>>;
  /** 依實際命中元素和技能能力結算的裝備效果。 */
  readonly forgeSkillAffixes?: readonly ForgeSkillEffect[];
  /** 裝備提供的全域增發。其餘全域發數來自原本的天賦與局內效果。 */
  readonly gearProjectiles?: number;
}

/** 沿用戰場公開名稱，供戰況及快照讀取技能增量。 */
export type BattleSkillModDelta = SkillModDelta;

/**
 * 角色資訊視窗的一列分項。
 * 數值都已換成顯示單位並四捨五入成整數，`base + gear + run === total`。
 */
export interface BattleStatBreakdownRow {
  /** 語言 key 的最後一段，例如 `str`、`critChance`。 */
  readonly key: string;
  /** 角色自帶（基礎＋素質點＋天賦＋職業＋寵物）。 */
  readonly base: number;
  /** 裝備加成（裝備、精煉、卡片、寶石）。 */
  readonly gear: number;
  /** 局內加成（升級卡、局內道具、料理、祝福、神祇、塔強化）。 */
  readonly run: number;
  /** 總計，必定等於戰鬥實際使用的數值。 */
  readonly total: number;
  /** `percent` 的數值單位是整數百分比，`flat` 是整數點數。 */
  readonly unit: 'flat' | 'percent';
}
