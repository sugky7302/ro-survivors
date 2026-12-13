export { BattleViewport, WorldRenderer } from '@renderer';
export type { WorldRendererOptions } from '@renderer';
export {
  CAMERA_LIMITS,
  clampPitch,
  clampZoom,
  rotateBy,
  wrapAngle,
  zoomBy,
} from '@renderer';
export type { CameraState } from '@renderer';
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
} from '@renderer';
export type { TerrainCollision, TerrainFirePoint, TerrainMetadata, TerrainOptions, TerrainThemeEntry } from '@renderer';
export { decodeWallGeometry } from '@renderer';
export type { DecodedWallGeometry } from '@renderer';
export { BILLBOARD_SCALE, SpriteBillboard, createSpriteAtlasTexture, spriteFrameRect, spriteWorldSize } from '@renderer';
export type { SpriteFrameRect } from '@renderer';
export { paperdollFrameRect, placePaperdollBillboard } from '@renderer';
export { SPRITE_NEAR_BIAS, placeUprightBillboard } from '@renderer';
