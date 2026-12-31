import { hasOfficialTalent } from '../progression/official-talent-cards';
import { IRONWALL_BASH } from '../talents/ironwall-bash';
import { absorbIronwall } from './battle-ironwall-bash';
import { MAX_DAMAGE_REDUCTION } from '../combat/formulas';
import { activeMirror, createMirrorImage } from '../skills/mirror-image';
import { TriggerEvent } from '../equipment/gear-effects/trigger-event';
import { triggerAt } from './battle-gear-triggers';
import { getMonster, getMonsterAttributes, getOriginalMonsterAttributes } from '../monsters/monsters.rules';
import { MonsterElement, MonsterRace } from '../monsters/monster-attributes';
import { MonsterTier } from '../monsters/monster.constants';
import type { IncomingDamageSource } from '../saves/run-session/incoming-damage';
import { HARD_CC_IMMUNITY_SEC } from '../combat/status-effects/monster-status-attacks.catalog';
import { applyDamageToActiveStatuses, isHardCcStatus } from '../combat/status-effects/status-effect.rules';
import type { ActiveStatusInstance } from '../combat/status-effects/status-effect.types';
import { countGearTrigger } from '../equipment/gear-effects/gear-effect-state';
import {
  afterimageStepCooldownCut, galeDodgeChance, mitigateIncomingDamage, refreshVigil, stigmataBonus,
} from '../equipment/gear-effects/gear-effect-runtime';
import { petSpeechDeath, petSpeechHurt } from '../pets/pet-speech';
import {
  BLEED_HEAL_CAP_PER_SEC_PCT, DEATH_TRANSITION_SEC, REVIVE_KNOCKBACK_FORCE, REVIVE_KNOCKBACK_RADIUS,
} from '../combat/battle-constants';
import { monsterHitModifiers } from '../combat/monster-hit';
import type { HitModifiers } from '../combat/damage-factors';
import { type ActiveBuffSnapshot, computeMonsterDamageToPlayer, isPlayerLowHp } from '../combat/damage-pipeline';
import { runHurtHooks, resolveAutoGuardBlock, resolveKaupeCounter } from '../talents/talent-hooks';
import { skillCastVolume } from '../skills/battle-skill-audio';
import { counterPlayerHit } from '../skills/skill-executor';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import { curseDamageTakenMult, curseHealingMult } from '../altar/altar';
import { MONSTER_ATTACK_SFX_OPTIONS } from './battle-runtime-state';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattlePlayerDamage = Pick<BattleSimulationContext,
  | 'altarCurses' | 'addOrRefreshBuff' | 'applyRawDamageToMonster' | 'bleedHealLeft' | 'bleedHealResetSec'
  | 'buffs' | 'buildSkillHost' | 'buildTalentHookHost' | 'cheat' | 'config'
  | 'dead' | 'deathTimerMs' | 'derived' | 'elapsedMs' | 'emitPetSpeech' | 'events' | 'expandedContent'
  | 'getBuffSnapshot' | 'getPlayerStatusModifiers' | 'handlePlayerDeath' | 'healPlayer' | 'hitFlashMs'
  | 'gearEffectRules' | 'gearEffectIds' | 'gearEffectState' | 'gearTriggers' | 'skillAtomsRules' | 'skills'
  | 'mirrorImage' | 'facingX' | 'facingY' | 'monstersById' | 'canTargetMonster' | 'findEnemiesInRadius'
  | 'roomCombat' | 'hp' | 'incomingDamage' | 'invulnMs' | 'loadout' | 'monsters' | 'petRng'
  | 'petSpeech' | 'playerStatusImmunityMs' | 'playerStatuses' | 'playerX' | 'playerY' | 'pyramidLootProtected'
  | 'revivesUsed' | 'rng' | 'shield' | 'skills' | 'spendBuff' | 'stats' | 'toHitHookTarget' | 'toSkillTargetRef'
  | 'tryInflictMonsterOnHitTakenStatuses' | 'tryInflictPlayerStatus' | 'tryTriggerYggdrasilBrew'
>;

/** 結算一次受擊。實際扣血或消耗護盾時回傳 true，死亡與復活判定在回傳前完成。 */
export function hurtPlayer(
  this: BattlePlayerDamage,
  rawDamage: number,
    attacker: RuntimeMonster | undefined,
    trueDamage: boolean,
    attackerDefIdOverride?: string,
    { melee = false, hitSound, kind, skillKey, modifiers, claimCounter }: {
      readonly claimCounter?: () => boolean;
      readonly modifiers?: HitModifiers;
      readonly melee?: boolean;
      readonly hitSound?: string;
      readonly kind?: 'ranged' | 'boss' | 'explosion' | 'meteor';
      readonly skillKey?: string;
    } = {},
  ): boolean {
  if (this.cheat?.god || this.dead || this.invulnMs > 0 || this.pyramidLootProtected()) return false;
  // 最後一隻怪死亡到本步清房之間仍可能命中舊飛箭。尚有下一波時不提早保護。
  if (this.roomCombat && !this.roomCombat.packsLeft && !this.monsters.some(m => !m.dead)) return false;

  const buffs = this.getBuffSnapshot();
  const statusMods = this.getPlayerStatusModifiers();
  const incomingCrit = Boolean(
    !trueDamage &&
      statusMods &&
      statusMods.incomingCritBonus > 0 &&
      this.rng() < statusMods.incomingCritBonus,
  );
  const attackerCurseMult =
    this.expandedContent && attacker && attacker.statuses.curseMs > 0 ? 0.75 : 1;
  let elem4Mult = 1;
  const attackerDefId = attacker?.defId ?? attackerDefIdOverride;
  if (this.expandedContent && !trueDamage && attackerDefId) {
    const elem4Red = Math.min(0.6, Math.max(0, this.derived.ext['elem4Reduction'] ?? 0));
    if (elem4Red > 0) {
      const attrs =
        getMonsterAttributes(attackerDefId) ?? getOriginalMonsterAttributes(attackerDefId);
      if (
        attrs &&
        (attrs.element === MonsterElement.Water ||
          attrs.element === MonsterElement.Fire ||
          attrs.element === MonsterElement.Wind ||
          attrs.element === MonsterElement.Earth)
      ) {
        elem4Mult = 1 - elem4Red;
      }
    }
  }
  const castleAttacker = !trueDamage && attackerDefId ? getMonster(attackerDefId) : undefined;
  const incoming = modifiers ?? monsterHitModifiers(skillKey, kind === 'ranged' ? attackerDefId : undefined);
  const physical = !trueDamage && (incoming?.physicalShare ?? 1) > 0;
  const aliceGuard = castleAttacker && physical ? this.derived.ext['aliceGuard'] ?? 0 : 0;
  const neutralGuard = castleAttacker && this.derived.ext['neutralResist'] &&
    getMonsterAttributes(castleAttacker.id)?.element === MonsterElement.Neutral ? this.derived.ext['neutralResist'] : 0;
  const availableGuard = Math.max(0, (MAX_DAMAGE_REDUCTION - this.stats.damageReduction) / (1 - this.stats.damageReduction));
  const castleGuard = neutralGuard + (castleAttacker?.tier === MonsterTier.Normal ? -aliceGuard : aliceGuard);
  const effectiveRawDamage =
    rawDamage * (1 - Math.min(availableGuard, castleGuard)) *
    (!trueDamage && attackerDefId && this.derived.ext['demonResist'] &&
      getMonsterAttributes(attackerDefId)?.race === MonsterRace.Demon ? Math.max(0, 1 - this.derived.ext['demonResist']) : 1) *
    attackerCurseMult *
    // 脆弱詛咒：承受的傷害提高（不是減傷，不違反減傷只來自裝備的規則）。
    curseDamageTakenMult(this.altarCurses) *
    elem4Mult *
    (incomingCrit ? 1.5 : 1);
  const effectiveStats = statusMods
    ? {
        ...this.stats,
        flee:
          Math.max(
            0,
            this.stats.flee -
              (statusMods.lukOverride !== null
                ? Math.max(0, this.stats.perfectFlee - Math.floor(statusMods.lukOverride / 10)) / 100
                : 0),
          ) * statusMods.fleeMult,
        def: Math.round(this.stats.def * statusMods.defMult),
      }
    : this.stats;
  const effectiveBuffs =
    statusMods && statusMods.fleeMult < 1
      ? { ...buffs, flee: buffs.flee * statusMods.fleeMult }
      : buffs;

  const snow = this.derived.ext;
  const snowGuard = isPlayerLowHp(this.hp, this.stats.maxHp, this.derived.berserk) ? snow['xmasLowHpGuard'] : 0;
  const res = computeMonsterDamageToPlayer({
    rawDamage: effectiveRawDamage,
    modifiers: incoming,
    trueDamage,
    attackerWeakFactor: attacker && attacker.statuses.weakMs > 0 ? attacker.statuses.weakFactor : 0,
    stats: snowGuard ? { ...effectiveStats, damageReduction: effectiveStats.damageReduction + snowGuard } : effectiveStats,
    buffs: effectiveBuffs,
    shield: this.shield,
    expandedContent: this.expandedContent,
    attackerDefId: attacker?.defId ?? attackerDefIdOverride,
    expandedCardDefenseModifiers: this.loadout.expandedDefenseModifiers,
    rng: this.rng,
  });

  // 疾風殘影：移速加成足夠時追加一次閃避判定（裝備效果）。
  const rules = this.gearEffectRules || 1;
  const galeDodge = !res.dodged && !res.blocked && !res.guarded
    ? galeDodgeChance(this.gearEffectState, this.gearEffectIds, buffs.speed, rules) : 0;
  const gearDodged = galeDodge > 0 && this.rng() < galeDodge;
  const dodged = res.dodged || (rules === 2 && gearDodged);
  if (rules === 2 && gearDodged) countGearTrigger(this.gearEffectState, 'gale_afterimage');
  if (gearDodged || (rules === 2 && res.dodged && !res.consumedKaupe)) {
    const cut = afterimageStepCooldownCut(this.gearEffectState, this.gearEffectIds, rules);
    if (cut > 0) {
      for (const slot of this.skills) slot.cooldownMs = Math.max(0, slot.cooldownMs * (1 - cut));
    }
  }
  if (dodged && !res.consumedKaupe && this.derived.ext['marionette'] &&
    !activeMirror(this.mirrorImage, this.elapsedMs) && !(this.gearEffectState.cooldowns['marionette'] > 0)) {
    this.mirrorImage = createMirrorImage(this.playerX, this.playerY, this.facingX, this.facingY, this.stats.maxHp, this.elapsedMs, 2000);
    this.gearEffectState.cooldowns['marionette'] = 8000;
  }
  if (dodged && !res.consumedKaupe && this.derived.ext['punkSpeed'] && !((this.gearEffectState.cooldowns['punk'] ?? 0) > 0)) {
    this.addOrRefreshBuff('speed', this.derived.ext['punkSpeed'], 2000);
    this.gearEffectState.cooldowns['punk'] = 6000;
  }
  if (res.dodged || gearDodged || res.blocked || res.consumedKaupe || res.guarded) {
    this.events.push({ type: 'player_avoid', blocked: !dodged, defId: attackerDefId });
  }
  if (res.consumedKaupe) {
    if (this.spendBuff('kaupe')) {
      resolveKaupeCounter(this.buildTalentHookHost(buffs), attacker ? this.toHitHookTarget(attacker) : undefined);
    }
    return false;
  }

  if (res.guarded) resolveAutoGuardBlock(this.buildTalentHookHost(buffs));
  if (dodged || res.blocked) return false;

  if (hitSound && (res.hpDamage > 0 || res.shieldAbsorbed > 0)) {
    this.events.push({ type: 'sfx', sound: hitSound, ...MONSTER_ATTACK_SFX_OPTIONS });
  }

  this.shield = Math.max(0, this.shield - res.shieldAbsorbed);

  const hurt = runHurtHooks(
    this.buildTalentHookHost(trueDamage ? buffs : { ...buffs, autoguard: 0 }),
    res.hpDamage,
    attacker ? this.toHitHookTarget(attacker) : undefined,
    this.config.kaahiPostHitHealRules,
  );
  if (hurt.kaizelSaved) return res.shieldAbsorbed > 0;
  let hpDamage = hurt.damage;
  const guard = this.derived.ext['clockGuard'] ?? 0;
  if (guard > 0 && !trueDamage && hpDamage >= this.stats.maxHp * 0.2 && !((this.gearEffectState.cooldowns['clock'] ?? 0) > 0)) {
    // 在護甲與減傷之後結算，並受減傷上限限制：只在上限仍有空間時消耗冷卻。
    const reduction = this.stats.damageReduction;
    const available = reduction < MAX_DAMAGE_REDUCTION ? (MAX_DAMAGE_REDUCTION - reduction) / (1 - reduction) : 0;
    const guarded = Math.max(1, Math.round(hpDamage * (1 - Math.min(guard, available))));
    if (guarded < hpDamage) {
      hpDamage = guarded;
      this.gearEffectState.cooldowns['clock'] = 8000;
    }
  }

  // 裝備效果：守夜與決意的減傷入口。
  const mitigated = mitigateIncomingDamage(this.gearEffectState, this.gearEffectIds, hpDamage, rules);
  const ironwallAbsorbed = (this.config.knightTalentTrial === 'ironwall' || hasOfficialTalent(this.config.expeditionPlan, IRONWALL_BASH.id))
    ? absorbIronwall(this, mitigated.damage, attacker) : 0;
  hpDamage = mitigated.damage - ironwallAbsorbed;
  const lostHp = Math.min(this.hp, hpDamage);
  const damageSource: IncomingDamageSource = attackerDefId && kind !== 'meteor'
    ? { kind: melee ? 'melee' : kind ?? 'boss', monsterId: attackerDefId, skillKey }
    : { kind: kind === 'meteor' ? 'meteor' : 'hazard' };
  if (hpDamage > 0) {
    if (melee && attacker?.tier === MonsterTier.Normal && snow['xmasIceGuard'] && this.rng() < snow['xmasIceGuard']) {
      attacker.statuses.freezeMs = Math.max(attacker.statuses.freezeMs, 2000);
    }
    const line = this.stats.maxHp * 0.3;
    if (snow['xmasHowl'] && !this.gearEffectState.cooldowns['snowHowl'] &&
      this.hp > line && this.hp - hpDamage <= line && this.hp > hpDamage) {
      this.gearEffectState.cooldowns['snowHowl'] = 60000;
      this.invulnMs = 2000;
      for (const mob of this.monsters) {
        if (!mob.dead && mob.tier === MonsterTier.Normal && Math.hypot(mob.x - this.playerX, mob.y - this.playerY) <= 300) {
          mob.statuses.freezeMs = Math.max(mob.statuses.freezeMs, 3000);
        }
      }
    }
    const curse = this.derived.ext['nightmareCurseChance'];
    if (attacker && !attacker.dead && curse && this.rng() < curse) {
      const status = attacker.statuses;
      status.vulnMult = Math.max(status.vulnMult, 0.25);
      status.vulnMs = Math.max(status.vulnMs, 4000);
      status.markedMs = Math.max(status.markedMs, 4000);
      status.slowFactor = Math.max(status.slowFactor, 0.5);
      status.slowMs = Math.max(status.slowMs, attacker.tier === MonsterTier.Normal ? 4000 : 2000);
    }
    refreshVigil(this.gearEffectState, this.gearEffectIds);
    this.incomingDamage.record(damageSource, lostHp);
    this.hp -= hpDamage;
    this.hitFlashMs = 150;
    if (this.expandedContent && this.playerStatuses.length > 0) {
      const wake = applyDamageToActiveStatuses(this.playerStatuses, hpDamage);
      if (wake.broken.length > 0) {
        const remainingSet = new Set<ActiveStatusInstance>(wake.remaining);
        this.playerStatuses = this.playerStatuses.filter((s) => remainingSet.has(s));
        for (const brokenId of wake.broken) {
          if (isHardCcStatus(brokenId)) {
            this.playerStatusImmunityMs[brokenId] = HARD_CC_IMMUNITY_SEC * 1000;
          }
        }
      }
    }
    if (this.config.character.pet) {
      const speech = petSpeechHurt(this.petSpeech, this.hp + hpDamage, this.hp, this.stats.maxHp, this.elapsedMs, this.petRng);
      if (speech) this.emitPetSpeech(speech);
    }
    this.events.push({
      type: 'damage',
      x: this.playerX,
      y: this.playerY,
      amount: hpDamage,
      crit: incomingCrit,
      isPlayerTarget: true,
      skillId: attacker ? `mob_${attacker.defId}` : attackerDefIdOverride ? `mob_${attackerDefIdOverride}` : 'hazard',
    });

    if (attacker && !attacker.dead && !trueDamage && this.hp > 0) {
      const bleedChance = this.derived.ext['killerMantisChance'] ?? 0;
      if (bleedChance > 0 && this.rng() < bleedChance) {
        counterBleed(attacker, this.stats.maxHp * (1 + this.stats.dotDmg));
      }
      const rejection = this.buffs.find(buff => buff.id === 'advanced_reject_sword' ||
        buff.id === 'advanced_poison_react' || buff.id === 'advanced_reflect_shield');
      if (rejection) {
        this.applyRawDamageToMonster(attacker, Math.max(1, Math.round(attacker.damage * rejection.value)), false,
          rejection.id, undefined, undefined, undefined, undefined, undefined, /* suppressProcs= */ true);
      }
      const reflect = this.derived.ext['meleeReflect'] ?? 0;
      if (reflect > 0 && melee && Math.hypot(attacker.x - this.playerX, attacker.y - this.playerY) < attacker.def.radius + 16) {
        // 反射只造成一次直接扣血，不能再次觸發技能或擊殺裝備。
        this.applyRawDamageToMonster(attacker, Math.max(1, Math.round(lostHp * reflect)), false,
          'high_orc', undefined, undefined, undefined, undefined, undefined, /* suppressProcs= */ true);
      }
    }
    const counter = attacker && this.skills.find((slot) => slot.id === 'counter_kick');
    if (attacker && counter && counter.cooldownMs <= 0 && (!claimCounter || claimCounter())) {
      counterPlayerHit(counter, this.toSkillTargetRef(attacker), this.buildSkillHost(buffs));
    }

    // 堅韌（Endure）反傷
    if (attacker && !attacker.dead && this.derived.endureReflect > 0 && buffs.reduction > 0) {
      const reflect = Math.max(1, Math.round(rawDamage * this.derived.endureReflect));
      this.applyRawDamageToMonster(attacker, reflect, false, 'endure');
    }
  }

  // 死亡判定與復活（revives 或 Kaizel 增益）
  if (this.hp <= 0) {
    this.handlePlayerDeath(buffs, damageSource, lostHp);
    return lostHp > 0 || res.shieldAbsorbed > 0 || ironwallAbsorbed > 0;
  }

  if (lostHp > 0 && this.gearTriggers.length) {
    triggerAt(this, TriggerEvent.OnHurt, attacker?.x ?? this.playerX, attacker?.y ?? this.playerY);
  }

  // 擴充模式：一般怪物接觸或一般投射物命中後判定附帶異常狀態（頭目不施加）
  // 反射先結算，否則同一擊的反射傷害會立刻解除睡眠。
  if (physical && hpDamage > 0 && this.hp > 0 && attacker && !attacker.dead && attacker.tier === MonsterTier.Normal) {
    const stun = this.derived.ext['counterStunChance'];
    const sleep = this.derived.ext['counterSleepChance'];
    if (stun && this.rng() < stun) attacker.statuses.stunMs = Math.max(2000, attacker.statuses.stunMs);
    if (sleep && this.rng() < sleep) attacker.statuses.sleepMs = Math.max(3000, attacker.statuses.sleepMs);
  }
  if (this.expandedContent && !trueDamage && hpDamage > 0) {
    const sourceDefId =
      attacker
        ? attacker.tier === MonsterTier.Normal
          ? attacker.defId
          : undefined
        : attackerDefIdOverride && getMonster(attackerDefIdOverride)?.tier === MonsterTier.Normal
          ? attackerDefIdOverride
          : undefined;
    if (sourceDefId) {
      this.tryInflictPlayerStatus(sourceDefId);
    }
  }

  // 擴充模式：受怪物近戰物理攻擊命中時觸發卡片反制異常狀態（例如卡崙卡片 50% 反凍）
  if (this.expandedContent && melee && !trueDamage && (hpDamage > 0 || res.shieldAbsorbed > 0) && attacker && !attacker.dead) {
    this.tryInflictMonsterOnHitTakenStatuses(attacker, true);
  }

  if (hpDamage > 0 && this.hp > 0) {
    this.tryTriggerYggdrasilBrew();
  }
  if (hurt.kaahiHeal !== undefined) this.healPlayer(hurt.kaahiHeal);
  return lostHp > 0 || res.shieldAbsorbed > 0 || ironwallAbsorbed > 0;
}

/** 處理致死傷害。訓練場自動恢復，不消耗復活次數或救援增益。 */
export function handlePlayerDeath(this: BattlePlayerDamage, buffs: ActiveBuffSnapshot, source: IncomingDamageSource, lostHp: number): void {
  if (this.config.training || buffs.kaizel || this.revivesUsed < this.stats.revives) {
    if (!this.config.training && buffs.kaizel) {
      this.events.push({ type: 'sfx', sound: 'ef_angelus', volume: skillCastVolume('ef_angelus', 0.6) });
      this.buffs = this.buffs.filter((b) => b.id !== 'kaizel');
    } else if (!this.config.training) {
      this.revivesUsed += 1;
    }
    this.hp = this.stats.maxHp;
    this.invulnMs = 1500;
    this.playerStatuses = [];
    this.playerStatusImmunityMs = {};
    for (const m of this.monsters) {
      if (m.dead || m.tier !== MonsterTier.Normal) continue;
      const dx = m.x - this.playerX;
      const dy = m.y - this.playerY;
      const dist = Math.hypot(dx, dy);
      if (dist < REVIVE_KNOCKBACK_RADIUS && dist > 0.01) {
        m.kx += (dx / dist) * REVIVE_KNOCKBACK_FORCE;
        m.ky += (dy / dist) * REVIVE_KNOCKBACK_FORCE;
      }
    }
    this.events.push({
      type: 'revive',
      x: this.playerX,
      y: this.playerY,
      revivesLeft: Math.max(0, this.stats.revives - this.revivesUsed),
    });
    return;
  }

  this.hp = 0;
  this.dead = true;
  this.incomingDamage.markFatal(source, lostHp);
  this.deathTimerMs = DEATH_TRANSITION_SEC * 1000;
  // 原作 hurtPlayer 死亡：H.play("player_clothes", .6)
  this.events.push({ type: 'sfx', sound: 'player_clothes', volume: 0.6 });
  if (this.config.character.pet) {
    this.emitPetSpeech(petSpeechDeath(this.petSpeech, this.elapsedMs, this.petRng));
  }
}

/** 將回復量套用到角色生命與可用的回復事件。 */
export function healPlayer(
  this: BattlePlayerDamage, amount: number, emitEvent = true, source: 'event' | 'natural' = 'event',
): void {
  if (this.dead || amount <= 0) return;
  // 枯竭詛咒：所有回復量下降。
  amount *= curseHealingMult(this.altarCurses);
  // 聖痕：治療時額外恢復最大生命的比例。
  const stigmata = this.gearEffectRules === 2 && source === 'natural'
    ? 0 : stigmataBonus(this.gearEffectState, this.gearEffectIds, this.stats.maxHp);
  const prev = this.hp;
  this.hp = Math.min(this.stats.maxHp, this.hp + (amount + stigmata));
  const healed = Math.round(this.hp - prev);
  if (emitEvent && healed > 0) {
    this.events.push({ type: 'heal', x: this.playerX, y: this.playerY, amount: healed });
  }
}

/** 依流血回復上限更新生命與剩餘額度。 */
export function applyBleedHeal(this: BattlePlayerDamage, amount: number): void {
  const nowSec = this.elapsedMs / 1000;
  if (nowSec >= this.bleedHealResetSec) {
    this.bleedHealResetSec = nowSec + 1;
    this.bleedHealLeft = this.stats.maxHp * BLEED_HEAL_CAP_PER_SEC_PCT;
  }
  const grant = Math.min(this.bleedHealLeft, amount);
  if (grant > 0) {
    this.bleedHealLeft -= grant;
    this.healPlayer(grant, false);
  }
}

/** 狂暴螳螂卡只反擊實體來源。較弱的流血不能延長既有強效流血。 */
function counterBleed(attacker: RuntimeMonster, dps: number): void {
  const status = attacker.statuses;
  if (status.bleedMs > 0 && status.bleedDps > dps) return;
  if (status.bleedMs <= 0) status.bleedTickMs = 0;
  status.bleedDps = dps;
  status.bleedMs = 3000;
  status.bleedSrc = 'killer_mantis';
}
