import type { AssetManifest, CharacterGender, PalettePartRef } from './manifest.types';
import type { PersonalCosmeticSelection } from '@game/inventory';
import { loadSpriteAsset } from './palette-swapper';
import type { SpriteAsset } from '@renderer';
import { personalCosmeticPart } from '@renderer/preview';
export { personalCosmeticOptions, personalCosmeticPart, type PersonalCosmeticOption } from '@renderer/preview';

/** 可解析原造型及額外個人素材的紙娃娃選擇。 */
interface PaperdollAppearanceLook {
  readonly gender: CharacterGender;
  readonly hair: number;
  readonly hairColor: number;
  readonly cloth: number;
  readonly personal?: PersonalCosmeticSelection;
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
