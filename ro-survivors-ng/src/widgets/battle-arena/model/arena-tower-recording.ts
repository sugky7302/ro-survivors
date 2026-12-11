import { BOSS_TREE_RULES, type RunSnapshotV1 } from '@entities/run-session';
import type { LocalTowerReplay, TowerReplayInputRun, TowerReplayPick } from '@entities/tower';

import type { BattleInitConfig, BattleState, BattleSummary } from './battle-state';

/** 目前場次的塔樓錄製輸入，交給結算時建立本機重播。 */
interface TowerRecording {
  readonly seed: number;
  readonly startedAt: number;
  readonly totalTicks: number;
  readonly runs: readonly TowerReplayInputRun[];
  readonly picks: readonly TowerReplayPick[];
  readonly tickRate: LocalTowerReplay['tickRate'];
}

/** 使用入場配裝、本局規則與結算結果建立可持久化的重播。 */
export function buildArenaTowerReplay(
  config: BattleInitConfig,
  state: BattleState,
  endless: NonNullable<BattleSummary['endless']>,
  recording: TowerRecording,
  captureAffixes: () => RunSnapshotV1['affixLoadout'],
): LocalTowerReplay {
  const { character } = config;
  const equippedItemIds = Object.values(character.equipped)
    .map((uid) => config.stash.inventory.find((g) => g.uid === uid)?.itemId)
    .filter((id): id is number => typeof id === 'number');
  return {
    id: `${recording.startedAt.toString(36)}-${recording.seed.toString(36)}`,
    characterId: character.id,
    characterName: character.name,
    job: character.job,
    ...(character.promotion ? { promotion: character.promotion } : {}),
    startedAt: recording.startedAt,
    startFloor: endless.startFloor,
    maxFloor: config.towerMaxFloor ?? endless.startFloor,
    floorReached: Math.max(endless.highestClearedFloor, endless.startFloor),
    score: endless.score,
    seed: recording.seed,
    tickRate: recording.tickRate,
    bossTreeRules: BOSS_TREE_RULES,
    ...(state.overflowRules && { overflowRules: 1 as const }),
    ...(state.skillPoolRules && { skillPoolRules: 1 as const }),
    ...(state.earlyExpRules && { earlyExpRules: 1 as const }),
    ...(state.stageMixPoolRules && { stageMixPoolRules: 1 as const }),
    ...(state.nativeEncounterRules && { nativeEncounterRules: 1 as const }),
    ...(state.monsterScalingRules && { monsterScalingRules: 1 as const }),
    ...(state.projectileTargetsRules && { projectileTargetsRules: 1 as const }),
    ...(state.multiTargetRules && { multiTargetRules: 1 as const }),
    ...(state.skillAtomsRules && { skillAtomsRules: state.skillAtomsRules }),
    ...(state.stageRampRules && { stageRampRules: 1 as const }),
    ...(state.damagePotionRules && { damagePotionRules: 1 as const }),
    ...(state.chestRerollRules && { chestRerollRules: 1 as const }),
    ...(state.deityCombatRules && { deityCombatRules: 1 as const }),
    ...(state.bossLootRules && { bossLootRules: 1 as const }),
    ...(state.standaloneBalanceRules && { standaloneBalanceRules: 1 as const }),
    ...(state.expansionGearRules && { expansionGearRules: 1 as const }),
    ...(state.affixTierRules && { affixTierRules: 1 as const }),
    ...(state.gearEffectRules && { gearEffectRules: state.gearEffectRules }),
    ...(state.skillLevelAffixRules && { skillLevelAffixRules: 1 as const }),
    ...(state.affixPoolRules && {
      affixPoolRules: state.affixPoolRules,
      affixLoadout: captureAffixes(),
    }),
    ...(state.zeroDamageSkillRules && { zeroDamageSkillRules: 1 as const }),
    ...(state.deadTargetMultiHitRules && { deadTargetMultiHitRules: 1 as const }),
    ...(state.meatPickupRules && { meatPickupRules: 1 as const }),
    ...(state.relicRuneRules && { relicRuneRules: 1 as const }),
    totalTicks: recording.totalTicks,
    runs: [...recording.runs],
    picks: [...recording.picks],
    build: {
      level: character.level,
      jobLevel: character.jobLevel,
      stats: { ...character.stats },
      talents: { ...character.talents },
      skills: state.player.skills.filter((s) => !s.isBasic).map((s) => s.id) ?? [],
      towerUps: { ...(config.towerProgress?.ups ?? {}) },
      equippedItemIds,
    },
  };
}
