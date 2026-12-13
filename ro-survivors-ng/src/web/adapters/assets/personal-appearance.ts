import type {
  AssetManifest, PalettePartRef, PersonalCosmeticKind,
} from './manifest.types';
import type { CharacterGender } from './manifest.types';
import type { PersonalCosmeticSelection } from '@game/inventory';
import { loadSpriteAsset } from './palette-swapper';
import { type SpriteAsset } from '@renderer';

/** 具備目前角色體型與職業圖集的選項。 */
export interface PersonalCosmeticOption {
  readonly id: string;
  readonly name: string;
  readonly part: PalettePartRef;
}

/** 可解析原造型及額外個人素材的紙娃娃選擇。 */
interface PaperdollAppearanceLook {
  readonly gender: CharacterGender;
  readonly hair: number;
  readonly hairColor: number;
  readonly cloth: number;
  readonly personal?: PersonalCosmeticSelection;
}

/** 過濾不相符的體型和職業。使用者可在選單中直接預覽這些選項。 */
export function personalCosmeticOptions(
  manifest: AssetManifest, kind: PersonalCosmeticKind, gender: CharacterGender, bodyKey: string,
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
  gender: CharacterGender,
  bodyKey: string,
  id: string | undefined,
): PalettePartRef | undefined {
  if (!id) return undefined;
  return personalCosmeticOptions(manifest, kind, gender, bodyKey).find((entry) => entry.id === id)?.part;
}

/** 共用預覽、廣場與戰鬥的載入方式。個人素材缺檔時回復原角色圖層。 */
export async function loadPaperdollBodyAndHead(
  manifest: AssetManifest,
  bodyKey: string,
  look: PaperdollAppearanceLook,
  loadSprite: (path: string, row: number) => Promise<SpriteAsset> = loadSpriteAsset,
): Promise<{ readonly body: SpriteAsset; readonly head?: SpriteAsset } | null> {
  const { gender, personal } = look;
  const body = manifest.characters.bodies[bodyKey]?.[gender];
  if (!body) return null;
  const head = manifest.characters.heads[gender]?.[look.hair];
  const outfit = personalCosmeticPart(manifest, 'outfit', gender, bodyKey, personal?.outfit);
  const hair = personalCosmeticPart(manifest, 'hair', gender, bodyKey, personal?.hair);

  /** 選用圖層無法取得時，回退到原角色的同一個部位。 */
  async function loadPart(
    preferred: PalettePartRef | undefined, preferredColor: number,
    original: PalettePartRef | undefined, originalColor: number,
    outfitTag?: Pick<SpriteAsset, 'personalOutfit'>,
  ): Promise<SpriteAsset | undefined> {
    const imported = preferred && await loadSprite(preferred.json, preferredColor).catch(() => undefined);
    if (imported && outfitTag) return { ...imported, ...outfitTag };
    return imported ?? (original && await loadSprite(original.json, originalColor));
  }

  const [bodyAsset, headAsset] = await Promise.all([
    loadPart(outfit, 0, body, look.cloth, { personalOutfit: true }),
    loadPart(hair, personal?.hairColor ?? 0, head, look.hairColor).catch(() => undefined),
  ]);
  return bodyAsset ? { body: bodyAsset, head: headAsset } : null;
}
