import type { BattleSimulator } from '../battle-state';
import { skillAtomSnapshotSchema } from '../skills/skill-atom-snapshot';
import type { AtomDamageSource, SkillAtomImpactHost, SkillAtomTask, SkillProjectileSpawn } from '../skills/skill-atom-types';
import type { FalconTiming } from '../player/falcon-timing';
import { type GearInstance } from '@entities/account-stash';
import type { CheatCommand } from '@features/cheat-commands';
import { type DifficultyPace } from '@entities/difficulty';
import { MonsterTier } from '@entities/monster';
import { type IncomingDamageSource, type RunSnapshotV1 } from '@entities/run-session';
import { type AggregatedStatusModifiers, type ExpandedStatusId } from '@entities/status-effect';
import { TowerKillKind } from '@entities/tower';
import { type MutableEndlessState } from '../endless-tower';
import type { SkillHitContext, Vending, SkillPoint } from '../skills/skill-execution-host';
import { type RuntimeBattlePet } from '../player/battle-pet';
import { type PetSpeechEvent } from '../player/pet-speech';
import {
  type BattleEvent,
  type DamageNumberSeries,
  type BattleInitConfig,
  type BattleInput,
  type BattleMapBounds,
  type BattlePickerChoice,
  type BattleRunItemSlotEntry,
  type BattleRunItemSlotId,
  type BattleSkillDamageEntry,
  type BattleStatBreakdownRow,
  type PickerEffectPreview,
  type BattleState,
  type BattleSummary,
  type BattleTestMonsterSpec,
} from '../battle-state';
import { type ActiveBuffSnapshot } from '../combat/damage-pipeline';
import { type HitHookTarget, type TalentHookActionHost } from '../player/talent-hooks';
import { type SkillHitFlags } from '@entities/skill';
import { type RuntimePickup } from '../loot/loot-system';
import { type PassiveBonuses, type PassiveProgress } from '../progression/passive-upgrade';
import { type ComputedBattleStats } from '../player/player-init';
import { type RuntimeSkillSlot, type SkillExecutionHost, type SkillTargetRef, skillTooltipStats } from '../skills/skill-executor';
import { type AttackSpeedRow } from '../combat/attack-speed';
import { type RuntimeMonster } from '../spawning/wave-spawner';
import { type ProjectileCarry, type RuntimeProjectile, type RuntimeZone, type ActiveVending, type RuntimeRunItemSlots, type RuntimeRunItemSlot } from './battle-runtime-state';
import type { BattleRuntimeState } from './battle-runtime-state';

/** 場景內部的模擬操作。各子系統只取用其更新所需的操作。 */
interface BattleSimulationOperations extends BattleSimulator {
  readonly atomHost: SkillAtomImpactHost;
  emitShake(durationMs: number, magnitude: number): void;
  applyPickerSelection(index: number): void;
  openNextBankedReward(): void;
  resolveAutomaticPicker(): void;
  finishSkillDeityPicker(): void;
  playWeddingOrcCue(orc: RuntimeMonster): void;
  rollGear(uid: string, itemId: number, quality: number, fixedQuality?: boolean): GearInstance;
  spawnCheatMonster(id: string, count: number, variant?: 'elite' | 'boss'): void;
  captureSkillAtoms(bosses: readonly RuntimeMonster[], pickups: readonly RuntimePickup[], force?: boolean): RunSnapshotV1['skillAtomState'];
  restoreSkillAtoms(saved: import('zod').infer<typeof skillAtomSnapshotSchema>): void;
  restorePassivePickerChoice(choice: BattlePickerChoice): BattlePickerChoice;
  capturePyramidCombat(monster: RuntimeMonster): unknown;
  restorePyramidCombat(monster: RuntimeMonster, raw: unknown, tree?: unknown): void;
  capturePyramidModifiers(): RunSnapshotV1['pyramidModifiers'];
  restorePyramidModifiers(snapshot: RunSnapshotV1, reachable: BattleMapBounds['isWalkable'], haveSavedShamans?: boolean): void;
  isBankMode(): boolean;
  calculateStats(passives?: Readonly<Record<string, PassiveProgress>>, slots?: RuntimeRunItemSlots): ComputedBattleStats;
  recomputeStats(initial: boolean): void;
  getBuffSnapshot(): ActiveBuffSnapshot;
  addOrRefreshBuff(id: string, value: number, durationMs: number, stacks?: number): void;
  tickBuffs(dtMs: number): void;
  flushScheduledActions(dtMs: number): void;
  updatePlayerMovement(dtSec: number, input: BattleInput, buffs: ActiveBuffSnapshot, statusMods?: AggregatedStatusModifiers): void;
  resolvePlayerPosition(x: number, y: number, slide?: boolean): void;
  updatePlayerRegen(dtSec: number, buffs: ActiveBuffSnapshot, statusMods?: AggregatedStatusModifiers): void;
  damageSkillAtomArea(source: AtomDamageSource, x: number, y: number, radius: number, options: Parameters<SkillAtomImpactHost['damageArea']>[4]): void;
  findSkillEnemyById(id: number): SkillTargetRef | null;
  releaseBoltDamage(monster: RuntimeMonster, amount: number): void;
  dealSkillDamage(params: Parameters<SkillExecutionHost['dealDirectDamage']>[0]): void;
  spawnSkillProjectile(p: SkillProjectileSpawn): void;
  emitSkillFx(x: number, y: number, radius: number, fx: string, durationMs: number | undefined, target?: SkillPoint): void;
  buildSkillHost(buffs: ActiveBuffSnapshot): SkillExecutionHost;
  advanceDeityDash(dtSec: number): void;
  isInsideYggdrasil(): boolean;
  updateDeityObjects(): void;
  burstBastion(): void;
  freeDeityCast(skillId: string): void;
  arcanePull(origin: SkillPoint, radius: number, mark: number, power: number): void;
  burstElementalConvergence(center: SkillPoint, power: number): void;
  startVending(skill: Vending): void;
  updateVending(): void;
  advanceVending(vending: ActiveVending): boolean;
  refreshVendingTargets({ skill, targets }: ActiveVending): void;
  vendingMeleeHit(): void;
  fireVendingCapsules(vending: ActiveVending, isBoss: boolean): void;
  applyDeityStatus(targetId: number, skillId: string, flags: SkillHitFlags, x: number, y: number): void;
  stepBehind(target: SkillTargetRef): { x: number; y: number };
  chainProvoked(radius: number, durationMs: number): void;
  castFrostDiverBolt(targetId: number): void;
  toSkillTargetRef(m: RuntimeMonster): SkillTargetRef;
  toHitHookTarget(m: RuntimeMonster): HitHookTarget;
  launchFalcon(target: Pick<SkillTargetRef, 'id' | 'x' | 'y'>, timing: FalconTiming): void;
  buildTalentHookHost(buffs: ActiveBuffSnapshot): TalentHookActionHost;
  spendBuff(id: string): boolean;
  applyMonsterBurn(targetId: number, total: number, secs: number, skillId: string): void;
  applyMonsterPoison(targetId: number, dps: number, secs: number, skillId: string): void;
  applyMonsterSlow(targetId: number, factor: number, secs: number): void;
  applyMonsterStun(targetId: number, secs: number): void;
  applyMonsterMark(targetId: number, value: number, secs: number, isDetecting?: boolean): void;
  applyMonsterSignum(targetId: number, value: number, secs: number, burst: number): void;
  applyMonsterVendMark(targetId: number, secs: number): void;
  spawnFieldZone(x: number, y: number, radius: number, durationMs: number, tickMs: number, rawDmg: number, skillId: string): void;
  reduceSkillCooldown(skillId: string, factorOrMaxSec: number, isMaxSec: boolean): void;
  triggerFreeSkillCast(skillId: string, _damageMult: number): void;
  addMonster(monster: RuntimeMonster): void;
  removeDeadMonsters(): void;
  findNearestEnemy(maxRange: number): SkillTargetRef | null;
  findNearestEnemies(count: number, maxRange: number): SkillTargetRef[];
  findSkillCandidates(maxRange: number): Array<{ monster: RuntimeMonster; distanceSq: number }>;
  findEnemiesInRadius(x: number, y: number, radius: number, order?: 'priority'): SkillTargetRef[];
  findRandomEnemies(count: number, maxRange: number): SkillTargetRef[];
  canTargetMonster(monster: RuntimeMonster): boolean;
  spawnEncounterMinion(defId: string, point: { readonly x: number; readonly y: number }, quiet?: boolean): RuntimeMonster | undefined;
  spawnMonsterMinion(defId: string, x: number, y: number, hpMult: number, quiet?: boolean): RuntimeMonster | undefined;
  spawnBossMinion(defId: string, x: number, y: number, sourceTier: MonsterTier, summonerId?: number): boolean;
  updateMonsterBehaviors(): void;
  applyZeroDamageHit(monster: RuntimeMonster, params: { readonly skillId: string; readonly element: string; readonly part?: string; readonly feedbackDelayMs?: number; readonly skillAtom?: true; readonly hitFlags?: SkillHitFlags; readonly fromX: number; readonly fromY: number }): void;
  damageMonsterWithPipeline(params: { readonly monster: RuntimeMonster; readonly rawDamage: number; readonly skillId: string; readonly part?: string; /** 傷害事件與統計的分項，命中鉤子仍使用 part。 */ readonly damagePart?: string; readonly numberSeries?: DamageNumberSeries; readonly feedbackDelayMs?: number; readonly skillAtom?: true; readonly hitContext?: SkillHitContext; readonly autoCast?: boolean; readonly isBasic: boolean; readonly element: string; readonly hitFlags?: SkillHitFlags; readonly fromX: number; readonly fromY: number; }): void;
  isRunSkillAllowed(id: string): boolean;
  restoreSightrasherCast(slot: RuntimeSkillSlot, value: unknown): void;
  applyEndowSplash(target: RuntimeMonster, baseDamage: number): void;
  dischargeSwordDance(target: RuntimeMonster, damage: number, rank: number): void;
  emitHitFeedback(fn: () => void, delayMs?: number): void;
  emitSkillHitSound(event: Extract<SkillAtomTask, { kind: 'playSound' }>['event'], skillId: string, delayMs?: number, skillAtom?: true): void;
  presentMonsterHit(monster: RuntimeMonster | undefined, event: Extract<BattleEvent, { type: 'damage' }>, hurtSound?: string): void;
  applyRawDamageToMonster(monster: RuntimeMonster, amount: number, crit: boolean, skillId: string, element?: string, status?: 'poison' | 'burn' | 'bleed', part?: string, feedbackDelayMs?: number, critTier?: number, suppressProcs?: boolean, numberSeries?: DamageNumberSeries, numberElementMult?: number, hitSound?: Extract<BattleEvent, { type: 'sfx' }>, skillAtom?: true): void;
  recordSkillDamage(skillId: string, part: string, effectiveDamage: number, hitAmount: number, killed: boolean): void;
  emitPetSpeech(speech: PetSpeechEvent): void;
  killMonster(monster: RuntimeMonster, suppressProcs?: boolean): void;
  advanceCharacterJob(gain: number): void;
  updateProjectiles(dtSec: number, dtMs: number, firstNewProjectileId: number): void;
  emitShieldEnd(projectile: RuntimeProjectile): void;
  updateProjectileCarry(projectile: RuntimeProjectile, carry: ProjectileCarry, expired: boolean): void;
  updateZones(dtSec: number, dtMs: number): void;
  applyZonePulse(zone: RuntimeZone): void;
  damageWithZone(zone: RuntimeZone, monster: RuntimeMonster): void;
  getPlayerStatusModifiers(): AggregatedStatusModifiers | undefined;
  tickPlayerStatuses(dtMs: number, dtSec: number, buffs: ActiveBuffSnapshot): void;
  applyExpandedStatusesToMonster(monster: RuntimeMonster, inflictors: readonly { readonly statusId: 'sleep' | 'curse' | 'silence' | 'freeze'; readonly chance: number }[]): void;
  tryInflictMonsterExpandedStatuses(monster: RuntimeMonster): void;
  tryInflictMonsterOnHitTakenStatuses(attacker: RuntimeMonster, melee: boolean): void;
  tryInflictPlayerStatus(monsterDefId: string): void;
  applyPlayerExpandedStatus(statusId: ExpandedStatusId, chance: number): void;
  tryTriggerYggdrasilBrew(): boolean;
  hurtPlayer(rawDamage: number, attacker: RuntimeMonster | undefined, trueDamage: boolean, attackerDefIdOverride?: string, options?: { readonly melee?: boolean; readonly hitSound?: string; readonly kind?: 'ranged' | 'boss' | 'explosion' | 'meteor'; readonly skillKey?: string; }): void;
  handlePlayerDeath(buffs: ActiveBuffSnapshot, source: IncomingDamageSource, lostHp: number): void;
  /** 回復生命。精確區分自然再生與可觸發治療效果的事件。 */
  healPlayer(amount: number, emitEvent?: boolean, source?: 'event' | 'natural'): void;
  applyBleedHeal(amount: number): void;
  gainRunExp(rawExp: number): void;
  getChestCost(): number;
  tryOpenChest(): boolean;
  openChestPicker(choices: BattlePickerChoice[], paid: number): void;
  castPetSignature(pet: RuntimeBattlePet): boolean;
  canCollectMeat(): boolean;
  collectPickup(p: RuntimePickup, silent?: boolean): void;
  rollCurrentLevelChoices(rngOverride?: () => number): BattlePickerChoice[];
  rerollChestChoices(previous: readonly BattlePickerChoice[], useNewRules: boolean): BattlePickerChoice[];
  rollChestSlotReplacement(target: BattlePickerChoice): BattlePickerChoice | undefined;
  rollCurrentChestChoices(): BattlePickerChoice[];
  openLevelPicker(source: 'level' | 'bank'): void;
  nextPassiveBonuses(choice: BattlePickerChoice): PassiveBonuses | undefined;
  applyPickerChoice(choice: BattlePickerChoice): void;
  checkVictoryCondition(dtMs: number): void;
  pyramidLootProtected(): boolean;
  buildDamageLogSnapshot(): readonly BattleSkillDamageEntry[];
  chooseRunItem(slot: BattleRunItemSlotId, itemId: string, value: number, quality: number, slots?: RuntimeRunItemSlots): void;
  resolveRunItemSlot(slotOrKey: string | undefined, itemId: string): BattleRunItemSlotId | null;
  getSkillDeityEntry(slots?: RuntimeRunItemSlots): RuntimeRunItemSlot | undefined;
  deityRankFor(skillId: string): number;
  getSkillDeityRank(): number;
  hasSkillDeity(): boolean;
  skillDeityEligibleSkills(): string[];
  needsSkillDeity(): boolean;
  askSkillDeity(): boolean;
  setSkillDeity(skillId: string): void;
  skillDeitySlot(skillId: string): RuntimeRunItemSlot;
  syncSkillDeity(): void;
  statsWithSkillDeity(base: Pick<ComputedBattleStats, 'stats' | 'derived'>, skillId: string, rank: number): Pick<ComputedBattleStats, 'stats' | 'derived'>;
  playerRunCardBonuses(): Readonly<Record<string, number>>;
  toItemKeyedRunItems(slots?: RuntimeRunItemSlots): Readonly< Record<string, { readonly stacks: number; readonly vals: readonly number[]; readonly quality: number }> >;
  toPublicRunItemSlots(): Readonly<Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>>>;
  awakenFestivalRare(position: { readonly x: number; readonly y: number }): void;
  finishBattle(victory: boolean, aborted: boolean): void;
  tickEndless(dtMs: number, dtSec: number): void;
  startEndlessFloor(endless: MutableEndlessState): void;
  spawnEndlessMonster(endless: MutableEndlessState, defId: string, kind: TowerKillKind, targetHp: number, targetDamage: number, speedMult: number, x: number, y: number): void;
  completeEndlessFloor(endless: MutableEndlessState): void;
}

/** 每個模擬步共用的狀態與操作。頁面透過 BattleSimulator 讀取結果。 */
export type BattleSimulationContext = BattleRuntimeState & BattleSimulationOperations;
