/** E3 擴充狀態的純識別碼，供 Schema 與戰鬥規則共用。 */
export const EXPANDED_STATUS_IDS = [
  'sleep',
  'curse',
  'silence',
  'stun',
  'freeze',
  'petrify',
  'poison',
  'blind',
  'bleed',
] as const;

/** E3 狀態目錄使用的識別碼。 */
export type ExpandedStatusId = (typeof EXPANDED_STATUS_IDS)[number];

/** 異常狀態作用方向：區分「玩家對怪物」與「怪物對玩家」。 */
export const StatusDirection = {
  PlayerToMonster: 'player_to_monster',
  MonsterToPlayer: 'monster_to_player',
} as const;
/** 由 StatusDirection 常數取得可用值。 */
export type StatusDirection = (typeof StatusDirection)[keyof typeof StatusDirection];

/** 異常狀態效果大類。 */
export const StatusEffectCategory = {
  HardCc: 'hard_cc',
  Control: 'control',
  Debuff: 'debuff',
  Dot: 'dot',
} as const;
/** 由 StatusEffectCategory 常數取得可用值。 */
export type StatusEffectCategory = (typeof StatusEffectCategory)[keyof typeof StatusEffectCategory];

/** 與 `game/monsters` `MonsterElement` 結構相容的十大屬性。 */
export const StatusTargetElement = {
  Neutral: 'neutral',
  Water: 'water',
  Earth: 'earth',
  Fire: 'fire',
  Wind: 'wind',
  Poison: 'poison',
  Holy: 'holy',
  Shadow: 'shadow',
  Ghost: 'ghost',
  Undead: 'undead',
} as const;
/** 由 StatusTargetElement 常數取得可用值。 */
export type StatusTargetElement = (typeof StatusTargetElement)[keyof typeof StatusTargetElement];

/** 與 `game/monsters` `MonsterRace` 結構相容的十大種族。 */
export const StatusTargetRace = {
  Formless: 'formless',
  Undead: 'undead',
  Brute: 'brute',
  Plant: 'plant',
  Insect: 'insect',
  Fish: 'fish',
  Demon: 'demon',
  Demihuman: 'demihuman',
  Angel: 'angel',
  Dragon: 'dragon',
} as const;
/** 由 StatusTargetRace 常數取得可用值。 */
export type StatusTargetRace = (typeof StatusTargetRace)[keyof typeof StatusTargetRace];

/** 與 `game/monsters` `MonsterTier` 結構相容的怪物階級。 */
export const StatusTargetTier = {
  Normal: 'normal',
  Mini: 'mini',
  Mvp: 'mvp',
} as const;
/** 由 StatusTargetTier 常數取得可用值。 */
export type StatusTargetTier = (typeof StatusTargetTier)[keyof typeof StatusTargetTier];

/** 狀態免疫的判定來源。 */
export const StatusImmunityReason = {
  StatusImmune: 'status_immune',
  Explicit: 'explicit',
  BossTier: 'boss_tier',
  Element: 'element',
  Race: 'race',
} as const;
/** 由 StatusImmunityReason 常數取得可用值。 */
export type StatusImmunityReason = (typeof StatusImmunityReason)[keyof typeof StatusImmunityReason];

/** 戰鬥拒絕套用狀態的原因。 */
export const StatusRejectionReason = {
  Disabled: 'disabled',
  DirectionNotExpanded: 'direction_not_expanded',
  Immune: 'immune',
  Resisted: 'resisted',
  ZeroDuration: 'zero_duration',
} as const;
/** 由 StatusRejectionReason 常數取得可用值。 */
export type StatusRejectionReason = (typeof StatusRejectionReason)[keyof typeof StatusRejectionReason];
