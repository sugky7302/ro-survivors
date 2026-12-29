import { hasCounterKick } from '../../skills/job-skill-pool.catalog';
import { MVP_SKILL_SCALES } from '../../combat/boss-multipliers';
import type { RunSnapshotV1 } from '../../saves/run-session';
import type { LocalTowerReplay } from '../endless-tower/tower.types';

import { createLcg as createBattleReplayRng } from '@engine';
import type { WalkGrid } from '@engine';
import type { BattleInitConfig } from '../../runtime/battle-init';
import type { BattleMapBounds } from '../../runtime/battle-input';
import type { StoryController } from '../../story/story-runtime';

/** 依新局、續玩或重播選用規則。缺省的舊旗標保持舊行為。 */
export function arenaVersionRules(replay?: LocalTowerReplay, snapshot?: RunSnapshotV1) {
  const source = replay ?? snapshot;
  return {
    // 新局怪物種類依波次由弱到強；舊續玩與舊重播保留整關混合池。
    stageMixPoolRules: !!source && source.stageMixPoolRules === 1,
    nativeEncounterRules: !source || source.nativeEncounterRules === 1,
    kaahiPostHitHealRules: !source || source.kaahiPostHitHealRules === 1,
    monsterScalingRules: !source || source.monsterScalingRules === 1,
    stageRampRules: !source || source.stageRampRules === 1,
    projectileTargetsRules: !source || source.projectileTargetsRules === 1,
    multiTargetRules: !source || source.multiTargetRules === 1,
    skillAtomsRules: source ? source.skillAtomsRules ?? false : true,
  };
}

/** 宿主在地形就緒後提供座標查詢、局別規則及重播來源。 */
export interface ExpeditionOptions {
  readonly seed: number;
  readonly rules: ReturnType<typeof arenaVersionRules>;
  readonly debugEvents: boolean;
  readonly story?: StoryController;
  readonly fieldBounds?: BattleMapBounds;
  readonly replay?: LocalTowerReplay;
  readonly walkGrid: WalkGrid | null;
  readonly isWalkable: (x: number, y: number) => boolean;
}

/** 為首次進入與重播跳轉建立模擬設定。碰撞查詢由當前場景供應。 */
export function expeditionConfigs(
  config: BattleInitConfig,
  options: ExpeditionOptions,
): { readonly base: BattleInitConfig; readonly initial: BattleInitConfig } {
  const { seed, rules, debugEvents, story, fieldBounds, replay, walkGrid, isWalkable } = options;
  const { stageId, expandedContent } = config;
  const { stageMixPoolRules, stageRampRules, projectileTargetsRules, multiTargetRules, skillAtomsRules } = rules;
  const walkCells = walkGrid ? {
    cellSize: walkGrid.cellSize, originX: walkGrid.originX, originY: walkGrid.originY,
  } : undefined;
  const baseInit: BattleInitConfig = story ? {
    ...config, expandedContent, seed, storyController: story, mapBounds: {
      width: story.width, height: story.height, spawnX: story.spawn.x, spawnY: story.spawn.y,
      isWalkable,
      walkCells,
      walkGrid: walkGrid ?? undefined,
    },
  } : replay ? {
    ...config,
    expandedContent,
    towerStartFloor: replay.startFloor,
    fieldDiscoveryRules: undefined,
    towerMaxFloor: replay.maxFloor,
    seed: replay.seed,
    rng: createBattleReplayRng(replay.seed),
    overflowRules: replay.overflowRules === 1,
    skillPoolRules: replay.skillPoolRules === 1,
    earlyExpRules: replay.earlyExpRules === 1,
    damagePotionRules: replay.damagePotionRules === 1,
    chestRerollRules: replay.chestRerollRules === 1,
    bossLootRules: replay.bossLootRules === 1,
    standaloneBalanceRules: replay.standaloneBalanceRules === 1,
    combatBalanceRules: replay.combatBalanceRules === 1,
    expansionGearRules: replay.expansionGearRules === 1,
    affixPoolRules: replay.affixPoolRules === 1 || replay.affixPoolRules === 2 ? replay.affixPoolRules : false,
    affixTierRules: replay.affixTierRules === 1,
    gearEffectRules: replay.gearEffectRules ?? false,
    skillLevelAffixRules: replay.skillLevelAffixRules === 1,
    affixLoadout: replay.affixLoadout,
    zeroDamageSkillRules: replay.zeroDamageSkillRules === 1,
    deadTargetMultiHitRules: replay.deadTargetMultiHitRules === 1,
    meatPickupRules: replay.meatPickupRules === 1,
  } : stageId === 'endless' ? {
    ...config,
    expandedContent,
    seed,
    rng: createBattleReplayRng(seed),
  } : fieldBounds ? {
    ...config,
    expandedContent,
    seed,
    mapBounds: fieldBounds,
  } : {
    ...config,
    expandedContent,
    seed,
  };
  const route = {
    starSkillRules: replay ? replay.starSkillRules === 1 :
      (config.character.promotion ?? config.character.job) === 'star_gladiator',
    dodgeCounterRules: replay ? replay.dodgeCounterRules === 1 : hasCounterKick(config.character.job),
    mvpSkillRules: replay ? replay.mvpSkillRules === 1 :
      Object.hasOwn(MVP_SKILL_SCALES, config.character.promotion ?? config.character.job),
    officialTalents: replay ? replay.officialTalents === 1 ? true as const : undefined : config.officialTalents,
    talentGrowthRules: !replay || replay.talentGrowthRules === 1,
    monsterDefenseRules: !replay || replay.monsterDefenseRules === 1,
    phasedSkills: !replay || replay.phasedSkills === 1,
    ...(stageId === 'prontera' && !story && !replay && !config.training && !config.isStory && { firstExpedition: true }),
  };
  const base = {
    ...baseInit, ...rules, ...route,
    ...(debugEvents && { debugEvents: true }),
  };
  // 首播與倒轉必須使用相同的錄製版本。舊錄製缺少的怪物規則不可套用新局預設值。
  const initial: BattleInitConfig = replay ? base : {
    ...baseInit, ...route, stageMixPoolRules, stageRampRules, projectileTargetsRules, multiTargetRules, skillAtomsRules,
    kaahiPostHitHealRules: rules.kaahiPostHitHealRules,
    ...(debugEvents && { debugEvents: true }),
  };
  return { base, initial };
}
