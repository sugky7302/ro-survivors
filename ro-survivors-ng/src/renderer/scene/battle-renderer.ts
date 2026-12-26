import type { Scene, WebGLRenderer } from 'three';
import type { BattleDisplaySettings, BattleRenderServices } from './battle-render-services';
import { AssassinTalentVisuals } from '../effects/skills/assassin-talent-visuals';
import { WizardTalentVisuals } from '../effects/skills/wizard-talent-visuals';
import { GunpowderBashVisuals } from '../effects/skills/gunpowder-bash-visuals';
import { bindStagePresentation } from '../stages/registry';
import { bindBattleDamageNumbers } from '../damage-numbers/battle-damage-numbers';
import { bindBattleFalconFlights } from '../sprites/battle-falcon-flights';
import { bindMonsterGroundAura } from '../sprites/monster-ground-aura';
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
export function bindBattleRenderer(
  services: BattleRenderServices,
  readFxQuality: () => BattleDisplaySettings['fxQuality'] = () => services.DEFAULT_PREFERENCES.fxQuality,
) {
  const stages = bindStagePresentation(services);
  const battleDamageNumbers = bindBattleDamageNumbers(services);
  const battleFalconFlights = bindBattleFalconFlights(services);
  const monsterGroundAura = bindMonsterGroundAura(services);
  const monsterHpOverlay = bindMonsterHpOverlay(services);
  const festivalVisuals = bindFestivalVisuals(services);
  const battleCastVisuals = bindBattleCastVisuals(services);
  const mageSkillVisuals = bindMageSkillVisuals(services);
  const MageVisuals = mageSkillVisuals.MageSkillVisuals;
  /** 在共用的技能呈現入口接收武器接觸後交付的火圈。 */
  class BattleSkillVisuals extends MageVisuals {
    private readonly assassinTalents: AssassinTalentVisuals;
    private readonly wizardTalents: WizardTalentVisuals;
    private readonly gunpowderBash: GunpowderBashVisuals;
    private gunpowderOrigin = { x: 0, y: 0 };

    /** 與現有技能特效共用圖層及可見戰鬥時鐘。 */
    constructor(...args: ConstructorParameters<typeof MageVisuals>) {
      super(...args);
      const [group, , ground, camera] = args;
      this.assassinTalents = new AssassinTalentVisuals(group, ground, camera,
        () => readFxQuality() === 'low', () => this.fileTexture('tex_lens1'));
      this.wizardTalents = new WizardTalentVisuals(group, ground, camera, () => readFxQuality() === 'low',
        () => this.needleStrSources());
      this.gunpowderBash = new GunpowderBashVisuals(group, ground, readFxQuality, camera, () => this.fileTexture('tex_bigbang'));
    }

    /** 在試玩開戰前編譯刺客刀光及貼地痕跡的材質。 */
    override preloadAssassinTalents(renderer: WebGLRenderer, scene: Scene): Promise<void> {
      return this.assassinTalents.preload(renderer, scene);
    }

    /** 為冰牢試玩預載共享素材。 */
    override preloadIcePrison(): void {
      this.wizardTalents.preloadIcePrison();
    }

    /** 預載魔法書並提供可見地表的覆蓋高度。 */
    override preloadDoublePage(ceiling: Parameters<InstanceType<typeof MageVisuals>['preloadDoublePage']>[0]): void {
      this.wizardTalents.preloadDoublePage(ceiling);
    }

    /** 取出與本格畫面同步的巫師試玩音效。 */
    override drainWizardCues(): ReturnType<InstanceType<typeof MageVisuals>['drainWizardCues']> {
      return this.wizardTalents.drainCues();
    }

    /** 讀取正式紙娃娃正在使用的位置，讓砸擊尾跡從角色朝實際接觸點展開。 */
    override updatePlayerPoint(player: Parameters<InstanceType<typeof MageVisuals>['updatePlayerPoint']>[0]): void {
      this.gunpowderOrigin = player;
      super.updatePlayerPoint(player);
    }

    /** 火藥狂擊的落點在世界座標固定，其他技能交給原有視覺。 */
    override add(...args: Parameters<InstanceType<typeof MageVisuals>['add']>): void {
      const [event] = args;
      if (event.fx === 'fx_gunpowder_bash_ready' && event.targetX !== undefined && event.targetY !== undefined) {
        this.gunpowderBash.ready(event.x, event.y, event.targetX, event.targetY, event.durationMs ?? 0);
      } else if (event.fx === 'fx_gunpowder_bash') {
        this.gunpowderBash.add(event.x, event.y, event.radius, this.gunpowderOrigin.x, this.gunpowderOrigin.y);
      }
      else if (event.fx === 'fx_gunpowder_bash_ignite') this.gunpowderBash.ignite(event.x, event.y, event.radius);
      else if (!this.wizardTalents.add(event, args[1]) && !this.assassinTalents.add(event)) super.add(...args);
    }

    /** 暫停時沿用技能呈現時鐘，透明度即時套用。 */
    override update(dt: number, opacity: number): void {
      super.update(dt, opacity);
      this.assassinTalents.update(dt, opacity);
      this.gunpowderBash.update(dt, opacity);
      this.wizardTalents.update(dt, opacity);
    }

    /** 隨場景移除火圈及共用技能特效。 */
    override dispose(): void {
      this.assassinTalents.dispose();
      this.gunpowderBash.dispose();
      this.wizardTalents.dispose();
      super.dispose();
    }
  }
  const mapTorchVisuals = bindMapTorchVisuals(services);
  const pageDamageNumberOptions = bindPageDamageNumberOptions(battleDamageNumbers);
  const battleMonsterVisuals = bindBattleMonsterVisuals(services, { ...stages, ...monsterGroundAura });
  const battlePlayerVisuals = bindBattlePlayerVisuals(services, battleFalconFlights);
  const battlePickupVisuals = bindBattlePickupVisuals(services);
  const battleBossVisuals = bindBattleBossVisuals(festivalVisuals);
  const battleSceneEffects = bindBattleSceneEffects(services, battleBossVisuals);
  const battleScene = bindBattleScene(services, {
    ...stages,
    ...battleMonsterVisuals,
    ...battlePlayerVisuals,
    ...monsterHpOverlay,
    ...battleBossVisuals,
    ...battlePickupVisuals,
    ...battleSceneEffects,
    ...battleCastVisuals,
    ...mageSkillVisuals,
    MageSkillVisuals: BattleSkillVisuals,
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
