import { skillAtomSnapshotSchema } from '../skills/skill-atom-snapshot';
import { isGearInstance, type GearInstance } from '@entities/account-stash';
import { SECOND_JOB_SKILLS } from '@entities/skill';
import type { PerkId } from '@entities/achievement';
import { normalizeDifficulty, type DifficultyConfig } from '@entities/difficulty';
import { bossTreeDefinition } from '@entities/monster';
import { PET_CATALOG } from '@entities/pet';
import { festivalBallsFromSnapshot, restoreRunSnapshot, type RunSnapshotV1 } from '@entities/run-session';
import { EXPANDED_STATUS_IDS, getExpandedStatus, type ExpandedStatusId } from '@entities/status-effect';
import type { SkillGroundCast } from '../skills/skill-execution-host';
import { loadPickerHand, migrateUpgradeEntry, readPerkCount } from '../progression/run-picker-snapshot';
import { nonNegativeNumber, restorePyramidPlayer, restoreOverflowWeapon, snapshotRecord } from '../pyramid-snapshot';
import { FESTIVAL_RARE_BOSS, restoreFestivalRare } from '../spawning/festival-rare';
import { connectedWalkablePoints, nearestWalkablePoint } from '../nearest-walkable';
import { createBattlePet } from '../player/battle-pet';
import { createBattleReplayRng, createMulberry32 } from '../deterministic-rng';
import { bossDirectorSnapshotSchema } from '../bosses/boss-tree-snapshot';
import { THRONE_FINAL_AT_MS } from '../bosses/goblin-throne';
import { expRequiredForLevel } from '../battle-constants';
import {
  BattlePickerChoiceKind,
  type BattleInitConfig,
  type BattlePickerChoice,
  type BattleSkillUpgradeEntry,
  type BattleState,
} from '../battle-state';
import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from '@entities/skill';
import { type RuntimePickup, isGemIcon } from '../loot/loot-system';
import { createPickerState, passiveUpgradeLines } from '../progression/picker-system';
import { passiveBonuses, rollPassiveBonuses } from '../progression/passive-upgrade';
import { type RuntimeSkillSlot, applySkillUpgrade, createRuntimeSkillSlot } from '../skills/skill-executor';
import { type RuntimeMonster, createRuntimeMonster, T3_CASTER_INTERVAL_SEC, findCurrentWave } from '../spawning/wave-spawner';
import { RUN_PICKUP_KINDS } from './battle-runtime-state';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleSnapshotRestore = Pick<BattleSimulationContext,
  | 'addMonster' | 'addOrRefreshBuff' | 'advanceCharacterJob' | 'askSkillDeity' | 'autoSelectChests'
  | 'autoSelectDeity' | 'autoSelectSkills' | 'banishedIds' | 'bankedChestCosts' | 'bankedLevels' | 'bastion' | 'battlePet'
  | 'bossAttacks' | 'bossKills' | 'bossTreeRules' | 'buffs' | 'charBaseExpGained' | 'charJobExpGained'
  | 'charTrackBaseLevel' | 'cheat' | 'chestsOpened' | 'combo' | 'config' | 'damageLogMap' | 'deityCombatRules'
  | 'difficulty' | 'elapsedMs' | 'endless' | 'exp' | 'expNext' | 'expandedContent' | 'findBossMinion'
  | 'focusedIds' | 'getState' | 'hp' | 'incomingDamage' | 'init' | 'invulnMs' | 'isBankMode'
  | 'isRunSkillAllowed' | 'kills' | 'killsByMonster' | 'level' | 'loadout' | 'lootBalls' | 'lootCards'
  | 'lootEggs' | 'lootGear' | 'lootJewels' | 'lootUntilMs' | 'mapBounds' | 'mvpsDefeated' | 'nextEntityId'
  | 'noEgg' | 'openLevelPicker' | 'overflowRules' | 'passiveRanks' | 'passives' | 'pendingChestCost'
  | 'pendingLevelUps' | 'pendingPicker' | 'perksLeft' | 'phase' | 'pickups' | 'playerStatusImmunityMs'
  | 'playerStatuses' | 'playerX' | 'playerY' | 'recomputeStats' | 'resolveAutomaticPicker' | 'resolveRunItemSlot'
  | 'restorePassivePickerChoice' | 'restorePyramidCombat' | 'restorePyramidModifiers' | 'restoreSightrasherCast'
  | 'restoreSkillAtoms' | 'revivesUsed' | 'rng' | 'runItemSlots' | 'secondJobSkillRules' | 'shield'
  | 'skillDeityPending' | 'skillSlots' | 'skills' | 'soulCharge' | 'soulChargeAppliedAtMs' | 'spawnEncounterMinion'
  | 'stats' | 'victoryGraceMs' | 'waveState' | 'yggdrasilBrewUsed' | 'zeny'
>;

/** 還原本局已儲存的選項及規則版本。缺少版本時以舊規則續玩。 */
export function fromSnapshot(this: BattleSnapshotRestore, snapshot: RunSnapshotV1, config: BattleInitConfig): BattleState {
  const restored = restoreRunSnapshot(snapshot);
  const snap = restored.snapshot;
  const pyramid = snap.stage === 'pyramid';
  const directorState = (snap.bossTreeRules === 1 || snap.bossTreeRules === 2 || snap.bossTreeRules === 3 || snap.bossTreeRules === 4 || snap.bossTreeRules === 5 || snap.bossTreeRules === 6 || snap.bossTreeRules === 7 || snap.bossTreeRules === 8 || snap.bossTreeRules === 9 || snap.bossTreeRules === 10 || snap.bossTreeRules === 11 || snap.bossTreeRules === 12 || snap.bossTreeRules === 13 || snap.bossTreeRules === 14 || snap.bossTreeRules === 15 || snap.bossTreeRules === 16) && snap.stage !== 'endless'
    ? bossDirectorSnapshotSchema.parse(snap.bossTreeState) : undefined;
  const bossDirector = directorState && Math.abs(directorState.elapsedMs - snap.time * 1000) < 0.501
    ? directorState : undefined;
  const parsedAtoms = (snap.skillAtomsRules !== undefined || !!bossDirector) && skillAtomSnapshotSchema.safeParse(snap.skillAtomState);
  const savedAtoms = parsedAtoms && parsedAtoms.success && Math.abs(parsedAtoms.data.elapsedMs - snap.time * 1000) < 0.501
    ? parsedAtoms.data : undefined;

  const restoredDifficulty = snap.difficulty
    ? normalizeDifficulty(snap.difficulty as Partial<DifficultyConfig>)
    : config.difficulty;

  const locked = snap.forgeLoadout;
  const lockedGear = locked?.gear.filter(isGearInstance);
  const compatible = locked && lockedGear && lockedGear.length === locked.gear.length &&
    Object.values(locked.equipped).every((uid) => lockedGear.some((gear) => gear.uid === uid));
  this.init({
    ...config,
    ...(compatible && { character: { ...config.character, equipped: locked.equipped, runeWordChoice: locked.runeWordChoice },
      stash: { ...config.stash, inventory: lockedGear } }),
    forgeSkillRules: Boolean(compatible),
    legacyStarTide: Boolean(compatible && locked.relicRuneRules !== 1),
    stageId: snap.stage,
    ...(savedAtoms && { seed: savedAtoms.seed }),
    towerStartFloor: snap.cheat?.towerFloor ?? config.towerStartFloor,
    overflowRules: snap.overflowRules === 1,
    secondJobSkillRules: snap.secondJobSkillRules === 1,
    skillPoolRules: snap.skillPoolRules === 1,
    earlyExpRules: snap.earlyExpRules === 1,
    stageMixPoolRules: snap.stageMixPoolRules === 1,
    nativeEncounterRules: snap.nativeEncounterRules === 1,
    monsterScalingRules: snap.monsterScalingRules === 1,
    projectileTargetsRules: snap.projectileTargetsRules === 1,
    multiTargetRules: snap.multiTargetRules === 1,
    skillAtomsRules: snap.skillAtomsRules ?? false,
    bossTreeRules: bossDirector ? snap.bossTreeRules : false,
    stageRampRules: snap.stageRampRules === 1,
    arenaChallengeRules: snap.arenaChallengeRules === 1,
    damagePotionRules: snap.damagePotionRules === 1,
    chestRerollRules: snap.chestRerollRules === 1,
    deityCombatRules: snap.deityCombatRules === 1,
    bossLootRules: snap.bossLootRules === 1,
    standaloneBalanceRules: snap.standaloneBalanceRules === 1,
    expansionGearRules: snap.expansionGearRules === 1,
    affixPoolRules: snap.affixPoolRules ?? false,
    affixTierRules: snap.affixTierRules === 1,
    gearEffectRules: snap.gearEffectRules === 1,
    skillLevelAffixRules: snap.skillLevelAffixRules === 1,
    affixLoadout: snap.affixLoadout,
    zeroDamageSkillRules: snap.zeroDamageSkillRules === 1,
    deadTargetMultiHitRules: snap.deadTargetMultiHitRules === 1,
    meatPickupRules: snap.meatPickupRules === 1,
    difficulty: restoredDifficulty,
    expandedContent:
      typeof snap.expandedContent === 'boolean'
        ? snap.expandedContent
        : Boolean(config.expandedContent),
  });

  this.cheat = snap.cheat;
  if (this.endless && snap.cheat) {
    this.endless.score = snap.cheat.towerScore ?? 0;
    this.endless.highestClearedFloor = snap.cheat.towerHighest ?? 0;
  }
  this.elapsedMs = savedAtoms?.elapsedMs ?? Math.max(0, snap.time * 1000);
  if (bossDirector) this.bossAttacks.restoreTreeDirector(bossDirector);
  if (savedAtoms?.rng) this.rng = savedAtoms.rng.mode === 'lcg'
    ? createBattleReplayRng(savedAtoms.rng.state) : createMulberry32(savedAtoms.rng.state);
  const endow = snap.endowQuake;
  if (this.secondJobSkillRules && endow && endow.remainingMs > 0 && endow.value > 0) {
    this.addOrRefreshBuff(SECOND_JOB_SKILLS.endowQuake.skill.id, endow.value, endow.remainingMs);
  }
  this.level = Math.max(1, snap.level ?? 1);
  this.exp = Math.max(0, savedAtoms && Math.floor(savedAtoms.exp) === snap.exp ? savedAtoms.exp : snap.exp ?? 0);
  this.expNext = snap.expNext ?? expRequiredForLevel(this.level, this.config.earlyExpRules);
  this.pendingLevelUps = Math.max(0, snap.pendingLevelUps ?? 0);
  this.autoSelectSkills = snap.autoPick === 1;
  this.autoSelectChests = snap.autoChest === 1;
  this.autoSelectDeity = snap.autoDeity === 1;
  this.skillDeityPending = snap.skillDeityPending === 1;
  this.soulCharge = this.deityCombatRules && typeof snap.soulCharge === 'number' && Number.isSafeInteger(snap.soulCharge)
    ? Math.max(0, snap.soulCharge) : 0;
  this.soulChargeAppliedAtMs = this.elapsedMs;
  this.bankedLevels = this.isBankMode() ? this.pendingLevelUps : 0;
  if (this.isBankMode() && Array.isArray(snap.banked)) {
    this.bankedChestCosts = snap.banked
      .filter((cost): cost is number => typeof cost === 'number' && Number.isFinite(cost) && cost >= 0)
      .slice(0, 200);
  }
  this.zeny = Math.max(0, snap.zeny ?? 0);
  this.kills = Math.max(0, snap.kills ?? 0);
  this.bossKills = Math.max(0, snap.bossKills ?? 0);
  this.chestsOpened = Math.max(0, snap.chestsOpened ?? 0);
  this.revivesUsed = Math.max(0, snap.revivesUsed ?? 0);
  this.waveState.nextBossIndex = Math.max(0, snap.nextBoss ?? 0);
  this.waveState.t3CasterTimerSec = (Math.floor(snap.time / T3_CASTER_INTERVAL_SEC) + 1) * T3_CASTER_INTERVAL_SEC;
  if (snap.stage === 'louyang') {
    const scriptedBossCount = this.waveState.script.bosses.length;
    const rareWasSpawned = this.waveState.nextBossIndex > scriptedBossCount
      || snap.bosses.some((boss) => boss['id'] === FESTIVAL_RARE_BOSS)
      || Boolean(snap.mvpsKilled?.includes(FESTIVAL_RARE_BOSS));
    this.waveState.festivalRare = restoreFestivalRare(snap.festivalRare, rareWasSpawned);
    this.waveState.nextBossIndex = Math.min(scriptedBossCount, this.waveState.nextBossIndex);
  }
  this.waveState.waveIndex = findCurrentWave(this.waveState.script, snap.time).index;
  const savedMvpUntil = snap.mvpUntil ?? null;
  this.waveState.mvpEnrageAtSec = snap.stage === 'goblin_throne' && (savedMvpUntil ?? 0) < THRONE_FINAL_AT_MS / 1000
    ? null : savedMvpUntil;
  if (this.waveState.festivalRare?.position) this.waveState.mvpEnrageAtSec = null;
  if (typeof snap.lootUntil === 'number' && Number.isFinite(snap.lootUntil)) {
    this.lootUntilMs = Math.round(snap.lootUntil * 1000);
    this.victoryGraceMs = Math.max(0, this.lootUntilMs - this.elapsedMs);
  }
  if (snap.combo && typeof snap.combo === 'object') {
    const c = snap.combo;
    if (typeof c['count'] === 'number') this.combo.count = Math.max(0, Math.trunc(c['count']));
    if (typeof c['tier'] === 'number') this.combo.tier = Math.max(0, Math.trunc(c['tier']));
    if (typeof c['timerMs'] === 'number') this.combo.timerMs = Math.max(0, c['timerMs']);
    if (typeof c['best'] === 'number') this.combo.best = Math.max(this.combo.count, Math.trunc(c['best']));
  }
  if (snap.nextEliteAt !== undefined) {
    this.waveState.nextEliteAtSec = snap.nextEliteAt;
  }

  for (const id of Object.keys(this.perksLeft) as PerkId[]) {
    this.perksLeft[id] = readPerkCount(snap.perks?.['left'], id, this.perksLeft[id]);
  }
  const banished = snap.perks?.['banished'];
  if (Array.isArray(banished)) for (const id of banished) if (typeof id === 'string') this.banishedIds.add(id);
  const focused = snap.perks?.['focused'];
  if (Array.isArray(focused)) for (const id of focused) if (typeof id === 'string') this.focusedIds.add(id);

  const { isWalkable, width, height } = this.mapBounds;
  const point = pyramid && isWalkable
    ? nearestWalkablePoint(isWalkable, width, height, snap.player.x, snap.player.y) : snap.player;
  this.playerX = point.x;
  this.playerY = point.y;
  this.battlePet = createBattlePet(config.character.pet, config.pets, this.playerX, this.playerY, this.mapBounds, this.elapsedMs);
  this.charBaseExpGained = snap.charExp.base ?? 0;
  this.charJobExpGained = snap.charExp.job ?? 0;
  this.charTrackBaseLevel = snap.charExp.level ?? config.character.level;
  if (this.waveState.script.jobCap !== undefined) {
    this.advanceCharacterJob(this.charJobExpGained);
  }

  // 還原技能槽與升級歷程
  this.skills = [];
  for (const w of snap.weapons) {
    if (!this.isRunSkillAllowed(w.id)) continue;
    const isBasic = w.id === this.loadout.basicSkillId || Boolean(ACTIVE_SKILL_SPECS[w.id]?.tags.includes('basic'));
    const slot = createRuntimeSkillSlot(w.id, isBasic);
    for (const rawEntry of w.history) {
      if (rawEntry && typeof rawEntry === 'object') {
        const entry = rawEntry as BattleSkillUpgradeEntry;
        if (entry.aspect && typeof entry.amount === 'number') {
          applySkillUpgrade(slot, migrateUpgradeEntry(entry));
        }
      }
    }
    if (this.overflowRules) restoreOverflowWeapon(w['overflow'], slot);
    if (w.id === SECOND_JOB_SKILLS.sightrasher.skill.id) this.restoreSightrasherCast(slot, w['sightrasherCast']);
    this.skills.push(slot);
  }
  if (!this.skills.some((s) => s.isBasic)) {
    this.skills.unshift(createRuntimeSkillSlot(this.loadout.basicSkillId, true));
  }

  const pyramidPlayer = pyramid ? restorePyramidPlayer(snap.pyramidPlayer, this.skills) : undefined;
  if (savedAtoms && !pyramidPlayer) {
    const caster = restorePyramidPlayer(savedAtoms.player, this.skills);
    this.buffs = caster.buffs;
    this.invulnMs = caster.shieldMs;
  }
  if (pyramidPlayer) {
    this.buffs = pyramidPlayer.buffs;
    this.invulnMs = pyramidPlayer.shieldMs;
    const player = snapshotRecord(snap.pyramidPlayer);
    this.shield = nonNegativeNumber(player?.['shieldHp']);
    const bastion = snapshotRecord(player?.['bastion']);
    const remaining = nonNegativeNumber(bastion?.['remaining']);
    const remainingMs = nonNegativeNumber(bastion?.['remainingMs']);
    if (remaining > 0 && remainingMs > 0) {
      this.bastion = { remaining, absorbed: nonNegativeNumber(bastion?.['absorbed']), expiresMs: this.elapsedMs + remainingMs };
    }
  }
  this.skillSlots = snap.slots.filter((s): s is string => typeof s === 'string' && this.isRunSkillAllowed(s));

  // 還原被動技能
  this.passives = {};
  for (const [id, value] of snap.passives) {
    if (typeof id !== 'string') continue;
    const spec = PASSIVE_SKILL_SPECS[id];
    if (!spec) continue;
    if (typeof value === 'number' && Number.isFinite(value)) {
      this.passives[id] = value;
      continue;
    }
    const record = snapshotRecord(value);
    if (!record) continue;
    this.passives[id] = Object.fromEntries(Object.keys(spec.stats).flatMap((stat) => {
      const bonus = record[stat];
      return typeof bonus === 'number' && Number.isFinite(bonus) ? [[stat, bonus]] : [];
    }));
  }
  this.passiveRanks = {};
  for (const pair of snap.passiveRank) {
    if (typeof pair[0] === 'string' && typeof pair[1] === 'number') {
      this.passiveRanks[pair[0]] = pair[1];
    }
  }

  // 還原局內道具（相容原作槽位鍵 `{ item, vals, quality }` 與舊版道具鍵 `[itemId, { vals }]`）
  this.runItemSlots.clear();
  for (const [key, entry] of restored.runItems) {
    const vals = entry.vals.filter((v): v is number => typeof v === 'number');
    const rawItem = typeof entry['item'] === 'string' ? entry['item'] : key;
    const rawQuality = typeof entry['quality'] === 'number' ? Math.max(0, Math.trunc(entry['quality'])) : 0;
    const slotId = this.resolveRunItemSlot(key, rawItem);
    if (slotId) {
      this.runItemSlots.set(slotId, { item: rawItem, vals, quality: rawQuality });
    }
  }

  // 還原戰利品與統計
  this.lootGear = snap.runLoot.map((g) => g as unknown as GearInstance);
  this.lootCards = [...snap.runCards];
  this.lootEggs = [...(snap.runEggs ?? [])];
  for (const eggItemId of this.lootEggs) {
    for (const pet of PET_CATALOG) {
      if (pet.egg === eggItemId) this.noEgg.add(pet.id);
    }
  }
  this.lootJewels = (snap.runJewels ?? []).filter((j): j is string => typeof j === 'string');
  this.lootBalls = [...festivalBallsFromSnapshot(snap)];
  this.mvpsDefeated = [...(snap.mvpsKilled ?? [])];

  this.killsByMonster = {};
  for (const [mobId, count] of restored.killsBy) {
    this.killsByMonster[mobId] = count;
  }

  this.damageLogMap.clear();
  this.incomingDamage.restore(snap.incomingDamage);
  for (const [skillId, parts] of restored.dmgLog) {
    const byPart: Record<string, number> = {};
    let total = 0;
    for (const [part, val] of parts) {
      byPart[part] = val;
      total += val;
    }
    this.damageLogMap.set(skillId, {
      skillId,
      totalDamage: total,
      hits: total > 0 ? 1 : 0,
      kills: 0,
      maxHit: restored.dmgMax.get(skillId) ?? total,
      sinceSec: restored.dmgSince.get(skillId) ?? 0,
      byPart,
    });
  }

  // 還原場上 Boss 與拾取物
  const reachable = pyramid && isWalkable
    ? connectedWalkablePoints(isWalkable, width, height, this.playerX, this.playerY) : undefined;
  const restoredBosses: (RuntimeMonster | undefined)[] = [];
  const bossIds = savedAtoms?.bossIds.length === snap.bosses.length ? savedAtoms.bossIds : [];
  const pickupIds = savedAtoms?.pickupIds.length === snap.pickups.length ? savedAtoms.pickupIds : [];
  if (savedAtoms) this.nextEntityId = savedAtoms.nextEntityId;
  for (const [index, b] of snap.bosses.entries()) {
    const defId = typeof b['id'] === 'string' ? b['id'] : null;
    if (!defId) continue;
    const x = typeof b['x'] === 'number' && Number.isFinite(b['x']) ? b['x'] : this.playerX + 320;
    const y = typeof b['y'] === 'number' && Number.isFinite(b['y']) ? b['y'] : this.playerY;
    const position = reachable ? nearestWalkablePoint(reachable, width, height, x, y) : { x, y };
    const boss = createRuntimeMonster({
      id: bossIds[index] ?? this.nextEntityId++,
      defId,
      stats: this.waveState.script.bosses.find(({ id }) => id === defId)?.stats,
      ...position,
      elapsedSec: snap.time,
      difficulty: this.difficulty,
      stageTier: this.waveState.script.stageTier,
      gemExpMult: this.waveState.script.gemExpMult,
      elite: false,
    });
    if (boss) {
      if (typeof b['maxHp'] === 'number') boss.maxHp = Math.max(1, b['maxHp']);
      if (typeof b['hp'] === 'number') boss.hp = Math.max(1, Math.min(boss.maxHp, b['hp']));
      const bossPhase = b['bossPhase'];
      if (typeof bossPhase === 'number' && Number.isSafeInteger(bossPhase) && bossPhase > 0) {
        boss.bossPhase = bossPhase;
      }
      if (b['enraged'] === true) boss.enraged = true;
      if (pyramid) this.restorePyramidCombat(boss, b['combat'], this.bossTreeRules ? b['bossTree'] : undefined);
      restoredBosses[index] = boss;
      this.addMonster(boss);
    }
  }
  restoredBosses.forEach((boss, index) => {
    if (!boss) return;
    this.bossAttacks.restoreTree(boss, snap.bosses[index]?.['bossTree'], this.elapsedMs,
      this.config.isStory || this.endless ? undefined : this.waveState.script.stageId);
    this.bossAttacks.resumeBell(boss, snap.bosses[index]?.['moonBell'], this.elapsedMs, restoredBosses,
      Boolean(this.endless));
    if (snap.stage === 'goblin_throne') this.bossAttacks.resumeThrone(boss, snap.bosses[index]?.['goblinThrone']);
    if (!this.bossAttacks.hasTree(boss)) {
      this.bossAttacks.resumeGeffen(boss, snap.bosses[index]?.['geffenEncounter'], this.elapsedMs,
        (id, point, quiet) => this.spawnEncounterMinion(id, point, quiet));
    }
  });

  if (pyramid) {
    const shamanRules = bossTreeDefinition('t3_caster')?.minRules ?? Infinity;
    const haveSavedShamans = Number(this.bossTreeRules) >= shamanRules &&
      savedAtoms?.monsters.some(({ defId, isT3Unit }) => defId === 't3_caster' && isT3Unit === true);
    this.restorePyramidModifiers(snap, reachable, haveSavedShamans);
    if (this.lootUntilMs === null && typeof snap.closeAt === 'number' && Number.isFinite(snap.closeAt) && snap.closeAt >= 0
      && snap.bosses.length === 0 && this.waveState.nextBossIndex >= this.waveState.script.bosses.length) {
      this.lootUntilMs = Math.max(this.elapsedMs, snap.closeAt * 1000);
      this.victoryGraceMs = this.lootUntilMs - this.elapsedMs;
    }
  }

  for (const [index, p] of snap.pickups.entries()) {
    const rawKind = p['kind'];
    const gemIcon = isGemIcon(rawKind) ? rawKind : undefined;
    const kind = gemIcon ? 'gem' : rawKind === 'loot' ? 'gear' : rawKind === 'drop' ? 'jewel' : rawKind;
    if (typeof kind !== 'string' || !RUN_PICKUP_KINDS.has(kind)) continue;
    if (pyramid && (![p['x'], p['y']].every((value) => typeof value === 'number' && Number.isFinite(value))
      || (p['value'] !== undefined && nonNegativeNumber(p['value'], -1) < 0))) continue;
    const itemId = p['ref'] ?? p['itemId'];
    const jewel = p['jewel'] ?? p['jewelKey'];
    const ball = p['ball'] ?? p['ballIndex'];
    this.pickups.push({
      id: pickupIds[index] ?? this.nextEntityId++,
      kind: kind as RuntimePickup['kind'],
      x: typeof p['x'] === 'number' ? p['x'] : this.playerX,
      y: typeof p['y'] === 'number' ? p['y'] : this.playerY,
      value: typeof p['value'] === 'number' ? p['value'] : 0,
      ...(gemIcon && { gemIcon }),
      itemId: typeof itemId === 'number' ? itemId : undefined,
      quality: typeof p['quality'] === 'number' ? p['quality'] : undefined,
      jewelKey: typeof jewel === 'string' ? jewel : undefined,
      ballIndex: ball === 0 || ball === 1 || ball === 2 ? ball : undefined,
      magnetizing: pyramid && (p['magnet'] === true || (p['vacuum'] === undefined && this.lootUntilMs !== null && kind !== 'chest')),
      vacuum: pyramid && (p['vacuum'] === true || (p['vacuum'] === undefined && this.lootUntilMs !== null && kind !== 'chest')),
      dead: false,
    });
    if (kind === 'egg' && typeof itemId === 'number') {
      for (const pet of PET_CATALOG) {
        if (pet.egg === itemId) this.noEgg.add(pet.id);
      }
    }
  }

  // 重算屬性並還原 HP
  this.recomputeStats(false);
  this.hp = Math.max(1, Math.min(this.stats.maxHp, savedAtoms && Math.round(savedAtoms.hp) === snap.hp ? savedAtoms.hp : snap.hp ?? this.stats.maxHp));
  if (savedAtoms) this.restoreSkillAtoms(savedAtoms);
  restoredBosses.forEach((boss, index) => {
    if (!boss || !this.bossAttacks.hasTree(boss) || boss.defId !== 'kobold_leader') return;
    this.bossAttacks.resumeGeffen(boss, snap.bosses[index]?.['geffenEncounter'], this.elapsedMs,
      (id, point, quiet) => this.spawnEncounterMinion(id, point, quiet), this.findBossMinion);
  });

  // 擴充模式：還原玩家異常狀態、硬控免疫倒數與天地樹果釀觸發狀態
  this.playerStatuses = [];
  this.playerStatusImmunityMs = {};
  this.yggdrasilBrewUsed = this.expandedContent && snap.yggdrasilBrewUsed === 1;
  if (this.expandedContent) {
    const validIds = new Set<string>(EXPANDED_STATUS_IDS);
    if (Array.isArray(snap.playerStatuses)) {
      for (const entry of snap.playerStatuses) {
        if (
          typeof entry.id === 'string' &&
          validIds.has(entry.id) &&
          typeof entry.remainingMs === 'number' &&
          Number.isFinite(entry.remainingMs) &&
          entry.remainingMs > 0
        ) {
          const id = entry.id as ExpandedStatusId;
          const remainingSec = entry.remainingMs / 1000;
          const durationSec =
            typeof entry.durationMs === 'number' && Number.isFinite(entry.durationMs) && entry.durationMs > 0
              ? entry.durationMs / 1000
              : Math.max(remainingSec, getExpandedStatus(id).baseDurationSec);
          const tickAccSec =
            typeof entry.tickAccMs === 'number' && Number.isFinite(entry.tickAccMs) && entry.tickAccMs >= 0
              ? entry.tickAccMs / 1000
              : 0;
          const stacks =
            typeof entry.stacks === 'number' && Number.isFinite(entry.stacks) && entry.stacks >= 1
              ? Math.trunc(entry.stacks)
              : 1;
          this.playerStatuses.push({ id, remainingSec, durationSec, tickAccSec, stacks });
        }
      }
    }
    if (snap.playerStatusImmunityMs && typeof snap.playerStatusImmunityMs === 'object') {
      for (const [id, ms] of Object.entries(snap.playerStatusImmunityMs)) {
        if (validIds.has(id) && typeof ms === 'number' && Number.isFinite(ms) && ms > 0) {
          this.playerStatusImmunityMs[id as ExpandedStatusId] = ms;
        }
      }
    }
  }

  const hand = loadPickerHand(snap.hand);
  if (hand) {
    this.pendingPicker = createPickerState({
      ...hand,
      choices: hand.choices
        .filter((choice) => this.isRunSkillAllowed(choice.targetId))
        .map((choice) => this.restorePassivePickerChoice(choice)),
      rerollsLeft: this.perksLeft.reroll,
      rerollCardsLeft: hand.rerollCardsLeft ?? this.perksLeft.reroll_card,
      banishesLeft: this.perksLeft.banish,
      banishUpsLeft: hand.banishUpsLeft ?? this.perksLeft.banish_up,
      focusesLeft: this.perksLeft.focus,
      focusedIds: this.focusedIds,
      banishedIds: this.banishedIds,
    });
    this.phase = 'picker';
    this.pendingChestCost = hand.source === 'chest' ? hand.chestCost ?? 0 : 0;
  } else if (!(pyramidPlayer?.deityOpen && this.askSkillDeity()) && this.pendingLevelUps > 0 && !this.isBankMode()) {
    this.openLevelPicker('level');
  }
  this.resolveAutomaticPicker();
  return this.getState();
}

/** 舊快照的被動升級可能只存第一項效果，續戰時依已保存的選擇和累積值補全。 */
export function restorePassivePickerChoice(this: BattleSnapshotRestore, choice: BattlePickerChoice): BattlePickerChoice {
  if (choice.kind !== BattlePickerChoiceKind.Passive || (this.passiveRanks[choice.targetId] ?? 0) === 0) return choice;
  const spec = PASSIVE_SKILL_SPECS[choice.targetId];
  if (!spec) return choice;
  const current = passiveBonuses(spec.stats, this.passives[choice.targetId]);
  const bonuses = choice.passiveBonuses ?? rollPassiveBonuses(spec.stats, choice.amount ?? 1);
  return { ...choice, lines: passiveUpgradeLines(bonuses, current) };
}

/** 還原火之獵殺的剩餘詠唱時間和施放位置。 */
export function restoreSightrasherCast(this: BattleSnapshotRestore, slot: RuntimeSkillSlot, value: unknown): void {
  if (!value || typeof value !== 'object') return;
  const { remainingMs, totalMs, ground } = value as Partial<{
    remainingMs: number; totalMs: number; ground: SkillGroundCast;
  }>;
  if (typeof remainingMs !== 'number' || typeof totalMs !== 'number' ||
    !Number.isFinite(remainingMs) || !Number.isFinite(totalMs) || remainingMs <= 0 || remainingMs > totalMs ||
    !ground?.origin || !ground.area ||
    ![ground.origin.x, ground.origin.y, ground.area.x, ground.area.y, ground.area.radius].every(Number.isFinite) ||
    ground.area.radius <= 0) return;
  slot.castingMs = remainingMs;
  slot.castingTotalMs = totalMs;
  slot.groundCast = ground;
}
