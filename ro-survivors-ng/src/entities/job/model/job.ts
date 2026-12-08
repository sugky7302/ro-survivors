/** 職業資料型別。 */

export const JobId = {
  Swordsman: 'swordsman',
  Mage: 'mage',
  Archer: 'archer',
  Acolyte: 'acolyte',
  Merchant: 'merchant',
  Thief: 'thief',
  Taekwon: 'taekwon',
  Ninja: 'ninja',
  Gunslinger: 'gunslinger',
  Knight: 'knight',
  Crusader: 'crusader',
  Wizard: 'wizard',
  Sage: 'sage',
  Hunter: 'hunter',
  Bard: 'bard',
  Priest: 'priest',
  Monk: 'monk',
  Assassin: 'assassin',
  Rogue: 'rogue',
  Blacksmith: 'blacksmith',
  Alchemist: 'alchemist',
  StarGladiator: 'star_gladiator',
  SoulLinker: 'soul_linker',
} as const;
/** 由 JobId 常數取得可用值。 */
export type JobId = (typeof JobId)[keyof typeof JobId];

/** 一轉（first）或擴充一轉（extended）。 */
export type JobTier = 'first' | 'extended';

/** 職業的攻擊屬性成長方式。 */
export const JobScaling = {
  Melee: 'melee',
  Ranged: 'ranged',
  Magic: 'magic',
} as const;
/** 由 JobScaling 常數取得可用值。 */
export type JobScaling = (typeof JobScaling)[keyof typeof JobScaling];

/** 施放技能時使用的動作。 */
export const CastAction = {
  Attack: 'attack',
  Attack2: 'attack2',
  Cast: 'cast',
} as const;
/** 由 CastAction 常數取得可用值。 */
export type CastAction = (typeof CastAction)[keyof typeof CastAction];

export interface JobDef {
  readonly id: JobId;
  /** 西班牙文名稱（語系字串另由 i18n 提供）。 */
  readonly name: string;
  readonly desc: string;
  readonly hp: number;
  readonly speed: number;
  readonly armor: number;
  /** 起始武器技能 id（skill entity 的 id 字串）。 */
  readonly start: string;
  readonly castAction: CastAction;
  readonly tier: JobTier;
  readonly scaling: JobScaling;
  readonly rank: 1 | 2;
  /** 二轉的一轉來源。 */
  readonly base?: JobId;
  /** 女性名（如 Bard 的女性名為 Dancer）。 */
  readonly nameF?: string;
  /** 坐騎。 */
  readonly mount?: string;
}
