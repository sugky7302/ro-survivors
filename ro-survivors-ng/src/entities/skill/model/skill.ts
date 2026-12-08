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

export interface SkillCast {
  readonly mode: SkillCastMode;
  readonly element: string;
}

export interface SkillEffect {
  readonly key: string;
  /** 西班牙文效果標籤。 */
  readonly label: string;
  readonly base: number;
  readonly step?: number;
  readonly max?: number;
  /** 顯示格式：秒（s）、百分比（pct）、數值（n）。 */
  readonly fmt: 's' | 'pct' | 'n';
}

export interface SkillDef {
  /** 內部技能 id（職業 start、天賦與局內快照都用它）。 */
  readonly id: string;
  /** 英文名稱。 */
  readonly name: string;
  /** 圖示 id（RO 客戶端技能圖示）。 */
  readonly icon: string;
  readonly kind: SkillKind;

  // active
  /** 冷卻，秒。 */
  readonly cd?: number;
  readonly type?: SkillType;
  /** 技能的公開分類標籤。 */
  readonly tags: readonly SkillTag[];
  readonly cast?: SkillCast;
  readonly effects?: readonly SkillEffect[];

  // passive
  readonly maxRank?: number;

  // companion
  readonly desc?: string;
}
