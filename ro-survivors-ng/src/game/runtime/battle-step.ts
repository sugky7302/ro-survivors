import { advanceRoomPlate } from './room-plate';
import { roomPractices } from './room-practice';
import { advanceRoom, checkRoomClear } from './room-combat';
import { interruptRoomCasts, regenerateRoomSp, tickRoomTracks } from './room-tracks';
import { demonstrateKnightTalent } from './battle-knight-trial';
import { advanceWizardTalent } from './battle-wizard-talents';
import { FIELD_DEADLINE_MS } from '../stages/first-expedition';
import { activeMirror, hitMirror } from '../skills/mirror-image';
import { ActionEvent } from '@engine';
import { spawnMoonBellGuardian } from '../bosses/payon_cave/moon-bell-guardian';
import { stageRegistry } from '../stages/gameplay-registry';
import { isTidePillar } from '../bosses/deep_tide_rift/encounter';
import { runSkillAtomTask } from '../skills/skill-atom-executor';
import { OVERFLOW_CRIT_BASE } from '../combat/combat-overflow';
import { canSpawnMonster, evaluateMonsterFlee } from '../monsters/monster-behaviors.rules';
import { bossAttackRate, MonsterTier } from '../monsters/monster.constants';
import { updateBattlePet } from '../pets/battle-pet';
import { BASE_CRIT_MULT } from '../combat/formulas';
import { MAX_STEP_SEC, MVP_TIMED_WINDOW_SEC, PLAYER_COLLISION_RADIUS, T3_BOSS_UP } from '../combat/battle-constants';
import { BattlePhase, type BattleInput } from './battle-input';
import type { BattleState } from './battle-state';
import { tickCombo } from '../combat/combo-system';
import { EXPEDITION_ITEM_BY_ID } from '../run-items/expedition-items';
import { needsStatusTick, tickMonsterStatuses } from '../combat/damage-pipeline';
import { runTickHooks } from '../talents/talent-hooks';
import { updatePickups } from '../loot/loot-system';
import { counterPlayerHit, tickSkillSlot } from '../skills/skill-executor';
import { tickWaveSpawner, updateMonstersMovementAndAttacks } from '../spawning/wave-spawner';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import { MONSTER_ATTACK_SFX_OPTIONS } from './battle-runtime-state';
import { advanceResolve, silentWatchShield, tickGearEffectState } from '../equipment/gear-effects/gear-effect-runtime';
import { tickAssassinTrial } from './battle-assassin-trials';
import type { AssassinBattleHost } from './assassin-battle-host';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleStep = AssassinBattleHost & Pick<BattleSimulationContext,
  | 'roomCombat' | 'hp' | 'seed' | 'zones' | 'skillDash' | 'vendingMachines' | 'moving' | 'playerVx' | 'playerVy'
  | 'canTargetMonster' | 'findEnemiesInRadius' | 'findSkillEnemyById' | 'dealSkillDamage'
  | 'training' | 'monstersById' | 'addMonster' | 'addOrRefreshBuff' | 'applyBleedHeal' | 'applyPlayerExpandedStatus' | 'applyRawDamageToMonster'
  | 'atomHost' | 'attackAnimMs' | 'bankedChestCosts' | 'bankedLevels' | 'battlePet' | 'bossAttacks'
  | 'buffs' | 'buildSkillHost' | 'buildTalentHookHost' | 'canCollectMeat' | 'castAnimMs' | 'castElement'
  | 'castPetSignature' | 'checkVictoryCondition' | 'coldBoltIceHitEmitted' | 'collectPickup'
  | 'runItemSlots' | 'combo' | 'config' | 'countBossMinions' | 'dead' | 'deathTimerMs' | 'derived' | 'difficulty'
  | 'dueActions' | 'mirrorImage' | 'elapsedMs' | 'emitShake' | 'endless' | 'events' | 'expandedContent' | 'facingX'
  | 'facingY' | 'findBossMinion' | 'finishBattle' | 'flushScheduledActions' | 'getBuffSnapshot'
  | 'getChestCost' | 'getPlayerStatusModifiers' | 'getState' | 'healPlayer' | 'hitFlashMs' | 'hurtPlayer' | 'invulnMs'
  | 'killMonster' | 'mapBounds' | 'monsterNavigation' | 'monsters' | 'nextEntityId' | 'openBankedPicker'
  | 'overflowRules' | 'phase' | 'pickups' | 'playerX' | 'playerY' | 'projectiles' | 'recomputeStats'
  | 'removeDeadMonsters' | 'resolveAutomaticPicker' | 'resolvePlayerPosition' | 'rng' | 'scheduled'
  | 'toSkillTargetRef' | 'skills' | 'spawnBossMinion' | 'spawnEncounterMinion' | 'spawnMonsterMinion' | 'stats' | 'stillTimeSec'
  | 'gearEffectRules' | 'gearEffectIds' | 'gearEffectState' | 'shield' | 'playerX' | 'playerY'
  | 'playerStatuses' | 'tickBuffs' | 'tickEndless' | 'tickPlayerStatuses' | 'tryOpenChest' | 'tickAltars' | 'touchAltar' | 'getSpawnDifficulty' | 'updateVending'
  | 'updateMonsterBehaviors' | 'updatePlayerMovement' | 'updatePlayerRegen' | 'updateProjectiles'
  | 'updateZones' | 'vending' | 'vendingMeleeHit' | 'victoryGraceMs' | 'waveState' | 'zeny'
>;

/** 推進一個固定模擬步，並在回傳前結算可自動選取的選單。 */
export function step(this: BattleStep, dtMs: number, input: BattleInput): BattleState {
  return advance.call(this, dtMs, input) ?? this.getState();
}

/** 倍速中間步只交付下一步尋路需要的座標。選卡或結算時宿主須立即讀完整狀態。 */
export function stepIntermediate(this: BattleStep, dtMs: number, input: BattleInput) {
  advance.call(this, dtMs, input);
  return { x: this.playerX, y: this.playerY, phase: this.phase };
}

/** 完成固定步的所有副作用，保留手動開啟選卡時已建立的畫面。 */
function advance(this: BattleStep, dtMs: number, input: BattleInput): BattleState | undefined {
  if (this.phase === BattlePhase.Victory || this.phase === BattlePhase.Defeat || this.phase === BattlePhase.Paused || this.phase === BattlePhase.Picker) {
    return;
  }

  const clearedRoom = this.roomCombat?.view.cleared;

  // 允許手動打開累積升級（Bank）選單
  if (!clearedRoom && input.openBank && (this.bankedLevels > 0 || this.bankedChestCosts.length > 0)) {
    return this.openBankedPicker();
  }

  const clampedDtSec = Math.min(MAX_STEP_SEC, Math.max(0, dtMs / 1000));
  const clampedDtMs = clampedDtSec * 1000;
  if (clampedDtMs <= 0) return;

  // 1. 若玩家已死亡，倒數 1.4 秒後結算敗北
  if (this.dead) {
    this.deathTimerMs -= clampedDtMs;
    if (this.deathTimerMs <= 0) {
      this.finishBattle(false, false);
    }
    return;
  }

  const store = this.roomCombat;
  const practice = store?.view.shop && roomPractices.get(store);
  if (store && practice) {
    // 商店只允許行走與隔離練習。保留遠征的冷卻、增益、靜止時間及生命，不讓停留時間換取戰力。
    const still = this.stillTimeSec;
    this.updatePlayerMovement(clampedDtSec, input, this.getBuffSnapshot());
    this.stillTimeSec = still;
    practice.advance(this, clampedDtMs);
    store.view.shop = practice.view;
    return;
  }

  if (this.roomCombat) regenerateRoomSp(this.skills, clampedDtMs);

  // 2. 推進場內計時與排程動作
  this.coldBoltIceHitEmitted = false;
  this.training?.tick(this);
  this.elapsedMs += clampedDtMs;
  const gift = this.derived.ext['xmasGiftHeal'];
  if (!clearedRoom && gift && this.elapsedMs % 20000 < clampedDtMs) {
    this.pickups.push({
      id: this.nextEntityId++, kind: 'meat', x: this.playerX + 70, y: this.playerY, value: this.stats.maxHp * gift,
      magnetizing: false, vacuum: false, dead: false,
    });
  }
  if (this.waveState.fieldRoute && this.elapsedMs >= FIELD_DEADLINE_MS - 1e-6) {
    this.elapsedMs = FIELD_DEADLINE_MS;
    // 截止前已擊殺 MVP 的撿寶寬限期仍算勝利，逾時則只保留一般掉落。
    this.finishBattle(this.victoryGraceMs !== null, false);
    return;
  }
  if (this.mirrorImage && (this.dead || this.elapsedMs >= this.mirrorImage.expiresMs + 250)) this.mirrorImage = undefined;
  const rescue = this.config.storyController?.rescueRoute;
  if (rescue && 'deadlineMs' in rescue && this.elapsedMs >= rescue.deadlineMs) {
    this.events.push({ type: 'announce', key: 'stage.glastRescue.timeout' });
    this.finishBattle(false, false);
    return;
  }
  const elapsedSec = this.elapsedMs / 1000;
  this.invulnMs = Math.max(0, this.invulnMs - clampedDtMs);
  this.hitFlashMs = Math.max(0, this.hitFlashMs - clampedDtMs);
  this.attackAnimMs = Math.max(0, this.attackAnimMs - clampedDtMs);
  this.castAnimMs = Math.max(0, this.castAnimMs - clampedDtMs);
  if (this.castAnimMs <= 0) this.castElement = undefined;

  // 排程內的擊殺與本步施放的擊殺都從完整的連擊時限開始。
  tickCombo(this.combo, clampedDtMs);
  const firstNewProjectileId = this.nextEntityId;
  if (!clearedRoom) {
    this.flushScheduledActions(clampedDtMs);
    if (this.config.wizardTalentsTrial || this.config.expeditionPlan?.wizardTalents) advanceWizardTalent(this);
    this.updateVending();
  }

  // 3. 推進增益 buff（若 agiDex 狀態變更則重算屬性）
  const hadAgiDex = this.getBuffSnapshot().agiDex;
  this.tickBuffs(clampedDtMs);
  // 裝備效果：推進冷卻與計時，並在靜止足夠時給護盾（靜默守望）。
  tickGearEffectState(this.gearEffectState, clampedDtMs, this.stillTimeSec * 1000);
  if (this.gearEffectRules === 2 && this.gearEffectIds.includes('resolve')) {
    advanceResolve(this.gearEffectState, clampedDtMs);
  }
  const watchShield = silentWatchShield(
    this.gearEffectState, this.gearEffectIds, this.stillTimeSec * 1000, this.stats.maxHp, this.gearEffectRules || 1,
  );
  if (watchShield > 0) {
    this.shield = Math.max(this.shield, watchShield);
    this.events.push({ type: 'fx', x: this.playerX, y: this.playerY, radius: 40, fx: 'fx_blessing', durationMs: 320 });
  }
  const buffSnap = this.getBuffSnapshot();
  if (buffSnap.agiDex !== hadAgiDex) {
    this.recomputeStats(false);
  }

  // 清房後可依點地路徑走向門前。時鐘與冷卻照常推進，可啟動石板，不觸發戰鬥或第二次結算。
  if (clearedRoom) {
    this.updatePlayerMovement(clampedDtSec, input, buffSnap);
    if (store?.view.plate) advanceRoomPlate(this, store.view, clampedDtMs);
    const skillHost = this.buildSkillHost(buffSnap);
    tickRoomTracks(this.skills, clampedDtMs, skillHost, 'silenced', () => false);
    if (this.battlePet) {
      updateBattlePet(this.battlePet, {
        x: this.playerX, y: this.playerY, facingX: this.facingX, facingY: this.facingY,
        dtSec: clampedDtSec, now: this.elapsedMs, bounds: this.mapBounds, pickups: [],
        pickupRadius: 0, collect: () => undefined, cast: () => false,
      });
    }
    return;
  }

  // 3b. 擴充模式：推進玩家身上的異常狀態與硬控免疫倒數
  if (this.expandedContent || this.playerStatuses.length) {
    this.tickPlayerStatuses(clampedDtMs, clampedDtSec, buffSnap);
    if (this.dead) return;
  }
  const playerStatusMods = this.getPlayerStatusModifiers();

  // 4. 玩家移動與邊界／可行走夾限
  this.updatePlayerMovement(clampedDtSec, input, buffSnap, playerStatusMods);

  // 5. 再生（持續再生、靜止／移動再生、每 5 秒 regen5）
  this.updatePlayerRegen(clampedDtSec, buffSnap, playerStatusMods);
  if (store?.view.plate) advanceRoomPlate(this, store.view, clampedDtMs);

  // 6. 連擊倒數

  // 7. 推進全技能冷卻／詠唱／釋放（硬控中完全無法施放與普攻；沉默僅保留基本攻擊）
  /** 本步和延遲觸發都讀取當前怪物，排除尚未離開陣列的死怪與暫時不可攻擊的目標。 */
  const hasEnemy = () => this.monsters.some(monster => monster.hp > 0 && this.canTargetMonster(monster));
  runTickHooks(this.buildTalentHookHost(buffSnap), clampedDtSec);
  if (!playerStatusMods?.incapacitated) {
    const skillHost = this.buildSkillHost(buffSnap);
    if (!playerStatusMods?.cannotCastSkills) demonstrateKnightTalent(this, skillHost);
    if (this.assassinTrial) tickAssassinTrial(this, skillHost, !!playerStatusMods?.cannotCastSkills);
    const mode = playerStatusMods?.cannotCastSkills ? 'silenced' : 'normal';
    if (this.roomCombat) {
      tickRoomTracks(this.skills, clampedDtMs, skillHost, mode, hasEnemy);
    } else {
      for (const slot of this.skills) tickSkillSlot(slot, clampedDtMs, skillHost, mode);
    }
  }

  // 8. 推進波次、頭目、精英、獸潮、MVP 狂暴與 Tier 3（無盡之塔由樓層系統接管）
  const encounter = stageRegistry.resolve(this.waveState.script.stageId)?.encounter;
  if (this.roomCombat) {
    // 補怪可能在上一次出手的同一步發生，必須先取消尚未完成的起手。
    if (!hasEnemy()) interruptRoomCasts(this.skills);
    if (!this.roomCombat.practiceTarget) advanceRoom(this, this.roomCombat, clampedDtMs);
    if (this.dead) return;
  } else if (this.endless) {
    this.tickEndless(clampedDtMs, clampedDtSec);
  } else if (!this.training && rescue?.phase !== 'duel' && rescue?.phase !== 'throne') {
    tickWaveSpawner(this.waveState, {
      elapsedSec,
      dtSec: clampedDtSec,
      playerX: this.playerX,
      playerY: this.playerY,
      bounds: this.mapBounds,
      difficulty: this.getSpawnDifficulty(),
      ...(this.config.knightTalentTrial && { ordinarySpawnRange: [145, 240] }),
      isStory: Boolean(this.config.isStory),
      escort: rescue?.phase === 'escort',
      lootGraceActive: this.victoryGraceMs !== null,
      holdThroneSpawns: Boolean(encounter?.deferredMvpClock)
        && this.monsters.some((monster) => this.bossAttacks.throneHoldsSpawns(monster)),
      monsters: this.monsters,
      rng: this.rng,
      nextMonsterId: () => this.nextEntityId++,
      addMonster: (monster) => {
        if (!canSpawnMonster(monster.defId, this.monsters)) {
          return;
        }
        this.addMonster(monster);
        this.events.push({
          type: 'monster_spawn',
          monsterId: monster.id,
          defId: monster.defId,
          tier: monster.tier,
          elite: monster.elite,
          x: monster.x,
          y: monster.y,
        });
      },
      onBossAnnounce: (defId, tier, x, y) => {
        this.events.push({ type: 'boss_announce', defId, tier, x, y });
      },
      onDismissShaman: (monster) => this.killMonster(monster),
      emitBattleEvent: (event) => this.events.push(event),
      onBossEnrage: (monster) => {
        this.events.push({ type: 'boss_enrage', monsterId: monster.id, defId: monster.defId });
      },
      onAnnounce: (key, args) => {
        this.events.push({ type: 'announce', key, ...(args ? { args } : {}) });
      },
      onHordeAnnounce: (durationMs) => {
        this.events.push({ type: 'horde_announce', durationMs });
      },
      onMeteorHurtPlayer: (hpFraction) => {
        this.hurtPlayer(this.stats.maxHp * hpFraction, undefined, true, undefined, { kind: 'meteor' });
      },
      onMeteorImpact: (mx, my, radius, hpFraction) => {
        this.emitShake(150, 4);
        if (Math.hypot(this.playerX - mx, this.playerY - my) < radius) {
          this.hurtPlayer(this.stats.maxHp * hpFraction, undefined, true, undefined, { kind: 'meteor' });
        }
        // 原作 `Co.meteorRain`：落地時擊殺半徑內非頭目怪物（`h.def.boss || this.killEnemy(h)`）
        for (const target of [...this.monsters]) {
          if (target.dead || target.tier !== MonsterTier.Normal) continue;
          if (Math.hypot(target.x - mx, target.y - my) <= radius) {
            this.killMonster(target);
          }
        }
      },
      emitFx: (x, y, radius, fx, durationMs) => {
        this.events.push({ type: 'fx', x, y, radius, fx, durationMs });
      },
      emitSfx: (sound, volume) => {
        this.events.push({ type: 'sfx', sound, volume });
      },
    });
  }

  // 9. 推進怪物異常狀態與 DoT 結算
  const easyMode = this.difficulty.easy === 1;
  for (const m of this.monsters) {
    if (m.dead || !needsStatusTick(m.statuses)) continue;
    const dotTicks = tickMonsterStatuses({
      statuses: m.statuses,
      dtMs: clampedDtMs,
      stats: this.stats,
      derived: this.derived,
      buffs: buffSnap,
      monsterIsBoss: m.tier !== MonsterTier.Normal,
      easyMode,
      holdDots: this.bossAttacks.isHidden(m, this.elapsedMs),
      burnCritAdjustment: this.overflowRules ? BASE_CRIT_MULT - OVERFLOW_CRIT_BASE : 0,
      rng: this.rng,
    });
    for (const tick of dotTicks) {
      if (m.dead) break;
      const before = m.hp;
      // 原關卡以數萬生命的首領校準持續傷害，短王房每次異常扣血以最大生命的 0.75% 為限。
      const amount = m === this.roomCombat?.boss ? Math.min(tick.amount, Math.ceil(m.maxHp * 0.0075)) : tick.amount;
      this.applyRawDamageToMonster(m, amount, tick.crit, tick.skillId, undefined, tick.status);
      if (tick.bleedHeal > 0) {
        const fraction = this.config.bossPhaseRules && m.tier !== MonsterTier.Normal && tick.amount > 0
          ? Math.min(1, (before - m.hp) / tick.amount) : 1;
        if (fraction > 0) this.applyBleedHeal(tick.bleedHeal * fraction);
      }
    }
  }

  // 10. 怪物移動、分離、近戰與遠程攻擊
  // 10a. 低血逃跑（原作 Co.updateEnemies：`p.def.flee && p.hp <= p.maxHp * at` → killEnemy）
  for (const monster of this.monsters) {
    if (monster.dead) continue;
    const flee = evaluateMonsterFlee({ def: monster.def, hp: monster.hp, maxHp: monster.maxHp });
    if (flee.shouldFlee) this.killMonster(monster);
  }

  // 同步驟共用落點，但每隻怪仍須確認前一擊是否已擊破分身。
  const image = this.mirrorImage;
  const mirrorTarget = image && { x: image.x, y: image.y, speed: 1, mirror: image };
  if (!this.roomCombat?.practiceTarget && (!this.training || this.training.activeCombat)) updateMonstersMovementAndAttacks(this.monsters, {
    dtSec: clampedDtSec,
    dtMs: clampedDtMs,
    playerX: this.playerX,
    playerY: this.playerY,
    playerDead: this.dead || this.buffs.some(({ id }) => id === 'hidden' || id === 'advancedChase'),
    bounds: this.mapBounds,
    navigation: this.monsterNavigation,
    nowMs: this.elapsedMs,
    difficulty: this.getSpawnDifficulty(),
    poisonSlow: this.stats.poisonSlow,
    rng: this.rng,
    updateBossAttack: (monster) => !this.roomCombat && this.bossAttacks.update(monster, {
      nowMs: this.elapsedMs,
      bounds: this.mapBounds,
      gcdMultiplier: this.endless && monster.tier === MonsterTier.Mvp ? 0.7 : 1,
      bossPhaseRules: this.config.bossPhaseRules,
      huntVersion: this.config.hunt?.selection.version,
      cadence: bossAttackRate(monster, this.elapsedMs) *
        (!this.endless && this.waveState.script.stageTier >= 3 && this.difficulty.bossUp === 1 ? T3_BOSS_UP.cadence : 1),
      allowSummons: !this.endless || monster.tier !== MonsterTier.Mvp,
      endless: Boolean(this.endless),
      allowFieldOnlyAttacks: !this.endless,
      fieldStageId: this.config.isStory || this.endless ? undefined : this.waveState.script.stageId,
      playerStillMs: this.stillTimeSec * 1000,
      countMinions: this.countBossMinions,
      target: () => this.dead ? undefined : { x: this.playerX, y: this.playerY },
      pullPlayer: ({ x, y }) => this.resolvePlayerPosition(x, y, false),
      dodgeCounter: this.config.dodgeCounterRules && monster.tier === MonsterTier.Mvp &&
        this.skills.some(slot => slot.id === 'counter_kick') ? claim => {
          const slot = this.skills.find(skill => skill.id === 'counter_kick');
          if (!slot || slot.cooldownMs > 0 || this.dead || monster.dead || !claim()) return;
          counterPlayerHit(slot, this.toSkillTargetRef(monster), this.buildSkillHost(this.getBuffSnapshot()));
        } : undefined,
      hurt: (damage, trueDamage = false, source = monster, skillKey, claimCounter) => {
        const hit = this.hurtPlayer(damage, source, trueDamage, undefined, { kind: 'boss', skillKey, claimCounter });
        if (hit) return this.dead ? ActionEvent.OnKill : ActionEvent.OnHit;
        return undefined;
      },
      silencePlayer: durationMs => {
        const seconds = durationMs / 1000 * Math.max(0, 1 - (this.derived.ext['silenceResist'] ?? 0));
        if (!seconds) return;
        this.playerStatuses = [...this.playerStatuses.filter(s => s.id !== 'silence'),
          { id: 'silence', remainingSec: seconds, durationSec: seconds, tickAccSec: 0, stacks: 1 }];
      },
      healAlly: (source, targets, radius, ratio) => {
        let best: RuntimeMonster | undefined;
        for (const ally of this.monsters) {
          if (ally.dead || ally.hp <= 0 || ally.hp >= ally.maxHp || !targets.includes(ally.defId)) continue;
          if (ally !== source && Math.hypot(ally.x - source.x, ally.y - source.y) > radius) continue;
          if (!best || ally.hp / ally.maxHp < best.hp / best.maxHp) best = ally;
        }
        if (best) best.hp = Math.min(best.maxHp, best.hp + Math.max(1, Math.round(best.maxHp * ratio)));
      },
      stopPlayerTime: durationMs => {
        if (this.playerStatuses.some(s => s.id === 'stun')) return;
        const seconds = durationMs / 1000;
        this.playerStatuses = [...this.playerStatuses,
          { id: 'stun', remainingSec: seconds, durationSec: seconds, tickAccSec: 0, stacks: 1 }];
      },
      inflictPlayerStatus: (statusId, chance) => this.applyPlayerExpandedStatus(statusId, chance),
      startThroneClock: encounter?.deferredMvpClock ? () => {
        this.waveState.mvpEnrageAtSec ??= this.elapsedMs / 1000 + MVP_TIMED_WINDOW_SEC;
      } : undefined,
      geffen: {
        tier3: !this.endless && this.waveState.script.stageTier >= 3 && this.difficulty.bossUp === 1,
        enemies: this.monsters,
        enemyById: this.findBossMinion,
        maxPlayerHp: this.stats.maxHp,
        spawnMinion: (id, point, quiet) => this.spawnEncounterMinion(id, point, quiet),
        despawnMinion: (minion) => { minion.dead = true; minion.hp = 0; },
        forcePlayer: (point) => {
          this.playerX = Math.max(PLAYER_COLLISION_RADIUS, Math.min(this.mapBounds.width - PLAYER_COLLISION_RADIUS, point.x));
          this.playerY = Math.max(PLAYER_COLLISION_RADIUS, Math.min(this.mapBounds.height - PLAYER_COLLISION_RADIUS, point.y));
        },
        slowPlayer: (factor, durationMs = 400) => {
          const duration = durationMs * Math.max(0, 1 - (this.derived.ext['nightmareSlowResist'] ?? 0));
          if (duration > 0 && this.getBuffSnapshot().slow <= factor) this.addOrRefreshBuff('slow', factor, duration);
        },
      },
      spawnBellGuardian: (point) => spawnMoonBellGuardian(this, point),
      emit: (event) => this.events.push(event),
      spawn: (defId, x, y) => this.spawnBossMinion(
        encounter?.mapSummonId?.(monster.defId, defId) ?? defId,
        x, y, monster.tier, monster.id,
      ),
    }),
    isBossObject: (monster) =>
      this.roomCombat?.jumping === monster || monster.defId === 'kobold_runner' || monster.defId === 'kobold_banner' || monster.defId === 'argiope_egg'
      || isTidePillar(monster),
    getDecoy: (monster) => {
      if (monster.tier === MonsterTier.Normal && activeMirror(image, this.elapsedMs)) return mirrorTarget;
      const vending = this.vending;
      return vending?.targets.has(monster.id) ? { x: vending.skill.x, y: vending.skill.y, speed: 1 } : undefined;
    },
    onDecoyHit: (monster, mirror) => {
      if (!mirror) this.vendingMeleeHit();
      else if (this.mirrorImage === mirror) hitMirror(mirror, monster.damage, this.elapsedMs);
    },
    onMonsterMeleeHit: (monster, damage = monster.damage) => {
      if (monster.def.attackSound) {
        this.events.push({ type: 'sfx', sound: monster.def.attackSound, ...MONSTER_ATTACK_SFX_OPTIONS });
      }
      this.hurtPlayer(damage, monster, false, undefined, { melee: true });
    },
    onMonsterRangedHit: (monster, x, y, radius, damage) => {
      if (Math.hypot(this.playerX - x, this.playerY - y) < radius) {
        this.hurtPlayer(damage, monster, false, undefined, { kind: 'ranged' });
      }
    },
    // 怪物遠程攻擊音效維持原音量（使用者要求只加大技能音效）。
    emitRangedSound: (sound) => this.events.push({ type: 'sfx', sound, ...MONSTER_ATTACK_SFX_OPTIONS }),
    onMonsterShootArrow: (monster, tx, ty, speed, range, fx) => {
      const dx = tx - monster.x;
      const dy = ty - monster.y;
      const len = Math.hypot(dx, dy) || 1;
      this.projectiles.push({
        id: this.nextEntityId++,
        skillId: `mob_${monster.defId}`,
        isBasic: false,
        owner: 'monster',
        attackerId: monster.id,
        hitSound: monster.def.ranged?.substituteAudio?.hitSound,
        x: monster.x,
        y: monster.y,
        vx: (dx / len) * speed,
        vy: (dy / len) * speed,
        radius: 14,
        pierceLeft: 0,
        ttlMs: Math.round((range / Math.max(80, speed)) * 1000),
        maxTtlMs: Math.round((range / Math.max(80, speed)) * 1000),
        rawDamage: monster.damage,
        element: 'neutral',
        fx,
        hitIds: new Set<number>(),
      });
    },
    emitGroundImpact: (x, y, radius, fx) => {
      this.events.push({ type: 'fx', x, y, radius, fx, groundSprite: { scale: 1.15, playbackRate: 2.2 } });
    },
  });

  // 10b. 卵孵化、自爆引信
  if (!this.roomCombat?.practiceTarget && (!this.training || this.training.activeCombat)) this.updateMonsterBehaviors();

  // 11. 推進投射物與碰撞判定
  this.updateProjectiles(clampedDtSec, clampedDtMs, firstNewProjectileId);

  // 12. 推進地面陣／環繞物與週期傷害／治療
  this.updateZones(clampedDtSec, clampedDtMs);

  // 12b. 祭壇依時間出現
  if (!this.roomCombat) this.tickAltars();

  // 13. 推進拾取物吸附與收集（若開啟寶箱選單會切換 phase 至 picker）
  if (!this.dead) {
    const chestCost = this.getChestCost();
    updatePickups(this.pickups, {
      dtSec: clampedDtSec,
      playerX: this.playerX,
      playerY: this.playerY,
      pickupRadius: this.stats.pickupRadius + buffSnap.pickup,
      canAffordChest: this.zeny >= chestCost,
      canOpenChestNow: this.phase === BattlePhase.Running,
      ...(this.config.meatPickupRules !== false && { canCollectMeat: () => this.canCollectMeat() }),
      onCollectPickup: (p) => this.collectPickup(p),
      onTryOpenChest: (pickup) => this.tryOpenChest(pickup),
      onTouchAltar: (pickup) => this.touchAltar(pickup),
    });
    if (this.battlePet && this.phase === BattlePhase.Running) {
      updateBattlePet(this.battlePet, {
        x: this.playerX, y: this.playerY, facingX: this.facingX, facingY: this.facingY,
        dtSec: clampedDtSec, now: this.elapsedMs, bounds: this.mapBounds, pickups: this.pickups,
        pickupRadius: this.stats.pickupRadius + buffSnap.pickup,
        collect: (pickup) => this.collectPickup(pickup),
        cast: (pet) => this.castPetSignature(pet),
      });
    }
  }

  // 14. 清除已死亡的怪物與已收集的拾取物
  this.removeDeadMonsters();
  this.pickups = this.pickups.filter((p) => !p.dead);

  // 15. 檢查勝利條件（排程頭目全數登場且場上無存活頭目 → 進入 15 秒拾取寬限 → victory）
  if (this.roomCombat) {
    // 本步後半段的投射物或持續傷害也可能擊殺末隻魔物。
    if (!this.monsters.length) interruptRoomCasts(this.skills);
    checkRoomClear(this, this.roomCombat);
    return;
  }
  if (!this.training) this.checkVictoryCondition(clampedDtMs);
  this.resolveAutomaticPicker();
  return undefined;
}

/** 先篩出本步到期項目。工作新增的排程最早在下一步執行。 */
export function flushScheduledActions(this: BattleStep, dtMs: number): void {
  const due = this.dueActions;
  let write = 0;
  for (let i = 0; i < this.scheduled.length; i++) {
    const item = this.scheduled[i]!;
    item.delayMs -= dtMs;
    // 60 Hz 的分數步長不得把 250 ms 之類的整步延遲推遲一格。
    if (item.delayMs <= 1e-6) due.push(item);
    else this.scheduled[write++] = item;
  }
  this.scheduled.length = write;
  for (const item of due) {
    if ('atom' in item) runSkillAtomTask(item.atom, this.atomHost);
    else item.fn();
  }
  due.length = 0;
}
