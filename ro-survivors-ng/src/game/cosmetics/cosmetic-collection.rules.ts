import type { CosmeticCollection, WornCosmetics } from './cosmetics.types';

/** 讀取外觀收藏的基本結構。實際穿戴時再檢查所有權與部位。 */
export function parseCosmeticCollection(value: unknown): CosmeticCollection {
  if (!value || typeof value !== 'object') return { owned: [], worn: {} };
  const owned =
    'owned' in value && Array.isArray(value.owned)
      ? value.owned.filter((id): id is number => Number.isSafeInteger(id) && id > 0)
      : [];
  const worn =
    'worn' in value && value.worn && typeof value.worn === 'object' && !Array.isArray(value.worn)
      ? Object.fromEntries(
          Object.entries(value.worn).filter(
            (entry): entry is [string, WornCosmetics] =>
              !!entry[1] && typeof entry[1] === 'object' && !Array.isArray(entry[1]),
          ),
        )
      : {};
  return { owned, worn };
}
