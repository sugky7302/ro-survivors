/** 戰鬥專屬技能分派所用的有限效果種類。 */
export const PetSignatureKind = {
  Heal: 'heal',
  Damage: 'damage',
  Slow: 'slow',
  Shield: 'shield',
  Speed: 'speed',
} as const;
/** 由 PetSignatureKind 常數取得可用值。 */
export type PetSignatureKind = (typeof PetSignatureKind)[keyof typeof PetSignatureKind];
