import type { BattleRenderServices } from './battle-render-services';
import { bindStagePresentation } from '../stages/registry';
import { bindBattleDamageNumbers } from '../damage-numbers/battle-damage-numbers';
import { bindBattleFalconFlights } from '../sprites/battle-falcon-flights';
import { bindMonsterGroundAura } from '../sprites/monster-ground-aura';
import { bindBattleSpriteFrame } from '../sprites/battle-sprite-frame';
import { bindMonsterHpOverlay } from '../sprites/monster-hp-overlay';
import { bindFestivalVisuals } from '../stages/festival/festival-visuals';
import { bindBattleCastVisuals } from '../effects/skills/battle-cast-visuals';
import { bindMageSkillVisuals } from '../effects/skills/mage-skill-visuals';
import { bindMapTorchVisuals } from '../stages/pyramid/map-torch-visuals';
import { bindPageDamageNumberOptions } from '../damage-numbers/page-damage-number-options';
import { bindBattleMonsterVisuals } from '../sprites/battle-monster-visuals';
import { bindBattlePlayerVisuals } from '../sprites/battle-player-visuals';
import { bindBattlePickupVisuals } from '../effects/pickups/battle-pickup-visuals';
import { bindBattleBossVisuals } from '../effects/encounters/battle-boss-visuals';
import { bindBattleSceneEffects } from './battle-scene-effects';
import { bindBattleScene } from './battle-scene';

/** 將同一組素材查詢與時間參數交給各圖層。建立場景前只組合工廠，不建立 WebGL 資源。 */
export function bindBattleRenderer(services: BattleRenderServices) {
  const stages = bindStagePresentation(services);
  const battleDamageNumbers = bindBattleDamageNumbers(services);
  const battleFalconFlights = bindBattleFalconFlights(services);
  const monsterGroundAura = bindMonsterGroundAura(services);
  const battleSpriteFrame = bindBattleSpriteFrame(services);
  const monsterHpOverlay = bindMonsterHpOverlay(services);
  const festivalVisuals = bindFestivalVisuals(services);
  const battleCastVisuals = bindBattleCastVisuals(services);
  const mageSkillVisuals = bindMageSkillVisuals(services);
  const mapTorchVisuals = bindMapTorchVisuals(services);
  const pageDamageNumberOptions = bindPageDamageNumberOptions(battleDamageNumbers);
  const battleMonsterVisuals = bindBattleMonsterVisuals(services, { ...stages, ...monsterGroundAura });
  const battlePlayerVisuals = bindBattlePlayerVisuals(services, { ...battleFalconFlights, ...battleSpriteFrame });
  const battlePickupVisuals = bindBattlePickupVisuals(services, battleSpriteFrame);
  const battleBossVisuals = bindBattleBossVisuals(festivalVisuals);
  const battleSceneEffects = bindBattleSceneEffects(services, battleBossVisuals);
  const battleScene = bindBattleScene(services, {
    ...stages,
    ...battleMonsterVisuals,
    ...battlePlayerVisuals,
    ...monsterHpOverlay,
    ...battleSpriteFrame,
    ...battleBossVisuals,
    ...battlePickupVisuals,
    ...battleSceneEffects,
    ...battleCastVisuals,
    ...mageSkillVisuals,
    ...festivalVisuals,
    ...mapTorchVisuals,
  });
  return {
    stageArt: stages.stageArt,
    BattleDamageNumbers: battleDamageNumbers.BattleDamageNumbers,
    falconFlightPose: battleFalconFlights.falconFlightPose,
    MonsterGroundAura: monsterGroundAura.MonsterGroundAura,
    compositeMonsterTint: monsterGroundAura.compositeMonsterTint,
    MonsterHpOverlay: monsterHpOverlay.MonsterHpOverlay,
    monsterHpStyle: monsterHpOverlay.monsterHpStyle,
    festivalRitualAreas: festivalVisuals.festivalRitualAreas,
    BattleCastVisuals: battleCastVisuals.BattleCastVisuals,
    MageSkillVisuals: mageSkillVisuals.MageSkillVisuals,
    mageBoltPose: mageSkillVisuals.mageBoltPose,
    mageSoulPose: mageSkillVisuals.mageSoulPose,
    MapTorchVisuals: mapTorchVisuals.MapTorchVisuals,
    pageDamageNumberOptions: pageDamageNumberOptions.pageDamageNumberOptions,
    monsterBaseTint: battleMonsterVisuals.monsterBaseTint,
    monsterFrame: battleMonsterVisuals.monsterFrame,
    monsterScale: battleMonsterVisuals.monsterScale,
    monsterSpriteTint: battleMonsterVisuals.monsterSpriteTint,
    monsterStatusVisual: battleMonsterVisuals.monsterStatusVisual,
    battlePlayerAction: battlePlayerVisuals.battlePlayerAction,
    battlePlayerDirection: battlePlayerVisuals.battlePlayerDirection,
    loadBattlePaperdollAppearance: battlePlayerVisuals.loadBattlePaperdollAppearance,
    BattlePickupVisuals: battlePickupVisuals.BattlePickupVisuals,
    pickupBeamColor: battlePickupVisuals.pickupBeamColor,
    pickupIconKey: battlePickupVisuals.pickupIconKey,
    bossZoneOpacity: battleBossVisuals.bossZoneOpacity,
    telegraphOpacity: battleBossVisuals.telegraphOpacity,
    BattleScene: battleScene.BattleScene,
  };
}
