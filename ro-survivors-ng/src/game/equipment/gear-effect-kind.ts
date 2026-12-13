/** 裝備效果的種類：傳說的小幅效果與遺物的改變玩法效果。 */
export const GearEffectKind = {
  Minor: 'minor',
  Gameplay: 'gameplay',
} as const;

/** 由常數取得可用的效果種類。 */
export type GearEffectKind = (typeof GearEffectKind)[keyof typeof GearEffectKind];
