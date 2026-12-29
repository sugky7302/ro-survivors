import { BOSS_TREE_RULES, type RunSnapshotV1 } from '../../saves/run-session';
import type { LocalTowerReplay, TowerReplayInputRun, TowerReplayPick } from './tower.types';

import type { BattleInitConfig } from '../../runtime/battle-init';
import type { BattleState } from '../../runtime/battle-state';
import type { BattleSummary } from '../../runtime/battle-summary';
import { appendReplayInput } from './replay.rules';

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
    ...(state.phasedSkills && { phasedSkills: state.phasedSkills }),
    ...(state.monsterDefenseRules && { monsterDefenseRules: state.monsterDefenseRules }),
    ...(state.mvpSkillRules && { mvpSkillRules: state.mvpSkillRules }),
    ...(state.kaahiPostHitHealRules && { kaahiPostHitHealRules: state.kaahiPostHitHealRules }),
    ...(state.dodgeCounterRules && { dodgeCounterRules: state.dodgeCounterRules }),
    ...(state.starSkillRules && { starSkillRules: state.starSkillRules }),
    ...(state.officialTalents && { officialTalents: state.officialTalents }),
    ...(state.talentGrowthRules && { talentGrowthRules: state.talentGrowthRules }),
    ...(state.skillAtomsRules && { skillAtomsRules: state.skillAtomsRules }),
    ...(state.stageRampRules && { stageRampRules: 1 as const }),
    ...(state.damagePotionRules && { damagePotionRules: 1 as const }),
    ...(state.chestRerollRules && { chestRerollRules: 1 as const }),
    ...(state.bossLootRules && { bossLootRules: 1 as const }),
    ...(state.standaloneBalanceRules && { standaloneBalanceRules: 1 as const }),
    ...(state.combatBalanceRules && { combatBalanceRules: 1 as const }),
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

/** 一局無盡塔的錄製器。只記錄實際推進的固定步，不把開啟選單的等待時間算進去。 */
export class TowerRecorder {
  private readonly runs: TowerReplayInputRun[] = [];
  private readonly picks: TowerReplayPick[] = [];
  private tick = 0;
  private finished = false;

  /** 使用正式入場所選的種子、建立時間及固定步頻率。 */
  constructor(
    private readonly seed: number,
    private readonly startedAt: number,
    private readonly tickRate: 30 | 60,
  ) {}

  /** 在執行模擬前合併同方向連續輸入。 */
  move(x: number, y: number): void {
    if (this.finished) return;
    appendReplayInput(this.runs, x, y);
    this.tick++;
  }

  /** 以當前錄製步標記下一次推進前的手動選擇。 */
  choose(choiceIndex: number): void {
    if (!this.finished) this.picks.push({ tick: this.tick, choiceIndex });
  }

  /** 只交付一次已結算的正式塔樓紀錄。未完成與作弊局不產生重播。 */
  finish(config: BattleInitConfig, state: BattleState, captureAffixes: () => RunSnapshotV1['affixLoadout']) {
    const { summary } = state;
    if (this.finished || !summary?.endless || summary.cheat) return;
    const replay = buildArenaTowerReplay(config, state, summary.endless, {
      seed: this.seed, startedAt: this.startedAt, totalTicks: this.tick, tickRate: this.tickRate,
      runs: this.runs, picks: this.picks,
    }, captureAffixes);
    this.finished = true;
    return replay;
  }
}
