import rewards from './data/promotion-trial.data.json';
import { equipmentNameKey } from '../equipment/equipment-text-keys';

/** 後備盾牌與材料沿用存檔中的物品識別碼。 */
export const PROMOTION_TRIAL_REWARDS = rewards;

/** 轉職預覽與結算使用相同的材料識別碼和名稱鍵。 */
export const PROMOTION_TRIAL_MATERIAL = {
  itemId: PROMOTION_TRIAL_REWARDS.materialId,
  nameKey: equipmentNameKey(PROMOTION_TRIAL_REWARDS.materialId),
} as const;
