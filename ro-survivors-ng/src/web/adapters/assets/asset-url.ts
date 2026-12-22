/**
 * 素材路徑解析、角色調色盤查詢與併發限制工具。
 * 來源：build/soul_linker-JI7_ZzFw.js（DA / zP / tJ / oJ / sJ）、
 * build/main-B5fPZH1M.js（assets/stages/*.jpg、assets/runitems/*.png）。
 */
import type { AssetManifest, CharacterGender, DyeDefinition } from './manifest.types';

export const DEFAULT_ASSET_BASE = 'assets/';

const expansionMapPaths: ReadonlyMap<string, string> = new Map([
  ['moc_pryd04', '../expansion/maps/moc_pryd04/map.json'],
  ['prt_maze02', '../expansion/maps/prt_maze02/map.json'],
  ['gef_fild10', '../expansion/maps/gef_fild10/map.json'],
  ['xmas', '../expansion/maps/xmas/map.json'],
]);
const expansionStageBannerPaths: ReadonlyMap<string, string> = new Map([
  // 1.4：迷宮與獸人村改用原作的關卡封面。
  ['maze', 'stages/labyrinth.jpg'],
  ['orc_village', 'stages/orc_village.jpg'],
  ['snow_festival', 'stages/xmas.jpg'],
  ['toy_factory', '../expansion/stages/xmas.jpg'],
  ['deep_tide_rift', 'stages/byalan.jpg'],
]);
const expansionSpriteIds = new Set([
  'isis', 'mummy', 'ancient_mummy', 'matyr', 'verit', 'minorous', 'orc_zombie',
  'cookie', 'christmas_goblin', 'myst_case', 'cruiser', 'siroma', 'gazeti', 'ice_titan',
  'baby_hatii', 'hatii', 'stormy_knight',
]);
const expansionSpriteOverrides = new Set([
  'side_winder', 'baphomet_jr', 'hunter_fly', 'killer_mantis', 'orc_baby', 'orc_archer',
]);
/** 1.4 原生怪物直接沿用原作 `assets/sprites/labyrinth/` 的圖集，不再另存一份。 */
const nativeLabyrinthSprites = new Set(['stem_worm', 'mantis']);
const expansionCardIds = new Set([4071, 4116, 4126, 4188, 4318, 4324, 4340, 4375]);

/** 取得精靈描述檔路徑。迷宮森林與獸人村的擴充精靈保留既有圖集與動作設定。 */
export function resolveManifestSpritePath(manifest: AssetManifest, spriteId: string): string | undefined {
  if (nativeLabyrinthSprites.has(spriteId)) return `sprites/labyrinth/${spriteId}.json`;
  if (expansionSpriteOverrides.has(spriteId)) return `../expansion/sprites/${spriteId}.json`;
  return manifest.sprites[spriteId]
    ?? (expansionSpriteIds.has(spriteId) ? '../expansion/sprites/' + spriteId + '.json' : undefined);
}

/** 將素材基底路徑正規化為單一結尾斜線。 */
export function normalizeAssetBase(base: string = DEFAULT_ASSET_BASE): string {
  if (!base) return DEFAULT_ASSET_BASE;
  return base.endsWith('/') ? base : `${base}/`;
}

/** 組合素材基底路徑與相對路徑，避免重複斜線。 */
export function resolveAssetUrl(relativePath: string, base: string = DEFAULT_ASSET_BASE): string {
  const cleanBase = normalizeAssetBase(base);
  const cleanPath = relativePath.replace(/^\/+/, '');
  return `${cleanBase}${cleanPath}`;
}

/** 解析非 manifest 規則路徑：關卡封面橫幅圖。 */
export function resolveStageBannerUrl(stageId: string, base: string = DEFAULT_ASSET_BASE): string {
  const expanded = expansionStageBannerPaths.get(stageId);
  return resolveAssetUrl(expanded ?? `stages/${stageId}.jpg`, base);
}

/** 解析非 manifest 規則路徑：局內道具與塔內強化圖示。 */
export function resolveRunItemIconUrl(itemId: string, base: string = DEFAULT_ASSET_BASE): string {
  return resolveAssetUrl(`runitems/${itemId}.png`, base);
}

/** 解析 manifest 中的技能／職業／狀態圖示路徑。 */
export function resolveManifestIconUrl(
  manifest: AssetManifest,
  iconId: string,
  base: string = DEFAULT_ASSET_BASE,
): string | null {
  const path = manifest.icons[iconId];
  return path ? resolveAssetUrl(path, base) : null;
}

/** 解析 manifest 中的物品小圖示路徑。 */
export function resolveManifestItemIconUrl(
  manifest: AssetManifest,
  itemId: number | string,
  base: string = DEFAULT_ASSET_BASE,
): string | null {
  const meta = manifest.items[String(itemId)];
  return meta ? resolveAssetUrl(meta.icon, base) : null;
}

/** 解析 manifest 中的物品插畫大圖路徑。 */
export function resolveManifestItemArtUrl(
  manifest: AssetManifest,
  itemId: number | string,
  base: string = DEFAULT_ASSET_BASE,
): string | null {
  const meta = manifest.items[String(itemId)];
  return meta?.art ? resolveAssetUrl(meta.art, base) : null;
}

/** 解析 manifest 中的卡片立繪路徑。 */
export function resolveManifestCardImageUrl(
  manifest: AssetManifest,
  cardId: number | string,
  base: string = DEFAULT_ASSET_BASE,
): string | null {
  const meta = manifest.cards[String(cardId)];
  if (meta) return resolveAssetUrl(meta.image, base);
  const id = Number(cardId);
  return expansionCardIds.has(id) ? resolveAssetUrl(`../expansion/cards/${id}.png`, base) : null;
}

/** 解析 manifest 中的音效路徑。 */
export function resolveManifestSoundUrl(
  manifest: Pick<AssetManifest, 'sounds'>,
  soundId: string,
  base: string = DEFAULT_ASSET_BASE,
): string | null {
  const path = manifest.sounds[soundId];
  return path ? resolveAssetUrl(path, base) : null;
}

/** 解析 manifest 中的背景音樂路徑。 */
export function resolveManifestBgmUrl(
  manifest: AssetManifest,
  bgmId: string,
  base: string = DEFAULT_ASSET_BASE,
): string | null {
  const path = manifest.bgm[bgmId];
  return path ? resolveAssetUrl(path, base) : null;
}

/** 解析 manifest 中的特效貼圖路徑。 */
export function resolveManifestFxTextureUrl(
  manifest: AssetManifest,
  fxId: string,
  base: string = DEFAULT_ASSET_BASE,
): string | null {
  const path = manifest.fxTextures[fxId];
  return path ? resolveAssetUrl(path, base) : null;
}

/** 解析地圖設定檔路徑。擴充地圖使用自身的牆面、光影及地表素材。 */
export function resolveManifestMapUrl(
  manifest: AssetManifest,
  mapId: string,
  base: string = DEFAULT_ASSET_BASE,
): string | null {
  const path = expansionMapPaths.get(mapId) ?? manifest.maps[mapId];
  return path ? resolveAssetUrl(path, base) : null;
}

/** 取得全部服裝染料定義。 */
export function getDyeDefinitions(manifest: AssetManifest): readonly DyeDefinition[] {
  return manifest.characters.dyes ?? [];
}

/** 取得創角可用的服裝調色盤列（基礎調色盤加 creation 染料）。 */
export function getCreationClothRows(
  manifest: AssetManifest,
  bodyKey: string,
  gender: CharacterGender,
): number[] {
  const baseCount = manifest.characters.bodies[bodyKey]?.[gender]?.palettes ?? 1;
  const baseRows = Array.from({ length: baseCount }, (_, index) => index);
  const creationDyes = getDyeDefinitions(manifest)
    .filter((dye) => dye.creation)
    .map((dye) => dye.row);
  return [...baseRows, ...creationDyes];
}

/** 檢查指定服裝調色盤列是否為合法的基礎色或已登錄染料。 */
export function isValidClothRow(
  manifest: AssetManifest,
  bodyKey: string,
  gender: CharacterGender,
  row: number,
): boolean {
  if (!Number.isInteger(row) || row < 0) return false;
  const baseCount = manifest.characters.bodies[bodyKey]?.[gender]?.palettes ?? 1;
  return row < baseCount || getDyeDefinitions(manifest).some((dye) => dye.row === row);
}

/** 取得指定性別可用的髮型編號清單（遞增排序）。 */
export function getHairStyleIds(manifest: AssetManifest, gender: CharacterGender): number[] {
  const heads = manifest.characters.heads[gender];
  if (!heads) return [];
  return Object.keys(heads)
    .map(Number)
    .filter((id) => Number.isFinite(id))
    .sort((left, right) => left - right);
}

/** 建立併發上限排程器，用於本機 127.0.0.1 啟動預載節流。 */
export function createConcurrencyLimiter(limit: number): <T>(task: () => Promise<T>) => Promise<T> {
  const maxConcurrent = Math.max(1, Math.floor(limit));
  let active = 0;
  const queue: Array<() => void> = [];

  /** 依加入順序補滿空出的載入名額。 */
  const next = (): void => {
    while (active < maxConcurrent && queue.length > 0) {
      const run = queue.shift();
      run?.();
    }
  };

  return <T>(task: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      /** 佔用一個名額，工作結束後無論成功或失敗都繼續排程。 */
      const execute = (): void => {
        active++;
        task().then(
          (result) => {
            active--;
            next();
            resolve(result);
          },
          (error: unknown) => {
            active--;
            next();
            reject(error);
          },
        );
      };

      if (active < maxConcurrent) {
        execute();
      } else {
        queue.push(execute);
      }
    });
}
