import type { SkillAtomImpactHost } from '../skills/skill-atom-types';
import { type BattleSimulator } from '../battle-state';
import { BattleRuntimeState } from './battle-runtime-state';
import type { BattleSimulationContext } from './battle-simulation-context';
import { init } from './battle-initialization';
import { step, flushScheduledActions } from './battle-step';
import {
  getSkillTooltipStats,
  previewPickerChoice,
  calculateStats,
  recomputeStats,
  statBreakdown,
  attackSpeedBreakdown,
} from './battle-stat-projection';
import { getState, drainEvents, hasPendingDropReveal, buildDamageLogSnapshot } from './battle-state-view';
import {
  emitShake,
  setBattleSpeed,
  setAutoSelectSkills,
  setAutoSelectChests,
  setAutoSelectDeity,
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
  openSkillDeityPicker,
  chooseSkillDeity,
  finishSkillDeityPicker,
  isBankMode,
} from './battle-picker-actions';
import {
  moveStoryPlayer,
  spawnStoryBoss,
  playStoryHighOrcCue,
  playWeddingOrcCue,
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
import { toSnapshot, captureSkillAtoms } from './battle-snapshot-write';
import { restoreSkillAtoms } from './battle-atom-restore';
import { fromSnapshot, restorePassivePickerChoice, restoreSightrasherCast } from './battle-snapshot-restore';
import {
  capturePyramidCombat,
  restorePyramidCombat,
  capturePyramidModifiers,
  restorePyramidModifiers,
  pyramidLootProtected,
} from './battle-pyramid-state';
import { getBuffSnapshot, addOrRefreshBuff, tickBuffs } from './battle-buffs';
import {
  updatePlayerMovement,
  resolvePlayerPosition,
  updatePlayerRegen,
  advanceDeityDash,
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
  isInsideYggdrasil,
  updateDeityObjects,
  burstBastion,
  freeDeityCast,
  arcanePull,
  burstElementalConvergence,
  applyDeityStatus,
  stepBehind,
  chainProvoked,
  castFrostDiverBolt,
} from './battle-deity-effects';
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
  awakenFestivalRare,
} from './battle-monsters';
import {
  applyZeroDamageHit,
  damageMonsterWithPipeline,
  applyEndowSplash,
  dischargeSwordDance,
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
  getSkillDeityEntry,
  deityRankFor,
  getSkillDeityRank,
  hasSkillDeity,
  skillDeityEligibleSkills,
  needsSkillDeity,
  askSkillDeity,
  setSkillDeity,
  skillDeitySlot,
  syncSkillDeity,
  statsWithSkillDeity,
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
  step = step;
  getSkillTooltipStats = getSkillTooltipStats;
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
  setAutoSelectDeity = setAutoSelectDeity;
  resolveAutomaticPicker = resolveAutomaticPicker;
  rerollCard = rerollCard;
  banishUpgrade = banishUpgrade;
  openSkillDeityPicker = openSkillDeityPicker;
  chooseSkillDeity = chooseSkillDeity;
  finishSkillDeityPicker = finishSkillDeityPicker;
  setPaused = setPaused;
  abort = abort;
  moveStoryPlayer = moveStoryPlayer;
  spawnStoryBoss = spawnStoryBoss;
  playStoryHighOrcCue = playStoryHighOrcCue;
  playWeddingOrcCue = playWeddingOrcCue;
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
  advanceDeityDash = advanceDeityDash;
  isInsideYggdrasil = isInsideYggdrasil;
  updateDeityObjects = updateDeityObjects;
  burstBastion = burstBastion;
  freeDeityCast = freeDeityCast;
  arcanePull = arcanePull;
  burstElementalConvergence = burstElementalConvergence;
  startVending = startVending;
  updateVending = updateVending;
  advanceVending = advanceVending;
  refreshVendingTargets = refreshVendingTargets;
  vendingMeleeHit = vendingMeleeHit;
  fireVendingCapsules = fireVendingCapsules;
  applyDeityStatus = applyDeityStatus;
  stepBehind = stepBehind;
  chainProvoked = chainProvoked;
  castFrostDiverBolt = castFrostDiverBolt;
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
  dischargeSwordDance = dischargeSwordDance;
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
  getSkillDeityEntry = getSkillDeityEntry;
  deityRankFor = deityRankFor;
  getSkillDeityRank = getSkillDeityRank;
  hasSkillDeity = hasSkillDeity;
  skillDeityEligibleSkills = skillDeityEligibleSkills;
  needsSkillDeity = needsSkillDeity;
  askSkillDeity = askSkillDeity;
  setSkillDeity = setSkillDeity;
  skillDeitySlot = skillDeitySlot;
  syncSkillDeity = syncSkillDeity;
  statsWithSkillDeity = statsWithSkillDeity;
  playerRunCardBonuses = playerRunCardBonuses;
  toItemKeyedRunItems = toItemKeyedRunItems;
  toPublicRunItemSlots = toPublicRunItemSlots;
  awakenFestivalRare = awakenFestivalRare;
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
