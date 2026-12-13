export type { PersonalCosmeticSelection } from '@game';

export const CharacterGender = {
  Male: 'm',
  Female: 'f',
} as const;

/** 角色外觀索引用於選擇身體與頭部素材的代碼。 */
export type CharacterGender = (typeof CharacterGender)[keyof typeof CharacterGender];

export type {
  PalettePartRef, PersonalCosmeticKind, PersonalCosmeticCatalog, DyeDefinition, ManifestItemMeta,
  ManifestCardMeta, ManifestCharactersSection, ManifestEquipmentSection, AssetManifest,
} from '@renderer';
