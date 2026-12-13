/**
 * shared/lib/assets 公開 API。
 * 提供 manifest 載入、路徑解析、256 色調色盤精靈、紙娃娃合成與 STR 特效動畫。
 */
export { CharacterGender } from './manifest.types';
export type {
  AssetManifest,
  DyeDefinition,
  ManifestCardMeta,
  ManifestCharactersSection,
  ManifestEquipmentSection,
  ManifestItemMeta,
  PalettePartRef,
  PersonalCosmeticCatalog,
} from './manifest.types';

export {
  DEFAULT_ASSET_BASE,
  createConcurrencyLimiter,
  getCreationClothRows,
  getDyeDefinitions,
  getHairStyleIds,
  isValidClothRow,
  normalizeAssetBase,
  resolveAssetUrl,
  resolveManifestBgmUrl,
  resolveManifestCardImageUrl,
  resolveManifestFxTextureUrl,
  resolveManifestIconUrl,
  resolveManifestItemArtUrl,
  resolveManifestItemIconUrl,
  resolveManifestMapUrl,
  resolveManifestSpritePath,
  resolveManifestSoundUrl,
  resolveRunItemIconUrl,
  resolveStageBannerUrl,
} from './asset-url';

export {
  AssetManifestService,
  fetchAssetManifest,
  fetchPersonalCosmeticCatalog,
  isAssetManifest,
  isPersonalCosmeticCatalog,
  resolveStartupConcurrency,
  runStartupPreload,
  type FetchLike,
  type LoadManifestOptions,
} from './manifest-loader';

export {
  SpriteAssetLoader,
  applyPaletteRow,
  clampPaletteRow,
  loadSpriteAsset,
  sharedSpriteLoader,
  type SpriteActionData,
  type SpriteAsset,
  type SpriteData,
  type SpriteFrameEntry,
} from '@web/adapters/assets';

export {
  composePaperdollLayers,
  getSpriteFrameEntry,
  loadPaperdollEquipment,
  measurePaperdollBounds,
  resolveEquipmentPartPath,
  resolveEquipmentSpritePaths,
  selectEquipmentAttackAction,
  type PaperdollEquipmentAssets,
  type PaperdollEquipmentLook,
  type PaperdollEquipmentPaths,
  type PaperdollLayer,
} from '@web/adapters/assets';

export {
  StrAssetLoader,
  sampleStrAnimation,
  sampleStrLayer,
  sharedStrLoader,
  strAnimationDuration,
  type StrAnimationAsset,
  type StrAnimationData,
  type StrEffectMetadata,
  type StrKey,
  type StrLayer,
  type StrLayerPose,
} from '@web/adapters/assets';

export {
  PAPERDOLL_CAST_CYCLE_MS, PAPERDOLL_WALK_CYCLE_MS, PaperdollAnimationClock,
  hasPaperdollCombatMotion, paperdollAnimationFrame, paperdollDirection,
} from '@web/adapters/assets';

export {
  loadPaperdollBodyAndHead, personalCosmeticOptions, personalCosmeticPart,
} from '@web/adapters/assets';
export type { PersonalCosmeticKind, PersonalCosmeticSelection } from './manifest.types';
export {
  drawCreationPreview, drawPetPreview, drawEquipmentPreview, drawSlotPreview, measurePreview,
  type MeasuredPreview, type PreviewSprite,
} from '@web/adapters/assets';
