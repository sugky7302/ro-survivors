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
