/** 一個角色最多保存的盤面組數。 */
export const MAX_LAYOUTS = 3;
/** 流派共鳴所需同流派職業符文數量。 */
export const RESONANCE_COUNT = 3;
/** 流派共鳴對每顆符文的容量減免。 */
export const RESONANCE_DISCOUNT = 1;
/** 全盤最多可放的轉換符文數量。 */
export const MAX_CONVERT_RUNES = 1;
/** 指名技能符文讓該招學習權重提升到的值。 */
export const NAMED_SKILL_WEIGHT = 200;
/** 各職階的容量。一轉、二轉、進階二轉、三轉。 */
export const CAPACITY_BY_TIER = { first: 8, second: 12, advanced: 14, third: 18 } as const;
/** 符文容量費用的合法範圍。 */
export const COST_RANGE = { min: 1, max: 5 } as const;
/** 各模組允許的費用區間。 */
export const MODULE_COST: Readonly<Record<BoardRuneModule, readonly [number, number]>> = {
  amp: [1, 2], threshold: [2, 3], trigger: [3, 4], convert: [5, 5],
};

/** 符文類別。通用符文所有職業可用，職業符文只限對應職業線。 */
export const BoardRuneKind = { Generic: 'generic', Class: 'class' } as const;
/** 由 BoardRuneKind 常數取得可用值。 */
export type BoardRuneKind = (typeof BoardRuneKind)[keyof typeof BoardRuneKind];

/** 符文模組。決定職責與容量費用區間。 */
export const BoardRuneModule = { Amp: 'amp', Threshold: 'threshold', Trigger: 'trigger', Convert: 'convert' } as const;
/** 由 BoardRuneModule 常數取得可用值。 */
export type BoardRuneModule = (typeof BoardRuneModule)[keyof typeof BoardRuneModule];

/** 放上或移除符文失敗的原因。 */
export const RuneBoardError = {
  UnknownRune: 'unknownRune', NotOwned: 'notOwned', Duplicate: 'duplicate', JobMismatch: 'jobMismatch',
  OverCapacity: 'overCapacity', ConvertLimit: 'convertLimit', NotPlaced: 'notPlaced',
  ResonanceBreak: 'resonanceBreak', LayoutIndex: 'layoutIndex', MaxLevel: 'maxLevel', MinLevel: 'minLevel', NotEnoughPoints: 'notEnoughPoints',
} as const;
/** 由 RuneBoardError 常數取得可用值。 */
export type RuneBoardError = (typeof RuneBoardError)[keyof typeof RuneBoardError];

/** 基本屬性加成的欄位。只提供這些欄位的天賦不轉成符文，避免符文盤變成數值堆疊。 */
export const BASIC_STAT_KEYS: ReadonlySet<string> = new Set([
  'damageMult', 'critMult', 'critChance', 'haste', 'castHaste', 'damageReduction', 'armor', 'flee', 'maxHp', 'maxHpPct',
  'speedMult', 'doubleChance', 'areaMult', 'reachMult', 'projSpeedMult', 'regen', 'regenStill', 'regenMoving',
  'bossEliteMult', 'bossUndeadMult', 'powerMelee', 'int', 'pickupRadius', 'expMult', 'zenyMult', 'potionMult', 'chestDiscount',
]);

/** 稀有符文掉落機率，只在擊敗關卡最終首領時判定。 */
export const RARE_RUNE_DROP_CHANCE = 0.25;
/** 符文盤最多記住幾筆已領取的結算識別碼。 */
export const MAX_REWARDED_RUNS = 20;
