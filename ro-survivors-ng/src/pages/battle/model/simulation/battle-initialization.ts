import { LATEST_SKILL_ATOMS_RULES } from '@entities/skill';
import { isGearInstance } from '@entities/account-stash';
import { readForgeState } from '@entities/item';
import { isSecondJobSkill } from '@entities/skill';
import { JOB_LEVEL_CAP, jobRankOffset } from '@entities/character';
import { normalizeDifficulty } from '@entities/difficulty';
import { getJob } from '@entities/job';
import { PET_CATALOG } from '@entities/pet';
import { stageJobRank } from '@entities/stage';
import { readTowerProgress } from '@entities/tower';
import { createEndlessRuntime } from '../endless-tower';
import { festivalRareAtStart } from '../spawning/festival-rare';
import { MonsterChaseNavigation } from '../spawning/monster-chase-navigation';
import { createBattlePet } from '../player/battle-pet';
import { createMulberry32 } from '../deterministic-rng';
import { PET_SPEECH_SOUNDS, createPetSpeechState, petSpeechGreeting } from '../player/pet-speech';
import { DEFAULT_MAP_BOUNDS, REGEN5_INTERVAL_SEC, expRequiredForLevel, maxSkillSlotsForRank } from '../battle-constants';
import { type BattleInitConfig, type BattleState } from '../battle-state';
import { createComboState } from '../combat/combo-system';
import { runStartHooks } from '../player/talent-hooks';
import { ACTIVE_SKILL_SPECS } from '@entities/skill';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { createWaveSpawnerState, resolveStageScript } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleInitialization = Pick<BattleSimulationContext,
  | 'affixLoadout' | 'affixPoolRules' | 'affixTierRules' | 'gearEffectRules' | 'aimX' | 'aimY' | 'attackAnimMs' | 'autoSelectChests'
  | 'autoSelectDeity' | 'autoSelectSkills' | 'banishedIds' | 'bankedChestCosts' | 'bankedLevels' | 'bastion' | 'battlePet'
  | 'bleedHealLeft' | 'bleedHealResetSec' | 'bossAttacks' | 'bossKills' | 'bossLootRules' | 'bossTreeRules'
  | 'buffs' | 'castAnimMs' | 'castElement' | 'charBaseExpGained' | 'charJobExpGained' | 'charJobLimit'
  | 'charJobProgress' | 'charJobStageCap' | 'charTrackBaseLevel' | 'cheat' | 'chestsOpened' | 'combo'
  | 'config' | 'damageLogMap' | 'dead' | 'deadTargetMultiHitRules' | 'deathTimerMs' | 'deityCombatRules'
  | 'deityDash' | 'derived' | 'difficulty' | 'elapsedMs' | 'emitPetSpeech' | 'endless' | 'events'
  | 'exp' | 'expNext' | 'expandedContent' | 'facingX' | 'facingY' | 'focusedIds' | 'forgeLoadout'
  | 'getState' | 'hitFlashMs' | 'hookState' | 'hp' | 'incomingDamage' | 'invulnMs' | 'isRunSkillAllowed'
  | 'kafra' | 'kills' | 'killsByMonster' | 'lastIceBurstShakeMs' | 'lastMeatAtSec' | 'level'
  | 'loadout' | 'lootBalls' | 'lootCards' | 'lootEggs' | 'lootGear' | 'lootJewels' | 'lootUntilMs'
  | 'mapBounds' | 'monsterNavigation' | 'monsterScalingRules' | 'monsters' | 'monstersById' | 'moving'
  | 'multiTargetRules' | 'mvpsDefeated' | 'nextChestMessageAtMs' | 'nextEntityId' | 'noEgg' | 'overflowRules'
  | 'passiveRanks' | 'passives' | 'pendingChestCost' | 'pendingLevelUps' | 'pendingPicker' | 'perksLeft'
  | 'petRng' | 'petSpeech' | 'phase' | 'pickups' | 'playerBaseSpeed' | 'playerStatusImmunityMs'
  | 'playerStatuses' | 'playerVx' | 'playerVy' | 'playerX' | 'playerY' | 'projectileTargetsRules'
  | 'projectiles' | 'provokedUntil' | 'recomputeStats' | 'regen5TimerSec' | 'revivesUsed' | 'rng'
  | 'runItemSlots' | 'ruwachHealCount' | 'ruwachHealUntil' | 'scheduled' | 'secondJobSkillRules'
  | 'seed' | 'shield' | 'skillAtomsRules' | 'skillDeityPending' | 'skillLevelAffixRules' | 'skillSlots'
  | 'skills' | 'soulCharge' | 'soulChargeAppliedAtMs' | 'stageMixPoolRules' | 'nativeEncounterRules' | 'stageRampRules'
  | 'stats' | 'stillTimeSec' | 'storyActor' | 'summary' | 'vending' | 'vendingMachines' | 'victoryGraceMs'
  | 'waveState' | 'yggdrasil' | 'yggdrasilBrewUsed' | 'zeny' | 'zeroDamageSkillRules' | 'zones'
>;

/** 初始化一局獨立戰鬥，重設前一局的選取設定。 */
export function init(this: BattleInitialization, config: BattleInitConfig): BattleState {
  const version = config.affixPoolRules;
  this.affixPoolRules = version === false ? undefined : version === 1 || version === true ? 1 : 2;
  this.skillLevelAffixRules = this.affixPoolRules !== undefined && config.skillLevelAffixRules !== false;
  // 只有帶旗標的新局使用詞綴階級；舊續玩與舊重播不帶此旗標。
  this.affixTierRules = this.affixPoolRules !== undefined && config.affixTierRules !== false;
  this.gearEffectRules = config.gearEffectRules !== false;
  const locked = this.affixPoolRules ? config.affixLoadout : undefined;
  const lockedGear = locked?.gear.filter(isGearInstance);
  if (locked && lockedGear && lockedGear.length === locked.gear.length) {
    config = {
      ...config,
      character: { ...config.character, equipped: locked.equipped, runeWordChoice: locked.runeWordChoice },
      stash: { ...config.stash, inventory: lockedGear },
    };
  }
  const equipped = config.character.equipped;
  const equipmentIds = new Set(Object.values(equipped));
  const gear = config.stash.inventory.filter(({ uid }) => equipmentIds.has(uid));
  const found = new Set(gear.map(({ uid }) => uid));
  this.affixLoadout = this.affixPoolRules ? structuredClone({
    equipped: Object.fromEntries(Object.entries(equipped).filter(([, uid]) => found.has(uid))),
    gear,
    runeWordChoice: config.character.runeWordChoice,
  }) : undefined;
  this.forgeLoadout = config.forgeSkillRules !== false && gear.some((entry) => readForgeState(entry))
    ? structuredClone({ equipped, gear, runeWordChoice: config.character.runeWordChoice,
      ...(!config.legacyStarTide && { relicRuneRules: 1 as const }) }) : undefined;
  this.config = this.forgeLoadout ? {
    ...config,
    character: { ...config.character, equipped: this.forgeLoadout.equipped, runeWordChoice: this.forgeLoadout.runeWordChoice },
    stash: { ...config.stash, inventory: gear.map((entry) => structuredClone(entry)) },
  } : config;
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
  this.deityCombatRules = config.deityCombatRules !== false;
  this.soulCharge = 0;
  this.soulChargeAppliedAtMs = 0;
  this.bossLootRules = config.bossLootRules !== false;
  this.zeroDamageSkillRules = config.zeroDamageSkillRules !== false;
  this.deadTargetMultiHitRules = config.deadTargetMultiHitRules !== false;
  this.expandedContent = Boolean(config.expandedContent);
  this.seed = config.seed ?? 0;
  this.rng = config.rng ?? createMulberry32(this.seed);
  this.bossTreeRules = config.stageId !== 'endless' && config.bossTreeRules !== false && (config.bossTreeRules === 1 || config.bossTreeRules === 2 || config.bossTreeRules === 3 || config.bossTreeRules === 4 || config.bossTreeRules === 5 || config.bossTreeRules === 6 || config.bossTreeRules === 7 || config.bossTreeRules === 8 || config.bossTreeRules === 9 || config.bossTreeRules === 10 || config.bossTreeRules === 11 || config.bossTreeRules === 12 || config.bossTreeRules === 13 || config.bossTreeRules === 14 || config.bossTreeRules === 15 ? config.bossTreeRules : 16);
  this.bossAttacks.reset(this.seed, this.bossTreeRules);
  // 寵物發言用獨立 RNG（原作 JH.say 用 oa()，不消耗戰鬥 RNG）。
  this.petRng = createMulberry32((this.seed ^ 0x6d2b79f5) >>> 0);
  this.petSpeech = createPetSpeechState();
  this.difficulty = normalizeDifficulty({ ...config.difficulty });

  // 模擬器自行解析腳本時也要帶入版本旗標，否則舊續玩與舊重播會拿到 mixPool。
  const script = resolveStageScript(config.stageId, this.expandedContent, this.stageMixPoolRules, this.monsterScalingRules,
    this.stageRampRules, config.arenaChallengeRules !== false, this.nativeEncounterRules);
  this.secondJobSkillRules = config.secondJobSkillRules !== false && this.expandedContent &&
    !config.isStory && config.stageId !== 'endless' && !script.isArena;
  const baseMobScale = config.standaloneBalanceRules && !config.isStory && !script.isArena && config.stageId !== 'endless'
    ? this.difficulty.easy === 1 ? 0.5 : 0.7
    : 1;
  this.waveState = createWaveSpawnerState({ ...script, baseMobScale }, this.difficulty);
  if (script.stageId === 'louyang' && !config.isStory) {
    this.waveState.festivalRare = festivalRareAtStart(this.seed, config.useIncense === true);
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
  this.autoSelectDeity = false;
  this.pendingChestCost = 0;
  this.skillDeityPending = false;

  this.nextEntityId = 1;
  this.monsters.length = 0;
  this.monstersById.clear();
  this.storyActor = undefined;
  this.projectiles = [];
  this.zones = [];
  this.pickups = [];
  this.scheduled = [];
  this.provokedUntil.clear();
  this.bastion = null;
  this.yggdrasil = null;
  this.deityDash = null;
  this.vending = null;
  this.vendingMachines = [];
  this.ruwachHealUntil = 0;
  this.ruwachHealCount = 0;

  this.combo = createComboState();
  this.kills = 0;
  this.bossKills = 0;
  this.killsByMonster = {};
  this.damageLogMap.clear();
  this.incomingDamage.reset();

  this.zeny = 0;
  this.kafra = 0;
  this.chestsOpened = 0;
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
  this.charJobLimit = JOB_LEVEL_CAP[jobRank];
  // 上游 Iw 將關卡門檻換成角色所在的轉職階段，再與當局職業等級比較。
  this.charJobStageCap = (script.jobCap ?? Infinity) + jobRankOffset(stageJobRank(script.stageTier)) - jobRankOffset(jobRank);
  this.playerBaseSpeed = jobDef?.speed ?? 140;

  // 1. 計算開場屬性
  this.recomputeStats(true);
  this.hp = this.stats.maxHp;
  runStartHooks(this.hookState, this.derived);

  // 2. 初始化成就 perk 次數
  this.perksLeft = { ...this.loadout.perks };

  // 3. 裝備基礎普攻技能（不佔主動技能槽）
  this.skills.push(createRuntimeSkillSlot(this.loadout.basicSkillId, true));

  // 4. 天賦賦予的起始攜帶技能
  const maxSlots = maxSkillSlotsForRank(this.derived.jobRank);
  for (const start of this.loadout.startSkills) {
    if (this.skillSlots.length >= maxSlots) break;
    if (ACTIVE_SKILL_SPECS[start.skill] && !this.skills.some((s) => s.id === start.skill)) {
      const slot = createRuntimeSkillSlot(start.skill, false);
      slot.level = Math.max(1, start.level);
      this.skills.push(slot);
      this.skillSlots.push(start.skill);
    }
  }

  // 5. 無盡之塔預選技能與初始主題事件（對齊 bundle YV / Xz）
  if (this.endless) {
    for (const skillId of config.towerProgress?.skills ?? []) {
      if (this.skillSlots.length >= maxSlots) break;
      if (!isSecondJobSkill(skillId) && ACTIVE_SKILL_SPECS[skillId] && !this.skills.some((s) => s.id === skillId)) {
        this.skills.push(createRuntimeSkillSlot(skillId, false));
        this.skillSlots.push(skillId);
      }
    }
    this.events.push({
      type: 'tower_theme',
      block: this.endless.spec.block,
      themeId: this.endless.spec.themeId,
    });
  }

  // 6. 僅供整合測試指定角色初始主動技能（未設定時不影響正式遊戲流程）
  if (config.testInitialSkills?.length) {
    for (const entry of config.testInitialSkills) {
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

  return this.getState();
}
