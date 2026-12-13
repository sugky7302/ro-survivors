import type { AssetManifest, PalettePartRef, PersonalCosmeticKind } from './manifest.types';
import type { CharacterLook } from '@game/presentation';

/** 具備目前角色體型與職業圖集的選項。 */
export interface PersonalCosmeticOption {
  readonly id: string;
  readonly name: string;
  readonly part: PalettePartRef;
}

/** 過濾不相符的體型和職業。使用者可在選單中直接預覽這些選項。 */
export function personalCosmeticOptions(
  manifest: AssetManifest, kind: PersonalCosmeticKind, gender: CharacterLook['gender'], bodyKey: string,
): readonly PersonalCosmeticOption[] {
  const catalog = manifest.characters.personalCosmetics;
  if (!catalog) return [];
  if (kind === 'robe') {
    return catalog.robe.flatMap(({ id, name, parts }) => {
      const part = parts[bodyKey]?.[gender];
      return part ? [{ id, name, part }] : [];
    });
  }
  if (kind === 'outfit' && bodyKey.endsWith('_peco')) return [];
  return catalog[kind].flatMap(({ id, name, parts }) => {
    const part = parts[gender];
    return part ? [{ id, name, part }] : [];
  });
}

/** 取出目前體型所選的圖集。模型變更後找不到相符圖集時使用基礎外觀。 */
export function personalCosmeticPart(
  manifest: AssetManifest,
  kind: PersonalCosmeticKind,
  gender: CharacterLook['gender'],
  bodyKey: string,
  id: string | undefined,
): PalettePartRef | undefined {
  if (!id) return undefined;
  return personalCosmeticOptions(manifest, kind, gender, bodyKey).find((entry) => entry.id === id)?.part;
}
