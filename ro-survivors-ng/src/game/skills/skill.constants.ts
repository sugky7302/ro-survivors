/** 技能資料型別。 */

/** 技能類別：active（主動）、basic（基本武器攻擊）、passive（被動／精通）、companion（坐騎／夥伴）。 */
export const SkillKind = {
  Active: 'active',
  Basic: 'basic',
  Passive: 'passive',
  Companion: 'companion',
} as const;
/** 由 SkillKind 常數取得可用值。 */
export type SkillKind = (typeof SkillKind)[keyof typeof SkillKind];

/** 技能執行的原型。 */
export const SkillType = {
  Single: 'single',
  Aoe: 'aoe',
  Projectile: 'projectile',
  Zone: 'zone',
  Multi: 'multi',
  Buff: 'buff',
  Control: 'control',
  Orbit: 'orbit',
} as const;
/** 由 SkillType 常數取得可用值。 */
export type SkillType = (typeof SkillType)[keyof typeof SkillType];

/** 技能的元素、攻擊方式與效果標籤。 */
export const SkillTag = {
  Single: 'single',
  Area: 'area',
  Melee: 'melee',
  RangedStrike: 'ranged_strike',
  Physical: 'physical',
  Magic: 'magic',
  Neutral: 'neutral',
  Fire: 'fire',
  Water: 'water',
  Wind: 'wind',
  Earth: 'earth',
  Holy: 'holy',
  Ghost: 'ghost',
  Poison: 'poison',
  Projectile: 'projectile',
  Ground: 'ground',
  Aura: 'aura',
  Persistent: 'persistent',
  Multi: 'multi',
  Burst: 'burst',
  Buff: 'buff',
  Pierce: 'pierce',
  Return: 'return',
  Orbit: 'orbit',
  Summon: 'summon',
  Healing: 'healing',
} as const;
/** 由 SkillTag 常數取得可用值。 */
export type SkillTag = (typeof SkillTag)[keyof typeof SkillTag];

/** 技能施法時的目標範圍。 */
export const SkillCastMode = {
  Single: 'single',
  Area: 'area',
} as const;
/** 由 SkillCastMode 常數取得可用值。 */
export type SkillCastMode = (typeof SkillCastMode)[keyof typeof SkillCastMode];

/** 技能升級卡可強化的數值。 */
export const SkillUpgradeAspect = {
  Dmg: 'dmg',
  Cd: 'cd',
  Area: 'area',
  Reach: 'reach',
  Count: 'count',
  Targets: 'targets',
  Pierce: 'pierce',
  Speed: 'speed',
  Duration: 'duration',
  Effect: 'effect',
} as const;
/** 由 SkillUpgradeAspect 常數取得可用值。 */
export type SkillUpgradeAspect = (typeof SkillUpgradeAspect)[keyof typeof SkillUpgradeAspect];

/** 原作註冊時識別技能來源的代碼。 */
export const SkillRegKind = {
  Ae: 'Ae',
  Ye: 'Ye',
  Ct: 'Ct',
  Yt: 'YT',
  Basic: 'basic',
} as const;
/** 由 SkillRegKind 常數取得原作註冊代碼。 */
export type SkillRegKind = (typeof SkillRegKind)[keyof typeof SkillRegKind];
