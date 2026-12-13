import type { RunSnapshotV1 } from '../../saves/run-session';
import type { LocalTowerReplay } from '../endless-tower/tower.types';
import type { WalkGrid } from '@engine';

import type { BattleInitConfig } from '../../runtime/battle-init';
import type { BattleMapBounds } from '../../runtime/battle-input';
import { createLcg as createBattleReplayRng } from '@engine';
import type { StoryController } from '../../story/story-runtime';

/** 依新局、續玩或重播選用規則。缺省的舊旗標保持舊行為。 */
export function arenaVersionRules(replay?: LocalTowerReplay, snapshot?: RunSnapshotV1) {
  // 新局預設使用原作 mixPool（整關怪物聯集）；舊續玩與舊重播沒有旗標時沿用逐波怪物池。
  const stageMixPoolRules = replay
    ? replay.stageMixPoolRules === 1
    : snapshot ? snapshot.stageMixPoolRules === 1 : true;
  // 1.4 原作遭遇（獸人村、迷宮）；舊續玩與舊重播沒有旗標時沿用既有波次。
  const nativeEncounterRules = replay
    ? replay.nativeEncounterRules === 1
    : snapshot ? snapshot.nativeEncounterRules === 1 : true;
  // 新局套用原作怪物縮放；舊續玩與舊重播缺少旗標時沿用滿值傷害。
  const monsterScalingRules = replay
    ? replay.monsterScalingRules === 1
    : snapshot ? snapshot.monsterScalingRules === 1 : true;
  const stageRampRules = replay
    ? replay.stageRampRules === 1
    : snapshot ? snapshot.stageRampRules === 1 : true;
  // 新局：投射物目標數＝同時瞄準的不同敵人數；舊續玩與舊重播維持單一瞄準方向。
  const projectileTargetsRules = replay
    ? replay.projectileTargetsRules === 1
    : snapshot ? snapshot.projectileTargetsRules === 1 : true;
  const multiTargetRules = replay
    ? replay.multiTargetRules === 1
    : snapshot ? snapshot.multiTargetRules === 1 : true;
  const skillAtomsRules = replay
    ? replay.skillAtomsRules ?? false
    : snapshot ? snapshot.skillAtomsRules ?? false : true;
  return { stageMixPoolRules, nativeEncounterRules, monsterScalingRules, stageRampRules, projectileTargetsRules, multiTargetRules, skillAtomsRules };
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
  const { stageRampRules, projectileTargetsRules, multiTargetRules, skillAtomsRules } = rules;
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
    towerMaxFloor: replay.maxFloor,
    seed: replay.seed,
    rng: createBattleReplayRng(replay.seed),
    overflowRules: replay.overflowRules === 1,
    skillPoolRules: replay.skillPoolRules === 1,
    earlyExpRules: replay.earlyExpRules === 1,
    damagePotionRules: replay.damagePotionRules === 1,
    chestRerollRules: replay.chestRerollRules === 1,
    deityCombatRules: replay.deityCombatRules === 1,
    bossLootRules: replay.bossLootRules === 1,
    standaloneBalanceRules: replay.standaloneBalanceRules === 1,
    expansionGearRules: replay.expansionGearRules === 1,
    affixPoolRules: replay.affixPoolRules === 1 || replay.affixPoolRules === 2 ? replay.affixPoolRules : false,
    affixTierRules: replay.affixTierRules === 1,
    gearEffectRules: replay.gearEffectRules ?? false,
    skillLevelAffixRules: replay.skillLevelAffixRules === 1,
    affixLoadout: replay.affixLoadout,
    zeroDamageSkillRules: replay.zeroDamageSkillRules === 1,
    deadTargetMultiHitRules: replay.deadTargetMultiHitRules === 1,
    meatPickupRules: replay.meatPickupRules === 1,
    legacyStarTide: replay.relicRuneRules !== 1,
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
  const base = {
    ...baseInit, ...rules,
    ...(debugEvents && { debugEvents: true }),
  };
  // 首播與倒轉必須使用相同的錄製版本。舊錄製缺少的怪物規則不可套用新局預設值。
  const initial: BattleInitConfig = replay ? base : {
    ...baseInit, stageRampRules, projectileTargetsRules, multiTargetRules, skillAtomsRules,
    ...(debugEvents && { debugEvents: true }),
  };
  return { base, initial };
}
