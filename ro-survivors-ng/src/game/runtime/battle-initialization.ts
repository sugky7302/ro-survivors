import { officialTalentPool } from '../progression/official-talent-cards';
import { startRoom } from './room-combat';
import { knightTrialPool } from './battle-knight-trial';
import { KNIGHT_TRIALS } from '../talents/knight-trial';
import { collectGearTriggers } from '../equipment/gear-effects/gear-triggers';
import { PracticeTargets } from '../modes/training/practice-targets';
import { cloneRunData } from '../saves/clone-run-data';
import { LATEST_SKILL_ATOMS_RULES } from '../skills/skill-programs.catalog';
import { isGearInstance } from '../inventory/account-stash';
import { readForgeState } from '../equipment/forge.rules';
import { expeditionBanishAccess } from '../achievements/achievement.rules';
import { expeditionPool, resolveExpedition } from '../equipment/loadouts/expedition-pool';
import { JOB_CAP_DECAY_BASE } from '../combat/battle-constants';
import { canAwaken, isAwakened, jobLevelLimit, jobRankOffset } from '../characters/character-growth.rules';
import { normalizeDifficulty } from '../difficulty/difficulty.rules';
import { getJob } from '../jobs/jobs.rules';
import { PET_CATALOG } from '../pets/pet.rules';
import { resolveDynamicLevel, resolveMonsterLevelScale, stageJobRank } from '../stages/stage.rules';
import { readTowerProgress } from '../modes/endless-tower/progress.rules';
import { createEndlessRuntime } from '../modes/endless-tower/endless-tower';
import { resolveFestivalActivity } from '../stages/gameplay-registry';
import { MonsterChaseNavigation } from '../spawning/monster-chase-navigation';
import { createBattlePet } from '../pets/battle-pet';
import { createFieldRoute, fieldEaseFor, FIELD_MINIS, FIELD_MVP_SEC } from '../stages/first-expedition';
import { createMulberry32 } from '@engine';
import { PET_SPEECH_SOUNDS, createPetSpeechState, petSpeechGreeting } from '../pets/pet-speech';
import {
  DEFAULT_MAP_BOUNDS, REGEN5_INTERVAL_SEC, expRequiredForLevel,
} from '../combat/battle-constants';
import type { BattleInitConfig } from './battle-init';
import type { BattleState } from './battle-state';
import { createComboState } from '../combat/combo-system';
import { expeditionTalents } from '../characters/talent-loadouts';
import { normalizeTalentPool, talentCost } from '../talents/talent.rules';
import { runStartHooks } from '../talents/talent-hooks';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { createGearEffectState } from '../equipment/gear-effects/gear-effect-state';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { createWaveSpawnerState, resolveStageScript } from '../spawning/wave-spawner';
import { wizardTrialStartingSkills } from '../talents/wizard-trial-id';
import { GUNPOWDER_BASH } from '../talents/gunpowder-bash';
import { ASSASSIN_TRIALS } from '../talents/assassin-trials';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleInitialization = Pick<BattleSimulationContext,
  | 'roomCombat' | 'addMonster' | 'assassinTrial' | 'training' | 'affixLoadout' | 'affixPoolRules' | 'affixTierRules' | 'gearEffectRules' | 'gearEffectIds' | 'gearEffectState' | 'gearTriggers' | 'aimX' | 'aimY' | 'attackAnimMs' | 'autoSelectChests' | 'autoSelectSkills' | 'banishedIds' | 'bankedChestCosts' | 'bankedLevels' | 'battlePet'
  | 'bleedHealLeft' | 'bleedHealResetSec' | 'bossAttacks' | 'bossKills' | 'bossLootRules'
  | 'buffs' | 'castAnimMs' | 'castElement' | 'charBaseExpGained' | 'charJobExpGained' | 'charJobLimit'
  | 'charJobDecay' | 'charJobProgress' | 'charJobStageCap' | 'charTrackBaseLevel' | 'altarCurses' | 'altarsSpawned' | 'curseDifficultyCache' | 'cheat' | 'chestsOpened' | 'combo'
  | 'config' | 'damageLogMap' | 'dead' | 'deadTargetMultiHitRules' | 'deathTimerMs'
  | 'skillDash' | 'derived' | 'difficulty' | 'mirrorImage' | 'elapsedMs' | 'emitPetSpeech' | 'endless' | 'events'
  | 'exp' | 'expNext' | 'expandedContent' | 'facingX' | 'facingY' | 'focusedIds' | 'forgeLoadout'
  | 'getState' | 'hitFlashMs' | 'hookState' | 'hp' | 'incomingDamage' | 'invulnMs' | 'isRunSkillAllowed'
  | 'kafra' | 'kills' | 'killsByMonster' | 'lastIceBurstShakeMs' | 'lastMeatAtSec' | 'level'
  | 'loadout' | 'lootBalls' | 'lootCards' | 'lootEggs' | 'lootGear' | 'lootJewels' | 'lootUntilMs'
  | 'mapBounds' | 'monsterNavigation' | 'monsterScalingRules' | 'monsters' | 'monstersById' | 'moving'
  | 'multiTargetRules' | 'mvpsDefeated' | 'nextChestMessageAtMs' | 'nextEntityId' | 'noEgg' | 'overflowRules'
  | 'passiveRanks' | 'passives' | 'pendingChestBoost' | 'pendingChestCost' | 'pendingLevelUps' | 'pendingPicker' | 'perksLeft'
  | 'petRng' | 'petSpeech' | 'phase' | 'pickups' | 'playerBaseSpeed' | 'playerStatusImmunityMs'
  | 'playerStatuses' | 'playerVx' | 'playerVy' | 'playerX' | 'playerY' | 'projectileTargetsRules'
  | 'projectiles' | 'recomputeStats' | 'regen5TimerSec' | 'revivesUsed' | 'rng'
  | 'runItemSlots' | 'scheduled' | 'secondJobSkillRules'
  | 'seed' | 'shield' | 'skillAtomsRules' | 'skillLevelAffixRules' | 'skillSlots'
  | 'skills' | 'stageMixPoolRules' | 'nativeEncounterRules' | 'stageRampRules'
  | 'stats' | 'stillTimeSec' | 'storyActor' | 'summary' | 'vending' | 'vendingMachines' | 'victoryGraceMs'
  | 'waveState' | 'yggdrasilBrewUsed' | 'zeny' | 'zeroDamageSkillRules' | 'zones'
>;

/** 初始化一局獨立戰鬥，重設前一局的選取設定。 */
export function init(this: BattleInitialization, config: BattleInitConfig): BattleState {
  // 房間首領不會執行原關卡的必要階段，不能讓月夜貓鎖在原本的轉階血量。
  if (config.roomTrial) config = { ...config, bossPhaseRules: undefined };
  const version = config.affixPoolRules;
  this.affixPoolRules = version === false ? undefined : version === 1 || version === true ? 1 : 2;
  this.skillLevelAffixRules = this.affixPoolRules !== undefined && config.skillLevelAffixRules !== false;
  // 只有帶旗標的新局使用詞綴階級；舊續玩與舊重播不帶此旗標。
  this.affixTierRules = this.affixPoolRules !== undefined && config.affixTierRules !== false;
  this.gearEffectRules = config.gearEffectRules === false ? false : config.gearEffectRules === 1 ? 1 : 2;
  const locked = this.affixPoolRules ? config.affixLoadout : undefined;
  const lockedGear = locked?.gear.filter(isGearInstance);
  if (locked && lockedGear && lockedGear.length === locked.gear.length) {
    config = {
      ...config,
      character: { ...config.character, equipped: locked.equipped },
      stash: { ...config.stash, inventory: lockedGear },
    };
  }
  const equipped = config.character.equipped;
  const equipmentIds = new Set(Object.values(equipped));
  const gear = config.stash.inventory.filter(({ uid }) => equipmentIds.has(uid));
  // 只有帶旗標的局才啟用效果；效果 ID 由已穿戴裝備推算，續玩時由快照還原。
  this.gearEffectIds = !this.gearEffectRules ? []
    : config.gearEffectIds ?? [...new Set(gear.flatMap((entry) => entry.gearEffects ?? []))];
  this.gearEffectState = config.gearEffectState
    ? cloneRunData(config.gearEffectState) : createGearEffectState();
  const found = new Set(gear.map(({ uid }) => uid));
  this.affixLoadout = this.affixPoolRules ? cloneRunData({
    equipped: Object.fromEntries(Object.entries(equipped).filter(([, uid]) => found.has(uid))),
    gear,
  }) : undefined;
  this.forgeLoadout = config.forgeSkillRules !== false && gear.some((entry) => entry.baseProgress || readForgeState(entry))
    ? cloneRunData({ equipped, gear }) : undefined;
  this.config = this.forgeLoadout ? {
    ...config,
    character: { ...config.character, equipped: this.forgeLoadout.equipped },
    stash: { ...config.stash, inventory: gear.map((entry) => cloneRunData(entry)) },
  } : config;
  this.training = config.training ? new PracticeTargets() : undefined;
  this.cheat = undefined;
  this.overflowRules = config.overflowRules !== false;
  this.stageMixPoolRules = config.stageMixPoolRules !== false;
  this.nativeEncounterRules = config.nativeEncounterRules !== false;
  this.monsterScalingRules = config.monsterScalingRules !== false;
  this.projectileTargetsRules = config.projectileTargetsRules !== false;
  this.multiTargetRules = config.multiTargetRules !== false;
  this.skillAtomsRules = config.skillAtomsRules === undefined || config.skillAtomsRules === true
    ? LATEST_SKILL_ATOMS_RULES : config.skillAtomsRules;
  this.stageRampRules = config.stageRampRules !== false;
  this.bossLootRules = config.bossLootRules !== false;
  this.zeroDamageSkillRules = config.zeroDamageSkillRules !== false;
  this.deadTargetMultiHitRules = config.deadTargetMultiHitRules !== false;
  this.expandedContent = Boolean(config.expandedContent);
  this.gearTriggers = this.gearEffectRules === 2 && this.skillAtomsRules && this.skillAtomsRules >= 3
    ? collectGearTriggers(gear, this.expandedContent) : [];
  this.seed = config.seed ?? 0;
  this.rng = config.rng ?? createMulberry32(this.seed);
  this.bossAttacks.reset(this.seed);
  // 寵物發言用獨立 RNG（原作 JH.say 用 oa()，不消耗戰鬥 RNG）。
  this.petRng = createMulberry32((this.seed ^ 0x6d2b79f5) >>> 0);
  this.petSpeech = createPetSpeechState();
  this.difficulty = normalizeDifficulty({ ...config.difficulty });

  // 模擬器自行解析腳本時也要帶入版本旗標，否則舊續玩與舊重播會拿到 mixPool。
  const script = resolveStageScript(config.stageId, this.expandedContent, this.stageMixPoolRules, this.monsterScalingRules,
    this.stageRampRules, config.arenaChallengeRules !== false, this.nativeEncounterRules, config.hunt?.selection.version);
  this.secondJobSkillRules = config.secondJobSkillRules !== false && this.expandedContent &&
    !config.isStory && config.stageId !== 'endless' && !script.isArena;
  const baseMobScale = config.standaloneBalanceRules && !config.isStory && !script.isArena && config.stageId !== 'endless'
    ? this.difficulty.easy === 1 ? 0.5 : 0.7
    : 1;
  const field = !config.roomTrial && config.firstExpedition && config.stageId === 'prontera' && !config.training && !config.isStory;
  const route = field ? { runLengthSec: 900, mvpTimeSec: 90,
    bosses: [...FIELD_MINIS, { id: 'mastering', t: FIELD_MVP_SEC }] } : {};
  const huntKey = config.hunt?.selection.level;
  const levelDifficulty = config.monsterLevelRules && huntKey && huntKey !== 'custom' ? huntKey : undefined;
  const levelScaled = !config.isStory && !config.training && !script.isArena && config.stageId !== 'endless';
  const dynamicLevel = levelScaled
    ? config.monsterLevelRules ? resolveMonsterLevelScale(config.stageId, config.character.level, levelDifficulty, config.levelCalibrationOverride)
      : config.dynamicLevelRules ? resolveDynamicLevel(config.stageId, config.character.level, config.character.stagesCleared) : undefined
    : undefined;
  this.waveState = createWaveSpawnerState({ ...script, baseMobScale: field ? baseMobScale * fieldEaseFor(config.monsterLevelRules).mob : baseMobScale, ...route, ...(config.monsterLevelRules && { monsterLevelRules: true }), ...(levelDifficulty && { levelDifficulty }), ...(dynamicLevel && { dynamicLevel }) }, this.difficulty);
  if (field) {
    this.waveState.fieldRoute = createFieldRoute(this.seed);
    if (config.talentGrowthRules) this.waveState.fieldRoute.variation = this.seed >>> 0;
    this.waveState.nextEliteAtSec = 150;
  }
  const festivalRare = resolveFestivalActivity(script.stageId)?.rare;
  if (!config.roomTrial && festivalRare && !config.isStory && !config.training) {
    this.waveState.festivalRare = festivalRare.initialize(this.seed, config.useIncense === true);
  }
  this.mapBounds = config.mapBounds ?? DEFAULT_MAP_BOUNDS;
  this.monsterNavigation = this.mapBounds.isWalkable ? new MonsterChaseNavigation(this.mapBounds) : undefined;

  this.phase = 'running';
  this.elapsedMs = 0;
  this.lastIceBurstShakeMs = -Infinity;
  this.deathTimerMs = 0;
  this.victoryGraceMs = null;
  this.lootUntilMs = null;
  this.invulnMs = 0;
  this.hitFlashMs = 0;
  this.attackAnimMs = 0;
  this.castAnimMs = 0;
  this.castElement = undefined;

  this.playerX = this.mapBounds.spawnX;
  this.playerY = this.mapBounds.spawnY;
  this.battlePet = createBattlePet(config.character.pet, config.pets, this.playerX, this.playerY, this.mapBounds);
  this.playerVx = 0;
  this.playerVy = 0;
  this.facingX = 1;
  this.facingY = 0;
  this.aimX = 1;
  this.aimY = 0;
  this.moving = false;
  this.stillTimeSec = 0;
  this.dead = false;

  this.level = 1;
  this.exp = 0;
  this.expNext = expRequiredForLevel(1, this.config.earlyExpRules);
  this.pendingLevelUps = 0;
  this.bankedLevels = 0;
  this.bankedChestCosts = [];
  this.revivesUsed = 0;
  this.shield = 0;

  this.regen5TimerSec = REGEN5_INTERVAL_SEC;
  this.bleedHealResetSec = 0;
  this.bleedHealLeft = 0;
  this.lastMeatAtSec = 0;

  this.charBaseExpGained = 0;
  this.charJobExpGained = 0;
  this.charTrackBaseLevel = config.character.level;
  this.charJobProgress = { level: config.character.jobLevel, exp: config.character.jobExp };

  this.skills = [];
  this.skillSlots = [];
  this.passives = {};
  this.passiveRanks = {};
  this.runItemSlots.clear();
  this.buffs = [];
  this.playerStatuses = [];
  this.playerStatusImmunityMs = {};
  this.yggdrasilBrewUsed = false;

  this.banishedIds.clear();
  this.focusedIds.clear();
  this.pendingPicker = null;
  this.autoSelectSkills = false;
  this.autoSelectChests = false;
  this.pendingChestCost = 0;
  this.pendingChestBoost = 0;

  this.nextEntityId = 1;
  this.monsters.length = 0;
  this.monstersById.clear();
  this.storyActor = undefined;
  this.projectiles = [];
  this.zones = [];
  this.pickups = [];
  this.scheduled = [];
  this.skillDash = null;
  this.mirrorImage = undefined;
  this.vending = null;
  this.vendingMachines = [];

  this.combo = createComboState();
  this.kills = 0;
  this.bossKills = 0;
  this.killsByMonster = {};
  this.damageLogMap.clear();
  this.incomingDamage.reset();

  this.zeny = 0;
  this.kafra = 0;
  this.chestsOpened = 0;
  this.altarCurses = [];
  this.altarsSpawned = 0;
  this.curseDifficultyCache = undefined;
  this.nextChestMessageAtMs = 0;
  this.lootGear = [];
  this.lootCards = [];
  this.lootEggs = [];
  this.noEgg = new Set<string>();
  if (config.pets) {
    for (const pet of PET_CATALOG) {
      if (config.pets.pets[pet.id]) this.noEgg.add(pet.id);
    }
  }
  this.lootJewels = [];
  this.lootBalls = [];
  this.mvpsDefeated = [];

  this.events = [];
  this.summary = null;
  if (config.stageId === 'endless') {
    const resolvedProgress =
      config.towerProgress ?? readTowerProgress(config.character['endless']) ?? undefined;
    const startFloor = config.towerStartFloor ?? resolvedProgress?.reached ?? 1;
    const maxFloor =
      config.towerMaxFloor ??
      Math.max(10, startFloor, (resolvedProgress?.best ?? 0) + 1);
    const comboReduction = Math.max(0, config.towerComboDecayReductionSec ?? 0);
    this.endless = createEndlessRuntime(startFloor, maxFloor, resolvedProgress, comboReduction, config.towerFloorsMode);
    this.combo = createComboState(this.endless.comboWindowMs);
  } else {
    this.endless = null;
  }

  const jobDef = getJob(config.character.promotion ?? config.character.job) ?? getJob(config.character.job);
  const jobRank = getJob(config.character.job)?.rank ?? 1;
  this.charJobLimit = jobLevelLimit(config.character, jobRank);
  // 上游 Iw 將關卡門檻換成角色所在的轉職階段，再與當局職業等級比較。
  this.charJobStageCap = (script.jobCap ?? Infinity) + jobRankOffset(stageJobRank(script.stageTier)) - jobRankOffset(jobRank);
  // 覺醒不重置 Job，故只改變衰減倍率，門檻仍使用一轉的連續等級。
  this.charJobDecay = canAwaken(config.character) &&
    (!isAwakened(config.character) || stageJobRank(script.stageTier) === 2) ? 0.5 : JOB_CAP_DECAY_BASE;
  this.playerBaseSpeed = jobDef?.speed ?? 140;

  // 固定本局資格。已選效果由局內複本持有，不能改寫城鎮角色。
  const hero = this.config.character;
  const unlocks = normalizeTalentPool(expeditionTalents(hero, hero.expedition?.talentLoadout), hero.promotion ?? hero.job, hero.jobLevel, hero.spec, hero);
  const knightTrial = config.knightTalentTrial;
  const initialSkills = config.testInitialSkills ?? (config.assassinTrial ? ASSASSIN_TRIALS[config.assassinTrial].starting
    : config.gunpowderBashTrial ? ['bash', 'magnum']
    : knightTrial ? [KNIGHT_TRIALS[knightTrial].skill]
      : config.wizardTalentsTrial ? wizardTrialStartingSkills(config.wizardTalentsTrial) : []);
  const officialPool = config.officialTalents ? officialTalentPool(hero.promotion ?? hero.job, hero.stats) : {};
  const hasOfficial = Object.keys(officialPool).length > 0;
  const talentPool = config.gunpowderBashTrial ? { ...unlocks, [GUNPOWDER_BASH.id]: talentCost(GUNPOWDER_BASH) }
    : knightTrial ? { ...unlocks, ...knightTrialPool(knightTrial, hero.stats.vit, initialSkills) } : { ...unlocks, ...officialPool };
  this.config = { ...this.config, character: { ...this.config.character, talents: { ...config.testInitialTalentEffects } } };
  // 1. 計算開場屬性
  this.recomputeStats(true);
  this.hp = this.stats.maxHp;
  runStartHooks(this.hookState, this.derived);

  // 2. 初始化成就 perk 次數
  this.perksLeft = { ...this.loadout.perks };

  // 3. 裝備基礎普攻技能（不佔主動技能槽）
  this.skills.push(createRuntimeSkillSlot(this.loadout.basicSkillId, true));

  // 職業、專精與裝備決定可學池，放逐不寫入局內道具或觸發黑名單。
  // 抽卡與續玩共用模式限制，避免學會讀檔時會被移除的技能。
  const pool = expeditionPool(config.character, this.loadout, this.derived.skillLevelSources)
    .filter(skill => this.isRunSkillAllowed(skill.id));
  const unlocked = !!config.achievementProgress && expeditionBanishAccess(config.achievementProgress).unlocked;
  this.config = { ...this.config, expeditionPlan: {
    ...resolveExpedition(pool, unlocked, config.character.expedition),
    ...(this.config.talentGrowthRules && { talentDraws: 0 }),
    ...(hasOfficial && { officialTalents: true as const }),
    ...(Object.keys(talentPool).length && { talentPool: { ...talentPool }, pickedTalents: {} }),
  } };

  if (this.endless) {
    this.events.push({
      type: 'tower_theme',
      block: this.endless.spec.block,
      themeId: this.endless.spec.themeId,
    });
  }

  // 6. 試玩及整合測試可直接以指定主動技能開局。
  this.assassinTrial = undefined;
  if (initialSkills.length) {
    for (const entry of initialSkills) {
      const id = typeof entry === 'string' ? entry : entry.id;
      const level = typeof entry === 'string' ? 1 : Math.max(1, entry.level ?? 1);
      if (this.isRunSkillAllowed(id) && ACTIVE_SKILL_SPECS[id] && !this.skills.some((s) => s.id === id)) {
        const slot = createRuntimeSkillSlot(id, false);
        slot.level = level;
        this.skills.push(slot);
        this.skillSlots.push(id);
      }
    }
  }

  // 7. 寵物發言（原作 schedule(1.2, () => petTalk.start())）
  if (this.config.character.pet) {
    const petId = this.config.character.pet;
    const sound = PET_SPEECH_SOUNDS[petId];
    this.scheduled.push({
      delayMs: 1200,
      fn: () => {
        const speech = petSpeechGreeting(this.petSpeech, this.elapsedMs, this.dead, this.petRng, sound);
        if (speech) this.emitPetSpeech(speech);
      },
    });
  }

  this.roomCombat = undefined;
  if (config.roomTrial) startRoom(this, 'fight', 0, 1);
  return this.getState();
}
