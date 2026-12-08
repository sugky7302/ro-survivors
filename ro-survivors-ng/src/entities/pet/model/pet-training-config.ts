import type { PetId } from './pet-catalog.schema';

/** 帳號共用的訓練項目。偏好本能各僅一階。 */
export const PET_TRAINING_COST = {
  gather: [300], leash: [180, 320, 500], paws: [200, 350, 550],
  crystal: [450], gold: [450], instinct: [350],
} as const;
export const PET_SIGNATURE_COST = [250, 500] as const;

/** 共用訓練欄位。專屬技能另依寵物 ID 記錄。 */
export type PetTrainingId = keyof typeof PET_TRAINING_COST;

/** 已購買的等級。專屬技能記錄額外兩階，解鎖時自帶第一階。 */
export interface PetTraining {
  readonly shared: Partial<Record<PetTrainingId, number>>;
  readonly signatures: Partial<Record<PetId, number>>;
}

/** 管理員的一張訓練卡。 */
export type PetTrainingChoice = { readonly shared: PetTrainingId } | { readonly pet: PetId };

/** 固定基礎數值及每階增量。冷卻以秒表示。 */
export type { PetSignatureDefinition } from './pet-training.schema';

export { PetSignatureKind } from './pet-signature-kind';
