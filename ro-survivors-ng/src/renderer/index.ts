export { WorldRenderer } from './scene/world-renderer';
export type { WorldRendererOptions } from './scene/world-renderer';
export {
  CAMERA_LIMITS,
  clampPitch,
  clampZoom,
  rotateBy,
  wrapAngle,
  zoomBy,
} from './camera/camera';
export type { CameraState } from './camera/camera';
export {
  CELL_SIZE,
  TOWER_THEME_GROUND_LIGHTS,
  TerrainRenderer,
  applyThemeCellsToUvs,
  interpolateTerrainHeight,
  resolveTerrainTheme,
  roToWorld,
} from './terrain/terrain';
export type { TerrainCollision, TerrainFirePoint, TerrainMetadata, TerrainOptions, TerrainThemeEntry } from './terrain/terrain';
export { decodeWallGeometry } from './terrain/wall-geometry';
export type { DecodedWallGeometry } from './terrain/wall-geometry';
export { BILLBOARD_SCALE, SpriteBillboard, createSpriteAtlasTexture, spriteFrameRect, spriteWorldSize } from './sprites/sprite-billboard';
export type { SpriteFrameRect } from './sprites/sprite-billboard';
export { paperdollFrameRect, placePaperdollBillboard } from './sprites/paperdoll-billboard';
export { SPRITE_NEAR_BIAS, placeUprightBillboard } from './sprites/sprite-billboard';
export { BattleSpriteBatches } from './sprites/battle-sprite-batches';
export { BattleCamera, shakeOffset } from './camera/battle-camera';
export { BattleInterpolation, interpolateStoryFrame } from './scene/battle-interpolation';
export { BattleHitFeedback, criticalMonsterHitTier, hitSparkGroups, isDirectMonsterHit,
  MAX_HIT_SPARK_GROUPS_PER_FRAME, monsterHitStopMs, monsterRecoilPixels,
  type HitSpark, type MonsterHit, type MonsterImpactPose } from './effects/battle-hit-feedback';
export { BattleViewport, type ViewportFrame } from './scene/battle-viewport';
export type { ProjectedAnchor, ShakeSettings } from './camera/battle-camera';
export type * from './resources/manifest.types';
export type * from './resources/sprite.types';
export type * from './resources/paperdoll.types';
export type * from './resources/str.types';
export { bindBattleRenderer } from './scene/battle-renderer';
export type { BattleRenderServices } from './scene/battle-render-services';
export type { ProjectedDamageNumber } from './damage-numbers/battle-damage-numbers';
export {
  type DamageNumberPose, criticalNumberPose, criticalNumberStyle, damageNumberColor,
} from './damage-numbers/critical-number-style';
export { criticalNumberSymbol, paintCriticalNumberSymbol } from './damage-numbers/critical-number-glyphs';
export { DamageNumberSpritePool } from './damage-numbers/damage-number-sprite-pool';
export {
  type DamageNumberInk, type DamageNumberSurface, DamageNumberTextures,
} from './damage-numbers/damage-number-textures';
export { DamageTotalGrid, type DamageTotalPlacement } from './damage-numbers/damage-total-grid';
export { BattleHitSparks } from './effects/hit-feedback/battle-hit-sparks';
export type { MeleeContactPose } from './sprites/paperdoll-animation';
export { hasPlayerImpact, playerImpactPose } from './effects/hit-feedback/player-hit-feedback';
export { BattleCosmeticPhysics, nearbyDropSource } from './effects/pickups/battle-cosmetic-physics';
export { BattlePickupBeam } from './effects/pickups/battle-pickup-beam';
export type { BattleSceneDamageNumberOptions } from './scene/battle-scene-damage-numbers';
export { castingProgress } from './effects/skills/battle-cast-bars';
export type { StagePresentation, StageView, StageViewHost } from './stages/stage-view';
export * from './camera/plaza-camera';
export * from './camera/plaza-labels';
export { PlazaViewport, type PlazaNpcView, type ProjectedPlazaLabels } from './scene/plaza/plaza-viewport';
export type { PlazaAppearance, PlazaPlayerPose } from './scene/plaza/plaza-actors';

export { ICE_PRISON_PRESENTATION_MS, WIZARD_VISUAL_SOUNDS } from './effects/skills/wizard-talent-visuals';
