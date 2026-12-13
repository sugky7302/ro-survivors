import type { PetCollection, PetEntry } from './pet.types';
import { readPetTraining } from './pet-training.rules';

/** 讀取帳號收藏與選用的 v1 訓練紀錄。 */
export function parsePetCollection(value: unknown): PetCollection {
  if (
    !value ||
    typeof value !== 'object' ||
    !('pets' in value) ||
    !value.pets ||
    typeof value.pets !== 'object' ||
    Array.isArray(value.pets)
  ) {
    return { pets: {} };
  }
  return {
    ...('training' in value && { training: readPetTraining(value.training) }),
    pets: Object.fromEntries(
      Object.entries(value.pets).filter((entry): entry is [string, PetEntry] =>
        Number.isFinite(entry[1]?.intimacy),
      ),
    ),
  };
}
