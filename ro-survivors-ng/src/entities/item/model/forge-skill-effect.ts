/** 新制詞條或符文可提供的條件技能修飾。 */
export const ForgeSkillEffectKind = {
  Element: 'skillElement',
  ShapeDamage: 'skillShapeDamage',
  Summon: 'skillSummon',
  Healing: 'skillHealing',
  Area: 'skillArea',
  Cooldown: 'skillCooldown',
  Projectile: 'skillProjectile',
} as const;

/** 由條件技能修飾常數取得可用值。 */
export type ForgeSkillEffectKind = (typeof ForgeSkillEffectKind)[keyof typeof ForgeSkillEffectKind];

/** 調整技能時以元素、技能 ID 與形態的組合決定資格。 */
export interface ForgeSkillEffect {
  readonly stat: ForgeSkillEffectKind;
  readonly value: number;
  readonly skill?: string;
  readonly tags?: readonly string[];
  /** 此配方的效果要求技能具有可調半徑。 */
  readonly requiresRadius?: true;
}

/** 檢查修飾種類，以便從一般詞條分流。 */
export function isForgeSkillEffectKind(value: unknown): value is ForgeSkillEffectKind {
  return (Object.values(ForgeSkillEffectKind) as readonly unknown[]).includes(value);
}
