/** 技能資料型別。 */

/** 技能類別：active（主動）、basic（基本武器攻擊）、passive（被動／精通）、companion（坐騎／夥伴）。 */
export type SkillKind = 'active' | 'basic' | 'passive' | 'companion';

export type SkillType = 'single' | 'aoe' | 'projectile' | 'zone' | 'multi' | 'buff' | 'control' | 'orbit';

export type SkillTag =
  | 'single'
  | 'area'
  | 'melee'
  | 'ranged_strike'
  | 'physical'
  | 'magic'
  | 'neutral'
  | 'fire'
  | 'water'
  | 'wind'
  | 'earth'
  | 'holy'
  | 'ghost'
  | 'projectile'
  | 'ground'
  | 'aura'
  | 'persistent'
  | 'multi'
  | 'burst'
  | 'buff'
  | 'pierce'
  | 'return'
  | 'orbit';

export type SkillCastMode = 'single' | 'area';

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
  readonly tags?: readonly SkillTag[];
  readonly cast?: SkillCast;
  readonly effects?: readonly SkillEffect[];

  // passive
  readonly maxRank?: number;

  // companion
  readonly desc?: string;
}
