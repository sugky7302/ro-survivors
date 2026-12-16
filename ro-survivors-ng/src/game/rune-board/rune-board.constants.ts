/** 指名技能符文讓該招學習權重提升到的值。 */
export const NAMED_SKILL_WEIGHT = 200;

/** 符文類別。通用符文所有職業可用，職業符文只限對應職業線。 */
export const BoardRuneKind = { Generic: 'generic', Class: 'class' } as const;
/** 由 BoardRuneKind 常數取得可用值。 */
export type BoardRuneKind = (typeof BoardRuneKind)[keyof typeof BoardRuneKind];

/** 符文效果分類。增幅是數值或技能加成，機制是改變玩法的效果。 */
export const BoardRuneModule = { Amp: 'amp', Trigger: 'trigger' } as const;
/** 由 BoardRuneModule 常數取得可用值。 */
export type BoardRuneModule = (typeof BoardRuneModule)[keyof typeof BoardRuneModule];

/** 升降級失敗的原因。 */
export const RuneBoardError = {
  UnknownRune: 'unknownRune', NotOwned: 'notOwned', MaxLevel: 'maxLevel', MinLevel: 'minLevel',
  NotEnoughPoints: 'notEnoughPoints',
} as const;
/** 由 RuneBoardError 常數取得可用值。 */
export type RuneBoardError = (typeof RuneBoardError)[keyof typeof RuneBoardError];

/** 基本屬性加成的欄位。只提供這些欄位的天賦不轉成符文。 */
export const BASIC_STAT_KEYS: ReadonlySet<string> = new Set([
  'damageMult', 'critMult', 'critChance', 'haste', 'castHaste', 'damageReduction', 'armor', 'flee', 'maxHp', 'maxHpPct',
  'speedMult', 'doubleChance', 'areaMult', 'reachMult', 'projSpeedMult', 'regen', 'regenStill', 'regenMoving',
  'bossEliteMult', 'bossUndeadMult', 'powerMelee', 'int', 'pickupRadius', 'expMult', 'zenyMult', 'potionMult', 'chestDiscount',
]);

/** 稀有符文掉落機率，只在擊敗關卡最終首領時判定。 */
export const RARE_RUNE_DROP_CHANCE = 0.25;
/** 最多記住幾筆已領取的結算識別碼。 */
export const MAX_REWARDED_RUNS = 20;
