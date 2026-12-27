import { drawBattlePortrait } from '@renderer/preview';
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
  loadPaperdollBodyAndHead, loadPaperdollEquipment,
  loadSpriteAsset, resolveManifestFxTextureUrl,
  resolveHdItemIcon, resolveManifestIconUrl, resolveManifestItemIconUrl, resolveManifestMapUrl, resolveManifestSpritePath,
  sampleStrAnimation, selectEquipmentAttackAction, sharedStrLoader, strAnimationDuration,
} from '@web/adapters/assets';
import { formatTranslation } from '@web/adapters/locale';
import { formatCompactNumber } from '@web/shared/number-format';

const renderServices = {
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
  loadPaperdollBodyAndHead,
  loadPaperdollEquipment,
  loadSpriteAsset,
  resolveManifestFxTextureUrl,
  resolveHdItemIcon,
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
} satisfies Parameters<typeof bindBattleRenderer>[0];

export const {
  BattleCastVisuals, BattleDamageNumbers, BattlePickupVisuals, BattleScene, MageSkillVisuals, MapTorchVisuals,
  MonsterGroundAura, MonsterHpOverlay, battlePlayerAction, battlePlayerDirection, bossZoneOpacity,
  compositeMonsterTint, falconFlightPose, festivalRitualAreas, loadBattlePaperdollAppearance, mageBoltPose,
  mageSoulPose, monsterBaseTint, monsterFrame, monsterHpStyle, monsterScale, monsterSpriteTint,
  monsterStatusVisual, pageDamageNumberOptions, pickupBeamColor, pickupIconKey, stageArt,
  telegraphOpacity,
} = bindBattleRenderer(renderServices);

/** 建立戰鬥畫面時綁定本場偏好。畫面存續期間可即時讀到最新品質。 */
export function createBattleScene(
  readFxQuality: NonNullable<Parameters<typeof bindBattleRenderer>[1]>,
  ...args: ConstructorParameters<typeof BattleScene>
): BattleScene {
  const { BattleScene: Scene } = bindBattleRenderer(renderServices, readFxQuality);
  return new Scene(...args);
}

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

/** 產生當局紙娃娃頭像。資源失敗時交由 HUD 顯示姓名首字，呼叫端須核對場次仍然有效。 */
export async function battlePortraitUrl(...args: Parameters<typeof loadBattlePaperdollAppearance>): Promise<string> {
  try {
    const appearance = await loadBattlePaperdollAppearance(...args);
    if (!appearance) return '';
    const canvas = document.createElement('canvas');
    const density = window.devicePixelRatio > 1 ? 2 : 1;
    return drawBattlePortrait(canvas, appearance, true, density) ? canvas.toDataURL() : '';
  } catch {
    return '';
  }
}
