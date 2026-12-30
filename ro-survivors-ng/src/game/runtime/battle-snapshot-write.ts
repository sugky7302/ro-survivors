import { captureBossPhase } from '../bosses/boss-phases';
import { encodeBossTreeSnapshot } from '../bosses/boss-tree-snapshot';
import { isTideElite } from '../bosses/deep_tide_rift/encounter';
import type { DamageNumberSeries } from '../events/combat';
import { BattlePickupKind } from '../events/loot';
import { gemIconForValue, type RuntimePickup } from '../loot/loot-system';
import { captureFestivalRare } from '../modes/festival';
import { MonsterTier } from '../monsters/monster.constants';
import { savePickerHand } from '../progression/run-picker-snapshot';
import { cloneRunData } from '../saves/clone-run-data';
import { capturePyramidMonster, capturePyramidPlayer } from '../saves/run-session/pyramid-snapshot';
import type { RunItemSnapshot, RunPlayerStatusSnapshot, RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import { BOSS_TREE_RULES, captureRunSnapshot } from '../saves/run-session/snapshot-codec';
import { SECOND_JOB_SKILLS } from '../skills/second-job-skills.catalog';
import { getSkillProgram } from '../skills/skill-programs.catalog';
import { isShamanCaster, type RuntimeMonster } from '../spawning/wave-spawner';
import { stageRegistry } from '../stages/gameplay-registry';
import { BattlePhase } from './battle-input';
import type { RuntimeProjectile } from './battle-runtime-state';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleSnapshotWrite = Pick<BattleSimulationContext,
  | 'assassinTrial' | 'affixLoadout' | 'affixPoolRules' | 'affixTierRules' | 'gearEffectRules' | 'gearEffectIds' | 'gearEffectState' | 'gearTriggers' | 'cardProcs' | 'derived' | 'aimX' | 'aimY' | 'autoSelectChests' | 'autoSelectSkills' | 'banishedIds' | 'bankedChestCosts' | 'bossAttacks' | 'bossKills'
  | 'bossLootRules' | 'buffs' | 'capturePyramidCombat'
  | 'capturePyramidModifiers' | 'captureSkillAtoms' | 'charBaseExpGained' | 'charJobExpGained'
  | 'charTrackBaseLevel' | 'altarCurses' | 'altarsSpawned' | 'cheat' | 'chestsOpened' | 'combo' | 'config' | 'damageLogMap' | 'deadTargetMultiHitRules' | 'difficulty' | 'mirrorImage' | 'elapsedMs' | 'endless' | 'exp' | 'expNext' | 'expandedContent'
  | 'facingX' | 'facingY' | 'focusedIds' | 'forgeLoadout' | 'hp' | 'incomingDamage' | 'invulnMs'
  | 'kills' | 'killsByMonster' | 'level' | 'lootBalls' | 'lootCards' | 'lootEggs' | 'lootGear'
  | 'lootJewels' | 'lootUntilMs' | 'monsterScalingRules' | 'monsters' | 'multiTargetRules' | 'mvpsDefeated'
  | 'nextEntityId' | 'overflowRules' | 'passiveRanks' | 'passives' | 'pendingChestCost' | 'pendingLevelUps'
  | 'pendingPicker' | 'perksLeft' | 'phase' | 'pickups' | 'playerStatusImmunityMs' | 'playerStatuses'
  | 'playerX' | 'playerY' | 'projectileTargetsRules' | 'projectiles' | 'revivesUsed' | 'rng'
  | 'runItemSlots' | 'scheduled' | 'secondJobSkillRules' | 'seed' | 'shield' | 'skillAtomsRules' | 'skillLevelAffixRules' | 'skillSlots' | 'skills' | 'stageMixPoolRules' | 'nativeEncounterRules'
  | 'stageRampRules' | 'waveState' | 'yggdrasilBrewUsed' | 'zeny' | 'zeroDamageSkillRules' | 'zones'
>;

/** 將目前進度、難度及自動選取設定封裝為可續玩的快照。 */
export function toSnapshot(this: BattleSnapshotWrite, savedAt = Date.now()): RunSnapshotV1 {
  const runItemMap = new Map<string, RunItemSnapshot>();
  for (const [slotId, entry] of this.runItemSlots) {
    runItemMap.set(slotId, { item: entry.item, vals: [...entry.vals], quality: entry.quality });
  }

  const killsMap = new Map<string, number>(Object.entries(this.killsByMonster));
  const dmgLog = new Map<string, Map<string, number>>();
  const dmgSince = new Map<string, number>();
  const dmgMax = new Map<string, number>();
  for (const [skillId, entry] of this.damageLogMap) {
    dmgLog.set(skillId, new Map(Object.entries(entry.byPart)));
    dmgSince.set(skillId, entry.sinceSec);
    dmgMax.set(skillId, entry.maxHit);
  }

  const pyramid = stageRegistry.resolve(this.waveState.script.stageId)?.expedition?.nativeCombatSnapshot === true;
  const activeBosses = this.monsters.filter((m) => !m.dead && (m.tier === MonsterTier.Mini || m.tier === MonsterTier.Mvp));
  const bosses = activeBosses.map((m) => {
    const moonBell = this.bossAttacks.snapshotBell(m, (guardian) => activeBosses.indexOf(guardian));
    const geffenEncounter = this.bossAttacks.snapshotGeffen(m);
    const goblinThrone = this.bossAttacks.snapshotThrone(m);
    const bossTree = encodeBossTreeSnapshot(this.bossAttacks.captureTree(m));
    return {
      id: m.defId,
      x: m.x,
      y: m.y,
      hp: Math.round(m.hp),
      maxHp: Math.round(m.maxHp),
      ...(m.bossPhase ? { bossPhase: m.bossPhase } : {}),
      ...(this.config.bossPhaseRules && captureBossPhase(m, this.elapsedMs)),
      ...(m.enraged ? { enraged: true } : {}),
      ...(pyramid ? { combat: this.capturePyramidCombat(m) } : {}),
      ...(moonBell ? { moonBell } : {}),
      ...(geffenEncounter ? { geffenEncounter } : {}),
      ...(goblinThrone ? { goblinThrone } : {}),
      ...(bossTree ? { bossTree } : {}),
    };
  });

  const hasActiveTree = (!!this.config.bossPhaseRules && activeBosses.length > 0) || bosses.some(({ bossTree }) => bossTree !== undefined) ||
    this.monsters.some((m) => !m.dead && ((isTideElite(m) && this.bossAttacks.hasTree(m)) ||
      isShamanCaster(m)));
  const activePickups = this.pickups.filter((p) => !p.dead);
  const pickups = activePickups.map((p) => ({
    kind: p.kind === BattlePickupKind.Gem ? p.gemIcon ?? gemIconForValue(p.value)
      : p.kind === BattlePickupKind.Gear ? 'loot' : p.kind === BattlePickupKind.Jewel ? 'drop' : p.kind,
    x: p.x,
    y: p.y,
    value: p.value,
    ...(pyramid ? { magnet: p.magnetizing, vacuum: p.vacuum } : {}),
    ...(p.itemId !== undefined || p.kind === BattlePickupKind.Ball ? { ref: p.itemId ?? 0 } : {}),
    ...(p.quality !== undefined ? { quality: p.quality } : {}),
    ...(p.jewelKey !== undefined ? { jewel: p.jewelKey } : {}),
    ...(p.ballIndex !== undefined ? { ball: p.ballIndex } : {}),
    ...(p.cursed ? { cursed: 1 } : {}),
    ...(p.guardIds ? { guards: [...p.guardIds] } : {}),
  }));

  const hunt = this.config.hunt;
  const rng = hunt && this.rng.capture?.();
  if (hunt && !rng) throw new Error('狩獵快照需要可保存的亂數來源。');
  return captureRunSnapshot(
    {
      stage: this.waveState.script.stageId,
      ...(this.waveState.fieldRoute && { fieldRoute: { ...this.waveState.fieldRoute } }),
      ...((hunt || this.waveState.fieldRoute) && this.config.fieldDiscoveryRules === 1 && { fieldDiscoveryRules: 1 as const }),
      ...((this.waveState.fieldRoute || this.damageLogMap.size > 0) && {
        skillCounts: Object.fromEntries(Array.from(this.damageLogMap, ([id, { hits, kills }]) => [id, { hits, kills }])),
      }),
      ...(this.overflowRules && { overflowRules: 1 as const }),
      ...(this.secondJobSkillRules && {
        secondJobSkillRules: 1 as const,
        endowQuake: this.buffs.find(({ id }) => id === SECOND_JOB_SKILLS.endowQuake.skill.id),
      }),
      ...(this.config.assassinTrial && this.assassinTrial && {
        assassinTrial: { id: this.config.assassinTrial, state: cloneRunData(this.assassinTrial) },
      }),
      ...(this.config.expeditionPlan?.officialTalents && this.assassinTrial && {
        assassinTalents: cloneRunData(this.assassinTrial),
      }),
      ...(this.config.expeditionPlan && { expeditionPlan: cloneRunData(this.config.expeditionPlan) }),
      ...(this.config.phasedSkills && { phasedSkills: 1 as const }),
      ...(this.monsterScalingRules && this.config.monsterDefenseRules !== false && { monsterDefenseRules: 1 as const }),
      ...(this.config.mvpSkillRules && { mvpSkillRules: 1 as const }),
      ...(this.config.kaahiPostHitHealRules && { kaahiPostHitHealRules: 1 as const }),
      ...(this.config.dodgeCounterRules && { dodgeCounterRules: 1 as const }),
      ...(this.config.starSkillRules && { starSkillRules: 1 as const }),
      ...(this.config.talentGrowthRules && { talentGrowthRules: 1 as const }),
      ...(this.config.skillPoolRules !== false && { skillPoolRules: 1 as const }),
      ...(this.config.earlyExpRules !== false && { earlyExpRules: 1 as const }),
      ...(this.stageMixPoolRules && { stageMixPoolRules: 1 as const }),
      ...(this.nativeEncounterRules && { nativeEncounterRules: 1 as const }),
      ...(this.monsterScalingRules && { monsterScalingRules: 1 as const }),
      ...(this.projectileTargetsRules && { projectileTargetsRules: 1 as const }),
      ...(this.multiTargetRules && { multiTargetRules: 1 as const }),
      ...(this.skillAtomsRules && { skillAtomsRules: this.skillAtomsRules }),
      ...((this.skillAtomsRules || hasActiveTree) && {
        skillAtomState: this.captureSkillAtoms(activeBosses, activePickups, hasActiveTree || !!this.waveState.fieldRoute || !!this.assassinTrial || !!this.config.wizardTalentsTrial || !!this.config.expeditionPlan?.wizardTalents),
      }),
      bossTreeRules: BOSS_TREE_RULES, bossTreeState: this.bossAttacks.captureTreeDirector(this.elapsedMs),
      ...(this.stageRampRules && { stageRampRules: 1 as const }),
      ...(this.waveState.script.arenaChallengeRules && { arenaChallengeRules: 1 as const }),
      ...(this.config.damagePotionRules !== false && { damagePotionRules: 1 as const }),
      ...(this.config.chestRerollRules !== false && { chestRerollRules: 1 as const }),
      ...(this.bossLootRules && { bossLootRules: 1 as const }),
      ...(this.config.standaloneBalanceRules && { standaloneBalanceRules: 1 as const }),
      ...(this.config.combatBalanceRules && { combatBalanceRules: 1 as const }),
      ...(this.config.dynamicLevelRules && { dynamicLevelRules: 1 as const }),
      ...(this.config.monsterLevelRules && { monsterLevelRules: 1 as const }),
      ...(this.config.expansionGearRules && { expansionGearRules: 1 as const }),
      ...(this.affixPoolRules && { affixPoolRules: this.affixPoolRules, affixLoadout: this.affixLoadout }),
      ...(this.affixTierRules && { affixTierRules: 1 as const }),
      ...(this.gearEffectRules && { gearEffectRules: this.gearEffectRules }),
      ...(this.gearEffectIds.length > 0 && { gearEffectIds: this.gearEffectIds }),
      ...((this.gearEffectIds.length > 0 || this.gearTriggers.length > 0 || this.cardProcs.length > 0 ||
        Object.values(this.gearEffectState.cooldowns).some(ms => ms > 0) ||
        this.derived.ext['hunterFlyChance'] || this.derived.ext['marionette']) && {
        gearEffectState: cloneRunData(this.gearEffectState),
      }),
      ...(this.skillLevelAffixRules && { skillLevelAffixRules: 1 as const }),
      ...(this.zeroDamageSkillRules && { zeroDamageSkillRules: 1 as const }),
      ...(this.deadTargetMultiHitRules && { deadTargetMultiHitRules: 1 as const }),
      ...(this.config.meatPickupRules !== false && { meatPickupRules: 1 as const }),
      ...(this.forgeLoadout && { forgeLoadout: this.forgeLoadout }),
      ...(this.cheat && { cheat: {
        ...this.cheat, ...(this.endless && {
          towerFloor: this.endless.spec.floor, towerScore: this.endless.score,
          towerHighest: this.endless.highestClearedFloor,
        }),
      } }),
      time: Number((this.elapsedMs / 1000).toFixed(3)),
      level: this.level,
      exp: Math.floor(this.exp),
      expNext: this.expNext,
      pendingLevelUps: this.pendingLevelUps,
      ...(this.bankedChestCosts.length > 0 && { banked: this.bankedChestCosts }),
      ...(this.autoSelectSkills ? { autoPick: 1 as const } : {}),
      ...(this.autoSelectChests ? { autoChest: 1 as const } : {}),
      ...(pyramid ? {
        pyramidPlayer: {
          ...capturePyramidPlayer(this.buffs, this.skills, this.invulnMs),
          ...(this.shield > 0 ? { shieldHp: this.shield } : {}),
        },
        ...(this.difficulty.totem === 1 || this.difficulty.caster === 1 ? { pyramidModifiers: this.capturePyramidModifiers() } : {}),
        ...(this.lootUntilMs !== null ? { closeAt: this.lootUntilMs / 1000 } : {}),
      } : {}),
      hp: Math.round(this.hp),
      zeny: this.zeny,
      kills: this.kills,
      bossKills: this.bossKills,
      chestsOpened: this.chestsOpened,
      ...(this.altarsSpawned > 0 && { altarsSpawned: this.altarsSpawned }),
      ...(this.altarCurses.length > 0 && { altarCurses: [...this.altarCurses] }),
      revivesUsed: this.revivesUsed,
      ...captureFestivalRare(this.waveState),
      mvpUntil: this.waveState.mvpEnrageAtSec ?? undefined,
      ...(this.lootUntilMs !== null ? { lootUntil: Number((this.lootUntilMs / 1000).toFixed(3)) } : {}),
      ...(this.combo.count > 0 || this.combo.best > 0
        ? {
            combo: {
              count: this.combo.count,
              tier: this.combo.tier,
              timerMs: Math.round(this.combo.timerMs),
              best: this.combo.best,
            },
          }
        : {}),
      nextEliteAt: this.waveState.nextEliteAtSec,
      ...((hunt || this.config.stageId === 'ant_nest') && this.config.bossPhaseRules && { bossPhaseRules: this.config.bossPhaseRules }),
      ...(this.config.storyController?.rescueRoute && { glastRoute: this.config.storyController.rescueRoute }),
      ...(hunt && rng && { hunt: { selection: hunt.selection, seed: this.seed >>> 0, rng } }),
      difficulty: { ...this.difficulty },
      expandedContent: this.expandedContent,
      ...(this.playerStatuses.length > 0
        ? {
            playerStatuses: this.playerStatuses.map(
              (s): RunPlayerStatusSnapshot => ({
                id: s.id,
                remainingMs: Math.max(0, Math.round(s.remainingSec * 1000)),
                durationMs: Math.max(0, Math.round(s.durationSec * 1000)),
                tickAccMs: Math.max(0, Math.round(s.tickAccSec * 1000)),
                stacks: s.stacks,
              }),
            ),
          }
        : {}),
      ...(this.expandedContent && Object.keys(this.playerStatusImmunityMs).length > 0
        ? {
            playerStatusImmunityMs: Object.fromEntries(
              Object.entries(this.playerStatusImmunityMs).map(([id, ms]) => [
                id,
                Math.max(0, Math.round(ms ?? 0)),
              ]),
            ),
          }
        : {}),
      ...(this.expandedContent && this.yggdrasilBrewUsed ? { yggdrasilBrewUsed: 1 as const } : {}),
      perks: {
        left: { ...this.perksLeft },
        banished: [...this.banishedIds],
        focused: [...this.focusedIds],
      },
      ...(this.mirrorImage && this.mirrorImage.expiresMs > this.elapsedMs && { mirrorImage: { ...this.mirrorImage } }),
      player: { x: this.playerX, y: this.playerY },
      charExp: {
        base: Math.round(this.charBaseExpGained),
        // 經驗折減關卡保留小數，續玩時才能重建相同的職業進度。
        job: this.waveState.script.jobCap === undefined ? Math.round(this.charJobExpGained) : this.charJobExpGained,
        level: this.charTrackBaseLevel,
        exp: this.config.character.exp,
      },
      weapons: this.skills.map((s) => ({
        id: s.id,
        history: s.history.map((h) => ({ ...h })),
        ...(s.id === SECOND_JOB_SKILLS.sightrasher.skill.id && s.castingMs > 0 && s.groundCast && {
          sightrasherCast: { remainingMs: s.castingMs, totalMs: s.castingTotalMs, ground: s.groundCast },
        }),
        ...(this.overflowRules && { overflow: {
          cooldownMs: Math.max(0, s.cooldownMs), maxCooldownMs: s.maxCooldownMs,
          ...(s.phases && { phases: { ...s.phases }, castingTotalMs: s.castingTotalMs, groundCast: s.groundCast }),
          casts: s.casts, echoes: s.echoes, ...(s.retrying && { retrying: true }),
        } }),
      })),
      // 測試、劇情與舊局可能直接取得技能，寫檔時補齊清單並保留原有被動槽順序。
      slots: [...this.skillSlots, ...this.skills
        .filter(skill => !skill.isBasic && !this.skillSlots.includes(skill.id)).map(skill => skill.id)],
      passives: Object.entries(this.passives),
      passiveRank: Object.entries(this.passiveRanks),
      runItems: runItemMap,
      runLoot: this.lootGear.map((gear) => ({ ...gear, id: gear.itemId ?? gear['id'] })),
      runCards: [...this.lootCards],
      runEggs: [...this.lootEggs],
      runJewels: [...this.lootJewels],
      runBalls: [...this.lootBalls],
      mvpsKilled: [...this.mvpsDefeated],
      bosses,
      pickups,
      killsBy: killsMap,
      dmgLog,
      dmgSince,
      dmgMax,
      incomingDamage: this.incomingDamage.snapshot(),
    },
    savedAt,
    {
      hand: savePickerHand(this.pendingPicker),
      levelUp: this.phase === BattlePhase.Picker && this.pendingPicker?.source !== 'altar',
      openingChest: this.pendingPicker?.source === 'chest',
      bankOpen: this.pendingPicker?.source === 'bank',
      openingCost: this.pendingChestCost,
    },
  );
}

/** 等待中的工作及持續技能保留命中需要的實體。已結束的普攻沿用原續玩範圍。 */
export function captureSkillAtoms(this: BattleSnapshotWrite, bosses: readonly RuntimeMonster[], pickups: readonly RuntimePickup[], force = false) {
  if (!force && !this.gearTriggers.length && !this.cardProcs.length && !this.skills.some((slot) => !slot.isBasic && getSkillProgram(slot.id, this.skillAtomsRules || 0)) &&
    !this.scheduled.some((item) => 'atom' in item) && !this.projectiles.some((projectile) => projectile.skillAtom) &&
    !(this.skillAtomsRules === 4 && this.zones.some((zone) => zone.skillId === 'call_spirits'))) {
    return undefined;
  }
  const groups = new Map<DamageNumberSeries, number>();
  const tasks = this.scheduled.flatMap((item) => {
    if (!('atom' in item)) return [];
    const series = 'source' in item.atom ? item.atom.source.series
      : item.atom.kind === 'hitFeedback' ? item.atom.event.numberSeries : undefined;
    if (series && !groups.has(series)) groups.set(series, groups.size);
    return [{ ...item, seriesGroup: series ? groups.get(series) : undefined }];
  });
  return {
    version: 1, seed: this.seed >>> 0, rng: this.rng.capture?.(),
    elapsedMs: this.elapsedMs, hp: this.hp, exp: this.exp, nextEntityId: this.nextEntityId,
    facingX: this.facingX, facingY: this.facingY, aimX: this.aimX, aimY: this.aimY,
    spawnAcc: this.waveState.spawnAcc, mvpClearUntilSec: this.waveState.mvpClearUntilSec,
    nextHordeAtSec: Number.isFinite(this.waveState.nextHordeAtSec) ? this.waveState.nextHordeAtSec : undefined,
    tasks, bossIds: bosses.map(({ id }) => id), pickupIds: pickups.map(({ id }) => id),
    monsters: this.monsters.filter((m) => !m.dead).map((m) => ({
      id: m.id, defId: m.defId, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, bornAtSec: m.bornAtSec,
      elite: m.elite, isT3Unit: m.isT3Unit, radius: m.radius, scale: m.scale, exp: m.exp, gemMult: m.gemMult,
      damage: m.damage, baseDamage: m.baseDamage, speedMult: m.speedMult, hitFlashMs: m.hitFlashMs,
      vx: m.vx, vy: m.vy, kx: m.kx, ky: m.ky, facingX: m.facingX, facingY: m.facingY,
      mvpClearAtSec: m.mvpClearAtSec, mvpSummon: m.mvpSummon, summonerId: m.summonerId,
      combat: { v: 1, ...capturePyramidMonster(m) },
      ...((isTideElite(m) || isShamanCaster(m)) && { bossTree: encodeBossTreeSnapshot(this.bossAttacks.captureTree(m)) }),
    })),
    zones: this.zones.filter((zone) => zone.skillId === 'summon_flora' ||
      (this.skillAtomsRules === 4 && zone.skillId === 'call_spirits')).map((zone) => ({
      ...zone, trapTriggers: undefined, healPerTick: undefined,
    })),
    ...(this.skillAtomsRules && this.skillAtomsRules >= 2 && { projectiles: captureAtomProjectiles(this.projectiles) }),
    player: {
      ...capturePyramidPlayer(this.buffs, this.skills, this.invulnMs),
      ...(this.shield > 0 && this.cardProcs.some(proc => proc.kind === 'shield') && { shieldHp: this.shield }),
    },
  };
}

/** 保存原子發出的投射物。拖曳中的目標以怪物 ID 表示。 */
function captureAtomProjectiles(projectiles: readonly RuntimeProjectile[]) {
  return projectiles.flatMap((projectile) => {
    if (!projectile.skillAtom || projectile.owner !== 'player') return [];
    const { hitIds, carry, owner: _owner, attackerId: _attacker, hitSound: _sound, skillAtom: _atom, ...fields } = projectile;
    return [{
      ...fields, hitIds: [...hitIds],
      carry: carry && { kind: carry.kind, multiplier: carry.multiplier,
        targets: Array.from(carry.targets, ([monster, offset]) => ({ id: monster.id, ...offset })) },
    }];
  });
}
