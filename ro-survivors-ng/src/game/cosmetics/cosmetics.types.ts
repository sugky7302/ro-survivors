import type { WeaponType } from '../items/item-identifiers';
import type { COSMETIC_SLOTS } from './cosmetics.constants';

/** 可獨立設定外觀的裝備部位。 */
export type CosmeticSlot = (typeof COSMETIC_SLOTS)[number];
/** 單一角色的外觀選擇。頭飾可用零值隱藏原裝備。 */
export type WornCosmetics = Readonly<Partial<Record<CosmeticSlot, number>>>;
/** 所有角色共用已解鎖的外觀，各角色分別記錄穿戴部位。 */
export interface CosmeticCollection {
  readonly owned: readonly number[];
  readonly worn: Readonly<Record<string, WornCosmetics>>;
}

/** 外觀套用前後的裝備識別碼。裝備種類用於檢查外觀是否相容。 */
export interface CosmeticAppearance {
  readonly headTop?: number;
  readonly headMid?: number;
  readonly headLow?: number;
  readonly weapon?: number;
  readonly weaponType?: WeaponType;
  readonly shield?: number;
  readonly offhand?: number;
}
