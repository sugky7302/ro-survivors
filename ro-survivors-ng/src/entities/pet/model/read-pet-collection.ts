import type { PetCollection, PetEntry } from './pet';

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
    pets: Object.fromEntries(
      Object.entries(value.pets).filter((entry): entry is [string, PetEntry] =>
        Number.isFinite(entry[1]?.intimacy),
      ),
    ),
  };
}
