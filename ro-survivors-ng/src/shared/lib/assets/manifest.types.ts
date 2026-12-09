/**
 * 素材總索引（assets/manifest.json）型別定義。
 * 來源：ro-survivors-frontend-2026-12-02/assets/manifest.json、
 * build/soul_linker-JI7_ZzFw.js（load / manifest.json / characters.dyes）。
 */

export type CharacterGender = 'm' | 'f';

export interface PalettePartRef {
  readonly json: string;
  readonly palettes: number;
}

export interface DyeDefinition {
  readonly id: number;
  readonly name: string;
  readonly creation?: boolean;
  readonly rgb: readonly [number, number, number];
  readonly row: number;
}

export interface ManifestItemMeta {
  readonly name: string;
  readonly slots: number;
  readonly icon: string;
  readonly description: readonly string[];
  readonly art?: string;
}

export interface ManifestCardMeta {
  readonly name: string;
  readonly image: string;
  readonly description: readonly string[];
}

/** 角色圖集索引。舊版素材總索引可能沒有獵鷹部件。 */
export interface ManifestCharactersSection {
  readonly falcon?: string;
  readonly bodies: Readonly<Record<string, Readonly<Record<CharacterGender, PalettePartRef>>>>;
  readonly heads: Readonly<Record<CharacterGender, Readonly<Record<string, PalettePartRef>>>>;
  readonly dyes?: readonly DyeDefinition[];
}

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
