import { bindBattleRenderer } from '@renderer';
import { BattlePhase, BattlePickupKind } from '@game';
import {
  CALLIGRAPHY, ELEMENT_BOLT_FLIGHT_MS, FALCON_RETURN_MS, LIGHTNING_STR_START_MS,
  MONSTER_ATTACK_ANIMATION_MS, MONSTER_HURT_ANIMATION_MS, PYRAMID_BOSS_IMPACT_SPRITE,
  SOUL_STRIKE_FLIGHT_MS, bossAttackLabelKey, bossPath, gemIconForValue,
} from '@game/stages';
import { getRarityByIndex } from '@web/shared/rarity';
import { JEWEL_COLOR_META } from '@game/items';
import { MonsterTier, getMonster } from '@game/monsters';
import { DEFAULT_PREFERENCES } from '@web/adapters/player-settings';
import {
  PAPERDOLL_CAST_CYCLE_MS, PAPERDOLL_WALK_CYCLE_MS, PaperdollAnimationClock, composePaperdollLayers,
  getSpriteFrameEntry, hasPaperdollCombatMotion, loadPaperdollBodyAndHead, loadPaperdollEquipment,
  loadSpriteAsset, paperdollAnimationFrame, paperdollDirection, resolveManifestFxTextureUrl,
  resolveManifestIconUrl, resolveManifestItemIconUrl, resolveManifestMapUrl, resolveManifestSpritePath,
  sampleStrAnimation, selectEquipmentAttackAction, sharedStrLoader, strAnimationDuration,
} from '@web/adapters/assets';
import { formatTranslation } from '@web/adapters/locale';
import { formatCompactNumber } from '@web/shared/number-format';

export const {
  BattleCastVisuals, BattleDamageNumbers, BattlePickupVisuals, BattleScene, MageSkillVisuals, MapTorchVisuals,
  MonsterGroundAura, MonsterHpOverlay, battlePlayerAction, battlePlayerDirection, bossZoneOpacity,
  compositeMonsterTint, falconFlightPose, festivalRitualAreas, loadBattlePaperdollAppearance, mageBoltPose,
  mageSoulPose, monsterBaseTint, monsterFrame, monsterHpStyle, monsterScale, monsterSpriteTint,
  monsterStatusVisual, pageDamageNumberOptions, pickupBeamColor, pickupIconKey, stageArt,
  telegraphOpacity,
} = bindBattleRenderer({

  BattlePhase,
  BattlePickupKind,
  CALLIGRAPHY,
  ELEMENT_BOLT_FLIGHT_MS,
  FALCON_RETURN_MS,
  LIGHTNING_STR_START_MS,
  MONSTER_ATTACK_ANIMATION_MS,
  MONSTER_HURT_ANIMATION_MS,
  PYRAMID_BOSS_IMPACT_SPRITE,
  SOUL_STRIKE_FLIGHT_MS,
  bossAttackLabelKey,
  bossPath,
  gemIconForValue,
  getRarityByIndex,
  JEWEL_COLOR_META,
  MonsterTier,
  getMonster,
  DEFAULT_PREFERENCES,
  PAPERDOLL_CAST_CYCLE_MS,
  PAPERDOLL_WALK_CYCLE_MS,
  PaperdollAnimationClock,
  composePaperdollLayers,
  getSpriteFrameEntry,
  hasPaperdollCombatMotion,
  loadPaperdollBodyAndHead,
  loadPaperdollEquipment,
  loadSpriteAsset,
  paperdollAnimationFrame,
  paperdollDirection,
  resolveManifestFxTextureUrl,
  resolveManifestIconUrl,
  resolveManifestItemIconUrl,
  resolveManifestMapUrl,
  resolveManifestSpritePath,
  sampleStrAnimation,
  selectEquipmentAttackAction,
  sharedStrLoader,
  strAnimationDuration,
  formatTranslation,
  formatCompactNumber,
});

/** 由戰場宿主綁定素材後建立的詠唱圖層。 */
export type BattleCastVisuals = InstanceType<typeof BattleCastVisuals>;

/** 由戰場宿主綁定素材後建立的浮字圖層。 */
export type BattleDamageNumbers = InstanceType<typeof BattleDamageNumbers>;

/** 由戰場宿主綁定素材後建立的拾取物圖層。 */
export type BattlePickupVisuals = InstanceType<typeof BattlePickupVisuals>;

/** 由戰場宿主綁定素材後建立的單局場景。 */
export type BattleScene = InstanceType<typeof BattleScene>;

/** 由戰場宿主綁定素材後建立的技能特效。 */
export type MageSkillVisuals = InstanceType<typeof MageSkillVisuals>;

/** 由戰場宿主綁定素材後建立的火把圖層。 */
export type MapTorchVisuals = InstanceType<typeof MapTorchVisuals>;

/** 由戰場宿主綁定素材後建立的怪物光暈。 */
export type MonsterGroundAura = NonNullable<ReturnType<typeof MonsterGroundAura.attach>>;

/** 由戰場宿主綁定素材後建立的怪物血條。 */
export type MonsterHpOverlay = InstanceType<typeof MonsterHpOverlay>;
