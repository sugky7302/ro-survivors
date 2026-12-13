import type { CharacterLook, PersonalCosmeticSelection } from '@game/presentation';

/** 按角色外觀索引取得對應素材。 */
type CharacterGender = CharacterLook['gender'];

/** 指定可換色部件的動作檔與可用調色盤數量。 */
export interface PalettePartRef {
  readonly json: string;
  readonly palettes: number;
}

/** 造型選擇欄位與本機目錄類別共用名稱。 */
export type PersonalCosmeticKind = Exclude<keyof PersonalCosmeticSelection, 'hairColor'>;

/** 一項造型及其可用體型。 */
interface PersonalCosmeticEntry {
  readonly id: string;
  readonly name: string;
  readonly parts: Readonly<Partial<Record<CharacterGender, PalettePartRef>>>;
}

/** 背飾另按穿戴職業和騎乘狀態區分圖集。 */
interface PersonalRobeEntry {
  readonly id: string;
  readonly name: string;
  readonly parts: Readonly<Partial<Record<string, PersonalCosmeticEntry['parts']>>>;
}

/** 由本機試玩伺服器選擇性掛載的圖集索引。 */
export interface PersonalCosmeticCatalog {
  readonly outfit: readonly PersonalCosmeticEntry[];
  readonly hair: readonly PersonalCosmeticEntry[];
  readonly headwear: readonly PersonalCosmeticEntry[];
  readonly robe: readonly PersonalRobeEntry[];
}

/** 描述造型染色時可選取的顏色資料。 */
export interface DyeDefinition {
  readonly id: number;
  readonly name: string;
  readonly creation?: boolean;
  readonly rgb: readonly [number, number, number];
  readonly row: number;
}

/** 描述物品圖示與展示素材的索引欄位。 */
export interface ManifestItemMeta {
  readonly name: string;
  readonly slots: number;
  readonly icon: string;
  readonly description: readonly string[];
  readonly art?: string;
}

/** 描述卡片的圖示與原圖資訊。 */
export interface ManifestCardMeta {
  readonly name: string;
  readonly image: string;
  readonly description: readonly string[];
}

/** 角色圖集索引。舊版素材總索引可能沒有獵鷹部件。 */
export interface ManifestCharactersSection {
  readonly falcon?: string;
  readonly personalCosmetics?: PersonalCosmeticCatalog;
  readonly bodies: Readonly<Record<string, Readonly<Record<CharacterGender, PalettePartRef>>>>;
  readonly heads: Readonly<Record<CharacterGender, Readonly<Record<string, PalettePartRef>>>>;
  readonly dyes?: readonly DyeDefinition[];
}

/** 按穿戴部位分組的裝備素材清單。 */
export interface ManifestEquipmentSection {
  readonly headgear: Readonly<Record<string, Readonly<Record<CharacterGender, string>>>>;
  readonly weapons: Readonly<
    Record<string, Readonly<Record<CharacterGender, Readonly<Record<string, string>>>>>
  >;
  readonly shields: Readonly<
    Record<string, Readonly<Record<CharacterGender, Readonly<Record<string, string>>>>>
  >;
  readonly dual: Readonly<
    Record<string, Readonly<Record<CharacterGender, Readonly<Record<string, string>>>>>
  >;
}

/** 主素材索引。各路徑由素材解析器套用共同根目錄。 */
export interface AssetManifest {
  readonly sprites: Readonly<Record<string, string>>;
  readonly icons: Readonly<Record<string, string>>;
  readonly sounds: Readonly<Record<string, string>>;
  readonly bgm: Readonly<Record<string, string>>;
  readonly maps: Readonly<Record<string, string>>;
  readonly characters: ManifestCharactersSection;
  readonly items: Readonly<Record<string, ManifestItemMeta>>;
  readonly cards: Readonly<Record<string, ManifestCardMeta>>;
  readonly equipment: ManifestEquipmentSection;
  readonly carts: readonly string[];
  readonly str: Readonly<Record<string, string>>;
  readonly fxTextures: Readonly<Record<string, string>>;
}
