export { WorldRenderer } from './world-renderer';
export type { WorldRendererOptions } from './world-renderer';
export {
  CAMERA_LIMITS,
  clampPitch,
  clampZoom,
  rotateBy,
  wrapAngle,
  zoomBy,
} from './camera';
export type { CameraState } from './camera';
export { clampToBounds, isWalkable } from './collision';
export type { Point, WalkMask } from './collision';
export {
  CELL_SIZE,
  TOWER_THEME_GROUND_LIGHTS,
  TerrainRenderer,
  applyThemeCellsToUvs,
  interpolateTerrainHeight,
  resolveTerrainTheme,
  roToWorld,
} from './terrain';
export type { TerrainCollision, TerrainFirePoint, TerrainMetadata, TerrainOptions, TerrainThemeEntry } from './terrain';
export { decodeWallGeometry } from './wall-geometry';
export type { DecodedWallGeometry } from './wall-geometry';
export { BILLBOARD_SCALE, SpriteBillboard, createSpriteAtlasTexture, spriteFrameRect, spriteWorldSize } from './sprite-billboard';
export type { SpriteFrameRect } from './sprite-billboard';
export { paperdollFrameRect, placePaperdollBillboard } from './paperdoll-billboard';
export { SPRITE_NEAR_BIAS, placeUprightBillboard } from './sprite-billboard';
