import type { SkillAtomImpactHost } from '../skills/skill-atom-types';
import { hasCounterKick } from '../skills/job-skill-pool.catalog';
import { createRuntimeSkillSlot } from '../skills/skill-slots';
import { MVP_SKILL_SCALES } from '../combat/boss-multipliers';
import type { BattleInitConfig } from './battle-init';
import type { BattleState } from './battle-state';
import { welcomeNewJob } from './first-run';
import { isNovicePromotionTime } from './first-run-state';
import type { BattleSimulator } from './simulator';
import { BattleRuntimeState } from './battle-runtime-state';
import type { BattleSimulationContext } from './battle-simulation-context';
import { init } from './battle-initialization';
import { step, stepIntermediate, flushScheduledActions } from './battle-step';
import {
  getSkillTooltipStats,
  getSkillTalents,
  getSharedSkillUpgrades,
  previewPickerChoice,
  calculateStats,
  recomputeStats,
  statBreakdown, statWindowBreakdown,
  attackSpeedBreakdown,
} from './battle-stat-projection';
import { getState, drainEvents, hasPendingDropReveal, buildDamageLogSnapshot } from './battle-state-view';
import {
  emitShake,
  setBattleSpeed,
  setAutoSelectSkills,
  setAutoSelectChests,
  setPaused,
  abort,
} from './battle-run-controls';
import {
  choosePickerOption,
  applyPickerSelection,
  rerollPicker,
  banishPickerOption,
  focusPickerOption,
  openBankedPicker,
  openNextBankedReward,
  resolveAutomaticPicker,
  rerollCard,
  banishUpgrade,
  isBankMode,
} from './battle-picker-actions';
import {
  awakenStoryPlayer,
  moveStoryPlayer,
  spawnStoryBoss,
  playStoryHighOrcCue,
  completeStory,
} from './battle-story-actions';
import { spawnTestMonster, applyCheat, spawnCheatMonster } from './battle-test-actions';
import {
  rollGear,
  emitPetSpeech,
  gainRunExp,
  getChestCost,
  tryOpenChest,
  openChestPicker,
  castPetSignature,
  canCollectMeat,
  collectPickup,
} from './battle-pickup-collection';
import { applyAltarSelection, getSpawnDifficulty, tickAltars, touchAltar } from './battle-altars';
import { toSnapshot, captureSkillAtoms } from './battle-snapshot-write';
import { restoreSkillAtoms } from './battle-atom-restore';
import { fromSnapshot, restorePassivePickerChoice, restoreSightrasherCast } from './battle-snapshot-restore';
import {
  capturePyramidCombat,
  restorePyramidCombat,
  capturePyramidModifiers,
  restorePyramidModifiers,
  pyramidLootProtected,
} from '../saves/run-session/pyramid-combat-snapshot';
import { getBuffSnapshot, addOrRefreshBuff, tickBuffs } from './battle-buffs';
import {
  updatePlayerMovement,
  resolvePlayerPosition,
  updatePlayerRegen,
  advanceSkillDash,
} from './battle-player-motion';
import {
  damageSkillAtomArea,
  findSkillEnemyById,
  releaseBoltDamage,
  dealSkillDamage,
  spawnSkillProjectile,
  emitSkillFx,
  buildSkillHost,
} from './battle-skill-host';
import {
  arcanePull,
  burstElementalConvergence,
  applyHitStatus,
} from './battle-skill-effects';
import {
  startVending,
  updateVending,
  advanceVending,
  refreshVendingTargets,
  vendingMeleeHit,
  fireVendingCapsules,
} from './battle-vending';
import {
  toSkillTargetRef,
  findNearestEnemy,
  findNearestEnemies,
  findSkillCandidates,
  findEnemiesInRadius,
  findRandomEnemies,
  canTargetMonster,
} from './battle-targeting';
import {
  toHitHookTarget,
  launchFalcon,
  buildTalentHookHost,
  spendBuff,
  applyMonsterBurn,
  applyMonsterPoison,
  applyMonsterSlow,
  applyMonsterStun,
  applyMonsterMark,
  applyMonsterSignum,
  applyMonsterVendMark,
  spawnFieldZone,
  reduceSkillCooldown,
  triggerFreeSkillCast,
} from './battle-talent-effects';
import {
  addMonster,
  removeDeadMonsters,
  spawnEncounterMinion,
  spawnMonsterMinion,
  spawnBossMinion,
  updateMonsterBehaviors,
} from './battle-monsters';
import {
  applyZeroDamageHit,
  damageMonsterWithPipeline,
  applyEndowSplash,
  emitHitFeedback,
  emitSkillHitSound,
  presentMonsterHit,
  applyRawDamageToMonster,
  recordSkillDamage,
} from './battle-monster-damage';
import {
  isRunSkillAllowed,
  chooseRunItem,
  resolveRunItemSlot,
  playerRunCardBonuses,
  toItemKeyedRunItems,
  toPublicRunItemSlots,
} from './battle-run-items';
import { killMonster, advanceCharacterJob } from './battle-monster-death';
import { updateProjectiles, emitShieldEnd, updateProjectileCarry } from './battle-projectiles';
import { updateZones, applyZonePulse, damageWithZone } from './battle-zones';
import {
  getPlayerStatusModifiers,
  tickPlayerStatuses,
  applyExpandedStatusesToMonster,
  tryInflictMonsterExpandedStatuses,
  tryInflictMonsterOnHitTakenStatuses,
  tryInflictPlayerStatus,
  applyPlayerExpandedStatus,
  tryTriggerYggdrasilBrew,
} from './battle-player-statuses';
import { hurtPlayer, handlePlayerDeath, healPlayer, applyBleedHeal } from './battle-player-damage';
import {
  rollCurrentLevelChoices,
  rerollChestChoices,
  rollChestSlotReplacement,
  rollCurrentChestChoices,
  openLevelPicker,
  nextPassiveBonuses,
  applyPickerChoice,
} from './battle-picker-rolls';
import { checkVictoryCondition, finishBattle } from './battle-finish';
import { tickEndless, startEndlessFloor, spawnEndlessMonster, completeEndlessFloor } from './battle-endless';

/** 組裝單局狀態及其各項操作。呼叫端透過 BattleSimulator 參與模擬。 */
export class DefaultBattleSimulator extends BattleRuntimeState implements BattleSimulator, BattleSimulationContext {
  readonly atomHost: SkillAtomImpactHost = {
    rng: () => this.rng(),
    spawnProjectile: (projectile) => this.spawnSkillProjectile(projectile),
    showHitFeedback: (task) => this.presentMonsterHit(this.monstersById.get(task.targetId), task.event, task.hurtSound),
    findEnemyById: (id) => this.findSkillEnemyById(id),
    trackedEnemy: (id) => {
      const monster = this.monstersById.get(id);
      return monster && this.toSkillTargetRef(monster);
    },
    findEnemiesInRadius: (x, y, radius) => this.findEnemiesInRadius(x, y, radius),
    dealDirectDamage: (params) => this.dealSkillDamage(params),
    emitFx: (x, y, radius, fx, durationMs, target) => this.emitSkillFx(x, y, radius, fx, durationMs, target),
    emitSfx: (sound, volume, limit) => this.events.push({ type: 'sfx', sound, volume,
      ...(limit !== undefined && { limit }) }),
    reserve: (id, amount) => {
      const monster = this.monstersById.get(id);
      if (!monster || monster.dead) return false;
      this.incomingBoltDamage.set(monster, (this.incomingBoltDamage.get(monster) ?? 0) + amount);
      return true;
    },
    release: (id, amount) => {
      const monster = this.monstersById.get(id);
      if (monster) this.releaseBoltDamage(monster, amount);
    },
    schedule: (delayMs, atom) => this.scheduled.push({ delayMs, atom }),
    damageArea: (source, x, y, radius, options) => this.damageSkillAtomArea(source, x, y, radius, options),
  };
  init = init;

  /** 轉職後只使用職業技能槽，保留原有場地、亂數、經驗、戰利品和已選道具。 */
  promoteNovice(config: BattleInitConfig): BattleState | undefined {
    const previous = this.firstRun;
    if (!previous?.novice || !isNovicePromotionTime(this.elapsedMs) || this.phase !== 'running' ||
        config.character.id !== this.config.character.id || config.noviceTrial || config.firstRunManual === undefined) return;
    const job = new DefaultBattleSimulator();
    job.init({
      ...config, mapBounds: this.mapBounds, seed: this.seed,
      firstRunManual: false, firstRunDemo: false,
      dodgeCounterRules: hasCounterKick(config.character.job),
      mvpSkillRules: Object.hasOwn(MVP_SKILL_SCALES, config.character.job),
    });
    const run = job.firstRun;
    if (!run || !job.config.expeditionPlan?.pool.some(skill => skill.id === run.core)) return;
    this.config = job.config;
    this.affixLoadout = job.affixLoadout;
    this.forgeLoadout = job.forgeLoadout;
    this.gearEffectIds = job.gearEffectIds;
    this.playerBaseSpeed = job.playerBaseSpeed;
    this.skills = [...job.skills, createRuntimeSkillSlot(run.core, false)];
    this.skillSlots = [run.core];
    this.gearTriggers = job.gearTriggers;
    this.recomputeStats(true);
    this.hp = this.stats.maxHp;
    this.firstRun = run;
    run.gems = previous.gems;
    welcomeNewJob(this, run);
    return this.getState();
  }
  step = step;
  stepIntermediate = stepIntermediate;
  getSkillTooltipStats = getSkillTooltipStats;
  getSkillTalents = getSkillTalents;
  getSharedSkillUpgrades = getSharedSkillUpgrades;
  previewPickerChoice = previewPickerChoice;
  getState = getState;
  drainEvents = drainEvents;
  emitShake = emitShake;
  choosePickerOption = choosePickerOption;
  applyPickerSelection = applyPickerSelection;
  rerollPicker = rerollPicker;
  banishPickerOption = banishPickerOption;
  focusPickerOption = focusPickerOption;
  openBankedPicker = openBankedPicker;
  openNextBankedReward = openNextBankedReward;
  setBattleSpeed = setBattleSpeed;
  hasPendingDropReveal = hasPendingDropReveal;
  setAutoSelectSkills = setAutoSelectSkills;
  setAutoSelectChests = setAutoSelectChests;
  resolveAutomaticPicker = resolveAutomaticPicker;
  rerollCard = rerollCard;
  banishUpgrade = banishUpgrade;
  setPaused = setPaused;
  abort = abort;
  awakenStoryPlayer = awakenStoryPlayer;
  moveStoryPlayer = moveStoryPlayer;
  spawnStoryBoss = spawnStoryBoss;
  playStoryHighOrcCue = playStoryHighOrcCue;
  completeStory = completeStory;
  spawnTestMonster = spawnTestMonster;
  applyCheat = applyCheat;
  rollGear = rollGear;
  spawnCheatMonster = spawnCheatMonster;
  toSnapshot = toSnapshot;
  captureSkillAtoms = captureSkillAtoms;

  /** 保存原子發出的投射物。拖曳中的目標以怪物 ID 表示。 */
  restoreSkillAtoms = restoreSkillAtoms;
  fromSnapshot = fromSnapshot;
  restorePassivePickerChoice = restorePassivePickerChoice;
  capturePyramidCombat = capturePyramidCombat;
  restorePyramidCombat = restorePyramidCombat;
  capturePyramidModifiers = capturePyramidModifiers;
  restorePyramidModifiers = restorePyramidModifiers;
  isBankMode = isBankMode;
  calculateStats = calculateStats;
  recomputeStats = recomputeStats;
  statBreakdown = statBreakdown;
  statWindowBreakdown = statWindowBreakdown;
  attackSpeedBreakdown = attackSpeedBreakdown;
  getBuffSnapshot = getBuffSnapshot;
  addOrRefreshBuff = addOrRefreshBuff;
  tickBuffs = tickBuffs;
  flushScheduledActions = flushScheduledActions;
  updatePlayerMovement = updatePlayerMovement;
  resolvePlayerPosition = resolvePlayerPosition;
  updatePlayerRegen = updatePlayerRegen;
  damageSkillAtomArea = damageSkillAtomArea;
  findSkillEnemyById = findSkillEnemyById;
  releaseBoltDamage = releaseBoltDamage;
  dealSkillDamage = dealSkillDamage;
  spawnSkillProjectile = spawnSkillProjectile;
  emitSkillFx = emitSkillFx;
  buildSkillHost = buildSkillHost;
  advanceSkillDash = advanceSkillDash;
  arcanePull = arcanePull;
  burstElementalConvergence = burstElementalConvergence;
  startVending = startVending;
  updateVending = updateVending;
  advanceVending = advanceVending;
  refreshVendingTargets = refreshVendingTargets;
  vendingMeleeHit = vendingMeleeHit;
  fireVendingCapsules = fireVendingCapsules;
  applyHitStatus = applyHitStatus;
  toSkillTargetRef = toSkillTargetRef;
  toHitHookTarget = toHitHookTarget;
  launchFalcon = launchFalcon;
  buildTalentHookHost = buildTalentHookHost;
  spendBuff = spendBuff;
  applyMonsterBurn = applyMonsterBurn;
  applyMonsterPoison = applyMonsterPoison;
  applyMonsterSlow = applyMonsterSlow;
  applyMonsterStun = applyMonsterStun;
  applyMonsterMark = applyMonsterMark;
  applyMonsterSignum = applyMonsterSignum;
  applyMonsterVendMark = applyMonsterVendMark;
  spawnFieldZone = spawnFieldZone;
  reduceSkillCooldown = reduceSkillCooldown;
  triggerFreeSkillCast = triggerFreeSkillCast;
  addMonster = addMonster;
  removeDeadMonsters = removeDeadMonsters;
  findNearestEnemy = findNearestEnemy;
  findNearestEnemies = findNearestEnemies;
  findSkillCandidates = findSkillCandidates;
  findEnemiesInRadius = findEnemiesInRadius;
  findRandomEnemies = findRandomEnemies;
  canTargetMonster = canTargetMonster;
  spawnEncounterMinion = spawnEncounterMinion;
  spawnMonsterMinion = spawnMonsterMinion;
  spawnBossMinion = spawnBossMinion;
  updateMonsterBehaviors = updateMonsterBehaviors;
  applyZeroDamageHit = applyZeroDamageHit;
  damageMonsterWithPipeline = damageMonsterWithPipeline;
  isRunSkillAllowed = isRunSkillAllowed;
  restoreSightrasherCast = restoreSightrasherCast;
  applyEndowSplash = applyEndowSplash;
  emitHitFeedback = emitHitFeedback;
  emitSkillHitSound = emitSkillHitSound;
  presentMonsterHit = presentMonsterHit;
  applyRawDamageToMonster = applyRawDamageToMonster;
  recordSkillDamage = recordSkillDamage;
  emitPetSpeech = emitPetSpeech;
  killMonster = killMonster;
  advanceCharacterJob = advanceCharacterJob;
  updateProjectiles = updateProjectiles;
  emitShieldEnd = emitShieldEnd;
  updateProjectileCarry = updateProjectileCarry;
  updateZones = updateZones;
  applyZonePulse = applyZonePulse;
  damageWithZone = damageWithZone;
  getPlayerStatusModifiers = getPlayerStatusModifiers;
  tickPlayerStatuses = tickPlayerStatuses;
  applyExpandedStatusesToMonster = applyExpandedStatusesToMonster;
  tryInflictMonsterExpandedStatuses = tryInflictMonsterExpandedStatuses;
  tryInflictMonsterOnHitTakenStatuses = tryInflictMonsterOnHitTakenStatuses;
  tryInflictPlayerStatus = tryInflictPlayerStatus;
  applyPlayerExpandedStatus = applyPlayerExpandedStatus;
  tryTriggerYggdrasilBrew = tryTriggerYggdrasilBrew;
  hurtPlayer = hurtPlayer;
  handlePlayerDeath = handlePlayerDeath;
  healPlayer = healPlayer;
  applyBleedHeal = applyBleedHeal;
  gainRunExp = gainRunExp;
  getChestCost = getChestCost;
  tryOpenChest = tryOpenChest;
  tickAltars = tickAltars;
  touchAltar = touchAltar;
  applyAltarSelection = applyAltarSelection;
  getSpawnDifficulty = getSpawnDifficulty;
  openChestPicker = openChestPicker;
  castPetSignature = castPetSignature;
  canCollectMeat = canCollectMeat;
  collectPickup = collectPickup;
  rollCurrentLevelChoices = rollCurrentLevelChoices;
  rerollChestChoices = rerollChestChoices;
  rollChestSlotReplacement = rollChestSlotReplacement;
  rollCurrentChestChoices = rollCurrentChestChoices;
  openLevelPicker = openLevelPicker;
  nextPassiveBonuses = nextPassiveBonuses;
  applyPickerChoice = applyPickerChoice;
  checkVictoryCondition = checkVictoryCondition;
  pyramidLootProtected = pyramidLootProtected;
  buildDamageLogSnapshot = buildDamageLogSnapshot;
  chooseRunItem = chooseRunItem;
  resolveRunItemSlot = resolveRunItemSlot;
  playerRunCardBonuses = playerRunCardBonuses;
  toItemKeyedRunItems = toItemKeyedRunItems;
  toPublicRunItemSlots = toPublicRunItemSlots;
  finishBattle = finishBattle;
  tickEndless = tickEndless;
  startEndlessFloor = startEndlessFloor;
  spawnEndlessMonster = spawnEndlessMonster;
  completeEndlessFloor = completeEndlessFloor;
}

/** 建立新的純 TypeScript 戰鬥模擬器實例 */
export function createBattleSimulator(): BattleSimulator {
  return new DefaultBattleSimulator();
}
