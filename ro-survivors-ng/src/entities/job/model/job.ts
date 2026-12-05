/** 職業資料型別。 */

export type JobId =
  | 'swordsman'
  | 'mage'
  | 'archer'
  | 'acolyte'
  | 'merchant'
  | 'thief'
  | 'taekwon'
  | 'ninja'
  | 'gunslinger'
  | 'knight'
  | 'crusader'
  | 'wizard'
  | 'sage'
  | 'hunter'
  | 'bard'
  | 'priest'
  | 'monk'
  | 'assassin'
  | 'rogue'
  | 'blacksmith'
  | 'alchemist'
  | 'star_gladiator'
  | 'soul_linker';

/** 一轉（first）或擴充一轉（extended）。 */
export type JobTier = 'first' | 'extended';

export type JobScaling = 'melee' | 'ranged' | 'magic';

export type CastAction = 'attack' | 'attack2' | 'cast';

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
