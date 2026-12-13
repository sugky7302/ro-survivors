export const PromotionTrialReward = {
  Material: 'material',
  Gear: 'gear',
} as const;

/** 玩家在完成試煉後選擇的獎勵。 */
export type PromotionTrialReward = (typeof PromotionTrialReward)[keyof typeof PromotionTrialReward];
