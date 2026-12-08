import mapData from '../data/maps.data.json';
import type { MapDef } from './maps.schema';

const MAPS: readonly MapDef[] = mapData.maps;

/** 依 id 查詢地圖。 */
export function getMap(id: string): MapDef | undefined {
  return MAPS.find((map) => map.id === id);
}

/** 地圖資源目錄根。素材經 `game-assets` 符號連結提供。 */
export function mapBaseUrl(id: string): string {
  return `assets/maps/${id}`;
}

/** 地圖中繼資料檔 URL。 */
export function mapManifestUrl(id: string): string {
  return `${mapBaseUrl(id)}/map.json`;
}

/** 小地圖 URL。 */
export function mapMinimapUrl(id: string): string {
  return `${mapBaseUrl(id)}/minimap.png`;
}

/** 可行走遮罩 URL。 */
export function mapCollisionUrl(id: string): string {
  const map = getMap(id);
  return `${mapBaseUrl(id)}/${map?.collision.file ?? 'walk.bin'}`;
}

/** 高度資料 URL。 */
export function mapAltitudeUrl(id: string): string {
  const map = getMap(id);
  return `${mapBaseUrl(id)}/${map?.altitude.file ?? 'altitude.bin'}`;
}

/** 無盡塔樓層主題的地板格資料 URL。 */
export function mapThemeCellsUrl(id: string, themeId: string): string {
  const map = getMap(id);
  const theme = map?.themes?.find((t) => t.id === themeId);
  return `${mapBaseUrl(id)}/${theme?.cells ?? `cells_${themeId}.bin`}`;
}
