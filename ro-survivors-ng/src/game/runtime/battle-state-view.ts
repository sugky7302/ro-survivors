import { hasOfficialTalent } from '../progression/official-talent-cards';
import { IRONWALL_BASH } from '../talents/ironwall-bash';
import type { BattleBuffState, BattlePlayerState, BattlePlayerStatusState } from '../characters/player-state';
import type { BattleProjectileState, BattleZoneState } from '../combat/area-state';
import { PLAYER_COLLISION_RADIUS } from '../combat/battle-constants';
import { toPublicComboState } from '../combat/combo-system';
import type { ExpandedStatusId } from '../combat/status-effects/status-effect.constants';
import type { BattleEvent } from '../events/battle-event';
import { takeBattleEvents } from '../events/delivery';
import { toPublicPickupState } from '../loot/loot-system';
import type { BattleLootLedger } from '../loot/pickup-state';
import { toPublicEndlessState } from '../modes/endless-tower/endless-tower';
import { viewFestivalRare } from '../modes/festival';
import { MonsterTier } from '../monsters/monster.constants';
import { battlePetView } from '../pets/battle-pet';
import { lookupCast } from '../skills/casts/registry';
import { sharedSkillUpgrades, toPublicSkillSlot } from '../skills/skill-executor';
import type { BattleSkillDamageEntry } from '../skills/skill-state';
import { toPublicMonsterState } from '../spawning/wave-spawner';
import { ASSASSIN_TRIAL_MS } from '../talents/assassin-trials';
import { GUNPOWDER_BASH_TRIAL_MS } from '../talents/gunpowder-bash';
import { VENDING_LANDING_MS } from './battle-runtime-state';
import type { BattleSimulationContext } from './battle-simulation-context';
import type { BattleState } from './battle-state';
import { ROOM_MAX_SP, roomReservePercent, roomSkillSpCost, roomSp, roomTrackLoadout } from './room-tracks';
import { roomPractices } from './room-practice';

/** 本模組需要的單局狀態與回呼。 */
type BattleStateView = Pick<BattleSimulationContext,
  | 'affixPoolRules' | 'affixTierRules' | 'attackAnimMs' | 'autoSelectChests' | 'autoSelectSkills'
  | 'bankedChestCosts' | 'bankedLevels' | 'battlePet' | 'bossAttacks' | 'bossKills'
  | 'bossLootRules' | 'buffs' | 'buildDamageLogSnapshot' | 'castAnimMs' | 'castElement' | 'cheat'
  | 'altarCurses' | 'chestsOpened' | 'combo' | 'config' | 'damageLogMap' | 'dead' | 'deadTargetMultiHitRules' | 'derived' | 'difficulty' | 'mirrorImage' | 'elapsedMs' | 'endless' | 'events' | 'exp'
  | 'expNext' | 'expandedContent' | 'facingX' | 'facingY'
  | 'hitFlashMs' | 'hp' | 'invulnMs' | 'isBankMode' | 'kafra' | 'kills' | 'killsByMonster' | 'level'
  | 'loadout' | 'lootBalls' | 'lootCards' | 'lootEggs' | 'lootGear' | 'lootJewels' | 'lootUntilMs'
  | 'mapBounds' | 'monsterScalingRules' | 'monsters' | 'moving' | 'multiTargetRules' | 'mvpsDefeated'
  | 'overflowRules' | 'passiveRanks' | 'pendingLevelUps' | 'pendingPicker'
  | 'phase' | 'pickups' | 'playerStatusImmunityMs' | 'playerStatuses' | 'playerVx' | 'playerVy'
  | 'playerX' | 'playerY' | 'projectileTargetsRules' | 'projectiles' | 'revivesUsed' | 'shield'
  | 'skillAtomsRules' | 'skillLevelAffixRules' | 'skills'
  | 'stageMixPoolRules' | 'nativeEncounterRules' | 'stageRampRules' | 'stats' | 'storyActor' | 'summary' | 'toItemKeyedRunItems'
  | 'gearEffectRules' | 'gearEffectIds' | 'gearEffectState' | 'gearTriggers'
  | 'toPublicRunItemSlots' | 'vendingMachines' | 'waveState' | 'yggdrasilBrewUsed' | 'zeny' | 'zeroDamageSkillRules'
  | 'zones' | 'roomCombat' | 'charBaseExpGained'
>;

/** 提供頁面目前戰鬥及各局快捷設定的唯讀狀態。 */
export function getState(this: BattleStateView): BattleState {
  const activeBossIds: number[] = [];
  for (const m of this.monsters) {
    if (!m.dead && (m.tier === MonsterTier.Mini || m.tier === MonsterTier.Mvp)) activeBossIds.push(m.id);
  }
  const festival = viewFestivalRare(this.waveState.festivalRare, this.elapsedMs, this.waveState.script.stageId);
  const nextBoss = this.config.training || this.roomCombat ? undefined : this.waveState.script.bosses[this.waveState.nextBossIndex] ?? festival?.nextBoss;

  const ironwallShield = (this.config.knightTalentTrial === 'ironwall' || hasOfficialTalent(this.config.expeditionPlan, IRONWALL_BASH.id))
    ? this.config.expeditionPlan?.ironwall?.capacity : undefined;
  // 打靶時只借用練習副本的外觀、技能計時與特效，正式血量及所有戰績仍來自遠征。
  const practice = this.roomCombat?.view.shop && roomPractices.get(this.roomCombat);
  const display = practice?.preview ?? this;
  const tracks = this.roomCombat && roomTrackLoadout(display.skills);
  const player: BattlePlayerState = {
    characterId: this.config.character.id,
    ...(this.roomCombat && { sp: roomSp(display.skills), maxSp: ROOM_MAX_SP }),
    name: this.config.character.name,
    jobId: this.config.character.job,
    jobRank: this.derived.jobRank,
    promotionId: this.config.character.promotion,
    look: this.config.character.look,
    wornCosmetics: this.config.wornCosmetics ?? {},
    petId: this.config.character.pet,
    weaponItemId: this.loadout.weaponItemId,
    weaponType: this.loadout.weaponType,
    shieldItemId: this.loadout.shieldItemId,
    x: this.playerX,
    y: this.playerY,
    vx: this.playerVx,
    vy: this.playerVy,
    facingX: display.facingX,
    facingY: display.facingY,
    radius: PLAYER_COLLISION_RADIUS,
    hp: Math.max(0, Math.round(this.hp)),
    maxHp: this.stats.maxHp,
    shield: Math.max(0, Math.round(this.shield + (ironwallShield ?? 0))),
    ...(ironwallShield && { ironwallShield }),
    level: this.level,
    exp: Math.floor(this.exp),
    expNext: this.expNext,
    pendingLevelUps: this.pendingLevelUps,
    bankedLevels: this.bankedLevels,
    ...(this.bankedChestCosts.length > 0 && { bankedChests: this.bankedChestCosts.length }),
    bankMode: this.isBankMode(),
    invulnMs: Math.round(this.invulnMs),
    hitFlashMs: Math.round(this.hitFlashMs),
    attackAnimMs: Math.round(display.attackAnimMs),
    castAnimMs: Math.round(display.castAnimMs),
    castElement: display.castElement,
    moving: this.moving,
    dead: this.dead,
    revivesLeft: Math.max(0, this.stats.revives - this.revivesUsed),
    revivesUsed: this.revivesUsed,
    stats: this.stats,
    skills: display.skills.map((slot) => {
      const gearLevel = this.derived.skillLevelSources?.[slot.id]
        ? sharedSkillUpgrades(slot, display.skills, this.derived).gearLevel : undefined;
      const skill = toPublicSkillSlot(slot, gearLevel);
      if (!this.roomCombat) return skill;
      if (slot.isBasic) return { ...skill, spCost: 0, reservePercent: 0 };
      const track = tracks?.get(slot);
      // 三段計時在首次步進才建立。新學技能會直接進入詠唱，不能把建槽的暫存值顯示為冷卻。
      // 受擊技沿用自己的計時，沒有首次減免。出手次數可辨識同一步歸零又進入冷卻的瞬發技能。
      const readyOnLearn = this.config.phasedSkills && slot.readyOnLearn && !slot.phases && !lookupCast(slot.id)?.onPlayerHit;
      return {
        ...skill, casts: slot.casts, cooldownMs: readyOnLearn ? 0 : skill.cooldownMs,
        spCost: roomSkillSpCost(track), reservePercent: roomReservePercent(track),
      };
    }),
    passives: { ...this.passiveRanks },
    runItems: this.toItemKeyedRunItems(),
    runItemSlots: this.toPublicRunItemSlots(),
    buffs: this.buffs.map(
      (b): BattleBuffState => ({
        id: b.id,
        value: b.value,
        remainingMs: Math.max(0, Math.round(b.remainingMs)),
        durationMs: Math.round(b.durationMs),
        stacks: b.stacks,
      }),
    ),
    ...(this.playerStatuses.length > 0
      ? {
          statuses: this.playerStatuses.map(
            (s): BattlePlayerStatusState => ({
              id: s.id,
              remainingMs: Math.max(0, Math.round(s.remainingSec * 1000)),
              durationMs: Math.max(0, Math.round(s.durationSec * 1000)),
              stacks: s.stacks,
            }),
          ),
        }
      : {}),
    ...(Object.keys(this.playerStatusImmunityMs).length > 0
      ? {
          statusImmunityMs: Object.fromEntries(
            Object.entries(this.playerStatusImmunityMs).map(([id, ms]) => [
              id,
              Math.max(0, Math.round(ms ?? 0)),
            ]),
          ) as Partial<Record<ExpandedStatusId, number>>,
        }
      : {}),
    ...(this.expandedContent && this.yggdrasilBrewUsed ? { yggdrasilBrewUsed: true } : {}),
  };

  const loot: BattleLootLedger = {
    zeny: this.zeny,
    kafra: this.kafra,
    chestsOpened: this.chestsOpened,
    ...(this.altarCurses.length > 0 && { altarCurses: [...this.altarCurses] }),
    gear: [...this.lootGear],
    cards: [...this.lootCards],
    eggs: [...this.lootEggs],
    jewels: [...this.lootJewels],
    balls: [...this.lootBalls],
    mvpsDefeated: [...this.mvpsDefeated],
  };

  const damageLog = this.buildDamageLogSnapshot();
  const plate = this.roomCombat?.view.plate;

  return {
    phase: this.phase,
    ...(this.roomCombat && { roomCombat: {
      ...this.roomCombat.view, baseExpGained: this.charBaseExpGained,
      ...(plate && { plate: { ...plate, available: !plate.used && this.hp > 0 && this.hp < this.stats.maxHp } }),
    } }),
    ...(this.cheat && { cheat: this.cheat }),
    ...(this.overflowRules && { overflowRules: true as const }),
    ...(this.config.skillPoolRules !== false && { skillPoolRules: true as const }),
    ...(this.config.earlyExpRules !== false && { earlyExpRules: true as const }),
    ...(this.stageMixPoolRules && { stageMixPoolRules: true as const }),
    ...(this.gearEffectRules && { gearEffectRules: this.gearEffectRules }),
    ...(this.gearEffectIds.length > 0 && { gearEffectIds: this.gearEffectIds }),
    ...((this.gearEffectIds.length > 0 || this.gearTriggers.length > 0) && { gearEffectState: this.gearEffectState }),
    ...(this.nativeEncounterRules && { nativeEncounterRules: true as const }),
    ...(this.monsterScalingRules && { monsterScalingRules: true as const }),
    ...(this.projectileTargetsRules && { projectileTargetsRules: true as const }),
    ...(this.multiTargetRules && { multiTargetRules: true as const }),
    ...(this.config.phasedSkills && { phasedSkills: 1 as const }),
    ...(this.monsterScalingRules && this.config.monsterDefenseRules !== false && { monsterDefenseRules: 1 as const }),
    ...(this.config.mvpSkillRules && { mvpSkillRules: 1 as const }),
    ...(this.config.kaahiPostHitHealRules && { kaahiPostHitHealRules: 1 as const }),
    ...(this.config.dodgeCounterRules && { dodgeCounterRules: 1 as const }),
    ...(this.config.starSkillRules && { starSkillRules: 1 as const }),
    ...(this.config.expeditionPlan?.officialTalents && { officialTalents: 1 as const }),
    ...(this.config.talentGrowthRules && { talentGrowthRules: 1 as const }),
    ...(this.skillAtomsRules && { skillAtomsRules: this.skillAtomsRules }),
    ...(this.stageRampRules && { stageRampRules: true as const }),
    ...(this.config.damagePotionRules !== false && { damagePotionRules: true as const }),
    ...(this.config.chestRerollRules !== false && { chestRerollRules: true as const }),
    ...(this.bossLootRules && { bossLootRules: true as const }),
    ...(this.config.standaloneBalanceRules && { standaloneBalanceRules: true as const }),
    ...(this.config.combatBalanceRules && { combatBalanceRules: true as const }),
    ...(this.config.dynamicLevelRules && { dynamicLevelRules: true as const }),
    ...(this.config.monsterLevelRules && { monsterLevelRules: true as const }),
    ...(this.config.expansionGearRules && { expansionGearRules: true as const }),
    ...(this.affixPoolRules && { affixPoolRules: this.affixPoolRules }),
    ...(this.affixTierRules && { affixTierRules: true as const }),
    ...(this.skillLevelAffixRules && { skillLevelAffixRules: true as const }),
    ...(this.zeroDamageSkillRules && { zeroDamageSkillRules: true as const }),
    ...(this.deadTargetMultiHitRules && { deadTargetMultiHitRules: true as const }),
    ...(this.config.meatPickupRules !== false && { meatPickupRules: true as const }),
    difficulty: this.difficulty,
    autoPick: this.autoSelectSkills,
    autoChest: this.autoSelectChests,
    mapBounds: this.mapBounds,
    player,
    ...(this.battlePet && { pet: battlePetView(this.battlePet) }),
    ...(this.storyActor && { storyActor: this.storyActor }),
    ...(this.mirrorImage && { mirrorImage: { ...this.mirrorImage } }),
    ...(this.vendingMachines.length > 0 && {
      vendingMachines: this.vendingMachines.map(({ id, startedMs, skill, expiresMs }) => ({
        id, x: skill.x, y: skill.y, radius: skill.lureRadius,
        ageMs: this.elapsedMs - startedMs, remainingMs: Math.max(0, expiresMs - this.elapsedMs),
        fallProgress: Math.min(1, (this.elapsedMs - startedMs) / VENDING_LANDING_MS),
      })),
    }),
    monsters: this.monsters.map((monster) => {
      const state = toPublicMonsterState(monster, this.elapsedMs);
      if (this.roomCombat?.jumping === monster) return { ...state, bossElevation: this.roomCombat.elevation };
      const attack = this.bossAttacks.view(monster, this.elapsedMs);
      return attack ? { ...state, ...attack } : state;
    }),
    projectiles: display.projectiles.map(
      (p): BattleProjectileState => ({
        id: p.id,
        skillId: p.skillId,
        owner: p.owner,
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        radius: p.radius,
        angle: Math.atan2(p.vy, p.vx),
        pierceLeft: p.pierceLeft,
        ttlMs: Math.max(0, Math.round(p.ttlMs)),
        maxTtlMs: p.maxTtlMs,
        fx: p.fx,
        element: p.element,
        returning: p.returning,
      }),
    ),
    zones: display.zones.map(
      (z): BattleZoneState => ({
        id: z.id,
        skillId: z.skillId,
        owner: z.owner,
        kind: z.kind,
        x: z.x,
        y: z.y,
        radius: z.radius,
        ttlMs: Math.max(0, Math.round(z.ttlMs)),
        maxTtlMs: z.maxTtlMs,
        angle: z.orbitAngle,
        fx: z.fx,
        element: z.element,
      }),
    ),
    pickups: this.pickups.map(toPublicPickupState),
    combo: toPublicComboState(this.combo),
    wave: {
      stageId: this.waveState.script.stageId,
      mapId: this.waveState.script.mapId,
      stageTier: this.waveState.script.stageTier,
      elapsedMs: Math.round(this.elapsedMs),
      runLengthMs: (this.config.gunpowderBashTrial || this.config.wizardTalentsTrial) ? GUNPOWDER_BASH_TRIAL_MS
        : this.config.assassinTrial ? ASSASSIN_TRIAL_MS : this.waveState.script.runLengthSec * 1000,
      waveIndex: this.endless ? this.endless.spec.floor - 1 : this.waveState.waveIndex,
      hordeActive: this.waveState.hordeRemainingMs > 0,
      hordeRemainingMs: Math.round(this.waveState.hordeRemainingMs),
      nextBossIndex: this.waveState.nextBossIndex,
      nextBossId: nextBoss?.id ?? null,
      nextBossAtMs: nextBoss ? nextBoss.t * 1000 : null,
      activeBossIds,
      ...(festival && { festivalRitual: festival.festivalRitual }),
      mvpEnrageAtMs:
        this.waveState.mvpEnrageAtSec !== null
          ? Math.round(this.waveState.mvpEnrageAtSec * 1000)
          : null,
      mvpEnraged: this.waveState.mvpEnraged,
      lootUntilMs: this.lootUntilMs,
      kills: this.kills,
      bossKills: this.bossKills,
      killsByMonster: { ...this.killsByMonster },
    },
    loot,
    damageLog,
    pendingPicker: this.pendingPicker,
    summary: this.summary,
    ...(this.endless ? { endless: toPublicEndlessState(this.endless) } : {}),
  };
}

/** 取出本次尚未交付的戰鬥事件，並清空事件佇列。 */
export function drainEvents(this: BattleStateView): readonly BattleEvent[] {
  return takeBattleEvents(this);
}

/** 檢查尚未交給畫面的掉落事件，讓加速迴圈停在展示前。 */
export function hasPendingDropReveal(this: BattleStateView): boolean {
  return this.events.some((event) => event.type === 'drop_reveal');
}

// 每次記錄傷害都會增加 hits。讀檔會重建條目，不必儲存或還原快取。
const logViews = new WeakMap<object, BattleSkillDamageEntry>();

/** 重用未變動的技能紀錄。排序使用新陣列，避免改寫較早的插值畫面。 */
export function buildDamageLogSnapshot(this: BattleStateView): readonly BattleSkillDamageEntry[] {
  const result: BattleSkillDamageEntry[] = [];
  for (const entry of this.damageLogMap.values()) {
    let view = logViews.get(entry);
    if (!view || view.hits !== entry.hits) {
      view = {
        skillId: entry.skillId, totalDamage: Math.round(entry.totalDamage),
        hits: entry.hits, kills: entry.kills, maxHit: Math.round(entry.maxHit),
        sinceSec: entry.sinceSec, byPart: { ...entry.byPart },
      };
      logViews.set(entry, view);
    }
    result.push(view);
  }
  return result.sort((a, b) => this.damageLogMap.get(b.skillId)!.totalDamage - this.damageLogMap.get(a.skillId)!.totalDamage);
}
