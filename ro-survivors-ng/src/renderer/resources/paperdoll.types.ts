import type { CharacterLook, PersonalCosmeticSelection } from '@game/presentation';
import type { SpriteAsset } from './sprite.types';

/** 記錄紙娃娃的身體索引與要合成的裝備。 */
export interface PaperdollEquipmentLook {
  readonly bodyKey: string;
  readonly gender: CharacterLook['gender'];
  readonly headTop?: number;
  readonly headMid?: number;
  readonly headLow?: number;
  readonly weapon?: number;
  readonly shield?: number;
  readonly offhand?: number;
  readonly cart?: number;
  readonly personal?: PersonalCosmeticSelection;
  /** 物品 ID 對應武器類型名稱（如 "단검"、"검"、"창"），用於雙持與同類武器備援解析。 */
  readonly weaponTypes?: Readonly<Record<string, string>>;
}

/** 保存解析完成的裝備路徑，沒有素材的部位可省略。 */
export interface PaperdollEquipmentPaths {
  readonly weapon?: string;
  readonly shield?: string;
  readonly headgear: readonly string[];
  readonly cart?: string;
  readonly personalHeadwear?: string;
  readonly robe?: string;
}

/** 已載入的裝備圖層。圖像由素材快取持有。 */
export interface PaperdollEquipmentAssets {
  readonly weapon?: SpriteAsset;
  readonly shield?: SpriteAsset;
  readonly headgear: readonly SpriteAsset[];
  readonly cart?: SpriteAsset;
  readonly robe?: SpriteAsset;
  readonly weaponType?: string;
}

/** 紙娃娃的一個繪製圖層，以角色原點及指定繪製順序合成。 */
export interface PaperdollLayer {
  readonly role: string;
  readonly asset: SpriteAsset;
  readonly entry: readonly number[];
  readonly dx: number;
  readonly dy: number;
  readonly order: number;
}
