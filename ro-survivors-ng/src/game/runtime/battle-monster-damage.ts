import { triggerRoomTrackHit } from './room-tracks';
import { hasOfficialTalent } from '../progression/official-talent-cards';
import { IRONWALL_BASH } from '../talents/ironwall-bash';
import { hasAssassinTalent } from './battle-assassin-trials';
import { raiseIronwall } from './battle-ironwall-bash';
import { createMulberry32 } from '@engine';
import { atMeleeContact, legacyMeleeFeedback, meleeDamageTargets, type MeleeContact } from '../events/melee-contact';
import { activateBossFury, limitBossDamage } from '../bosses/boss-phases';
import { drainWithHunterFly, orcDamageFactor } from '../cards/regional-effects';
import { queryTalentExt } from '../characters/stats/compute-battle-stats';
import { comboDamageMultiplier, STILL_THRESHOLD_SEC, ZERO_DAMAGE_SKILL_IDS } from '../combat/battle-constants';
import type { HitModifiers } from '../combat/damage-factors';
import { applyHitStatuses, computeSkillDamage, isPlayerLowHp } from '../combat/damage-pipeline';
import { LUK_CRIT_PER_POINT } from '../combat/formulas';
import { applySpark, artisanStrike, bloodDebtMultiplier } from '../equipment/gear-effects/gear-effect-runtime';
import { countGearTrigger, gearCooldownReady, setGearCooldown } from '../equipment/gear-effects/gear-effect-state';
import { TriggerEvent } from '../equipment/gear-effects/trigger-event';
import type { BattleEvent } from '../events/battle-event';
import { fatalFeedback } from '../events/loot-presentation';
import type { DamageNumberSeries } from '../events/combat';
import { getMonsterAttributes, MonsterRace } from '../monsters';
import { MonsterTier } from '../monsters/monster.constants';
import {
  battleSkillHitSound,
  COLD_BOLT_ICE_HIT_SFX,
  cumulativeHitSounds,
  HINDSIGHT_BOLT_AUDIO,
  skillCastVolume,
  skillHitVolume,
} from '../skills/battle-skill-audio';
import { skillCardDamageBonus } from '../skills/rules/skill-card-damage';
import { SECOND_JOB_SKILLS } from '../skills/second-job-skills.catalog';
import type { SkillAtomTask } from '../skills/skill-atom-types';
import type { SkillHitContext } from '../skills/skill-execution-host';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import type { SkillHitFlags } from '../skills/skill-specs.schema';
import { SkillTag } from '../skills/skill.constants';
import { getSkillTags } from '../skills/skills.rules';
import { MONSTER_HURT_ANIMATION_MS, type RuntimeMonster } from '../spawning/wave-spawner';
import { evaluateDamageMultHooks, runHitHooks } from '../talents/talent-hooks';
import { triggerAt } from './battle-gear-triggers';
import { convertedBoltStats } from './battle-stat-projection';
import type { BattleSimulationContext } from './battle-simulation-context';
import { TRIDENT_PIERCE } from '../talents/trident-pierce';
import { strikeTridentPierce, TRIDENT_PIERCE_PART } from './battle-trident-pierce';
import type { AssassinBattleHost } from './assassin-battle-host';
import { beginCrossSonic, CROSS_SONIC_PART } from './battle-cross-sonic';
import { registerRedShadowHit } from './battle-red-shadow';
import { strikeVenomFangs, venomFangsPoisonImmune } from './battle-venom-fangs';
import { burstGunpowderBash, GUNPOWDER_BASH_PART } from './battle-gunpowder-bash';

/** 本模組需要的單局狀態與回呼。 */
type BattleMonsterDamage = AssassinBattleHost & Pick<BattleSimulationContext,
  | 'applyHitStatus' | 'applyEndowSplash' | 'applyMonsterBurn' | 'applyMonsterSignum' | 'applyRawDamageToMonster'
  | 'applyZeroDamageHit' | 'atomHost' | 'bossAttacks' | 'buffs' | 'buildSkillHost' | 'buildTalentHookHost'
  | 'canTargetMonster' | 'coldBoltIceHitEmitted' | 'combo' | 'config' | 'damageLogMap'
  | 'derived' | 'difficulty' | 'elapsedMs' | 'emitHitFeedback'
  | 'emitSkillHitSound' | 'events' | 'expandedContent' | 'findEnemiesInRadius' | 'getBuffSnapshot'
  | 'getPlayerStatusModifiers' | 'healPlayer' | 'hookState' | 'hp' | 'killMonster' | 'loadout'
  | 'monsterScalingRules' | 'monsters' | 'overflowRules' | 'presentMonsterHit' | 'recordSkillDamage' | 'rng'
  | 'playerX' | 'playerY' | 'facingX' | 'facingY' | 'scheduled' | 'secondJobSkillRules'
  | 'spendBuff' | 'stats' | 'stillTimeSec' | 'gearEffectRules' | 'gearEffectIds' | 'gearEffectState' | 'gearTriggers' | 'skillAtomsRules' | 'skills'
  | 'damageMonsterWithPipeline' | 'dealSkillDamage' | 'toHitHookTarget' | 'tryInflictMonsterExpandedStatuses'
  | 'zeroDamageSkillRules' | 'waveState' | 'monstersById' | 'roomCombat'
>;

/**
   * 套用 0 傷害技能的命中效果：只播放命中音效並套用凍結、標記等狀態。
   * 不產生傷害事件、不計入傷害統計，也不消耗暴擊相關亂數（新版規則由 `zeroDamageSkillRules` 控制）。
   */
export function applyZeroDamageHit(
  this: BattleMonsterDamage,
  monster: RuntimeMonster,
    params: { readonly skillId: string; readonly element: string; readonly part?: string; readonly feedbackDelayMs?: number;
      readonly skillAtom?: true; readonly hitFlags?: SkillHitFlags; readonly fromX: number; readonly fromY: number },
  ): void {
  const soundOverride = params.hitFlags?.['sound'] ?? ACTIVE_SKILL_SPECS[params.skillId]?.hit?.['sound'];
  const hitSound = battleSkillHitSound(params.skillId, Math.floor(this.elapsedMs) + monster.id,
    typeof soundOverride === 'string' ? soundOverride : undefined, params.element, params.part);
  if (hitSound) {
    const event = { type: 'sfx' as const, ...hitSound };
    if (params.skillAtom && params.feedbackDelayMs && params.feedbackDelayMs > 0) {
      this.atomHost.schedule(params.feedbackDelayMs, { kind: 'playSound', event });
    } else {
      this.emitHitFeedback(() => this.events.push(event), params.feedbackDelayMs);
    }
  }
  if (monster.dead) return;
  const lowHp = isPlayerLowHp(this.hp, this.stats.maxHp, this.derived.berserk);
  const { knockForce } = applyHitStatuses({
    statuses: monster.statuses,
    hitDamage: 0,
    crit: false,
    skillId: params.skillId,
    hitFlags: params.hitFlags,
    stats: this.stats,
    derived: this.derived,
    lowHp,
    monsterIsBoss: monster.tier !== MonsterTier.Normal,
    rng: this.rng,
  });
  if (knockForce > 0 && monster.tier === MonsterTier.Normal) {
    const dx = monster.x - params.fromX;
    const dy = monster.y - params.fromY;
    const len = Math.hypot(dx, dy) || 1;
    monster.kx += (dx / len) * knockForce;
    monster.ky += (dy / len) * knockForce;
  }
}

/** 鐘塔卡片：長者對小王與 MVP 的魔法傷害，憤怒古鐘對一般怪物的物理傷害。 */
export function clockTowerCardFactor(
  ext: Readonly<Record<string, number>>, tier: MonsterTier, tags: readonly string[],
): number {
  if (tier !== MonsterTier.Normal) return tags.includes(SkillTag.Magic) ? 1 + (ext['magicBossDamage'] ?? 0) : 1;
  return tags.includes(SkillTag.Physical) ? 1 + (ext['physicalMobDamage'] ?? 0) : 1;
}

const TIMEHOLDER_RADIUS = 160;
const TIMEHOLDER_STOP_MS = 1500;
const TIMEHOLDER_COOLDOWN_MS = 10000;

/** 時間支配者卡：魔法命中時讓附近一般怪物暫停，冷卻 10 秒。持續傷害與反射不觸發。 */
function triggerTimeholderCard(
  host: BattleMonsterDamage, target: RuntimeMonster,
  params: { readonly skillId: string; readonly part?: string; readonly hitFlags?: SkillHitFlags },
): void {
  if (!host.derived.ext['timeholderMatk'] || (host.gearEffectState.cooldowns['timeholder'] ?? 0) > 0) return;
  const tags = getSkillTags(params.skillId);
  if (!tags.includes(SkillTag.Magic) || tags.includes(SkillTag.Persistent)) return;
  let stopped = false;
  for (const mob of host.monsters) {
    if (mob.dead || mob.hp <= 0 || mob.tier !== MonsterTier.Normal) continue;
    if (Math.hypot(mob.x - target.x, mob.y - target.y) > TIMEHOLDER_RADIUS) continue;
    mob.statuses.stunMs = Math.max(mob.statuses.stunMs, TIMEHOLDER_STOP_MS);
    stopped = true;
  }
  if (stopped) host.gearEffectState.cooldowns['timeholder'] = TIMEHOLDER_COOLDOWN_MS;
}

/** 按技能標籤判斷遠程物理傷害。冰冷與一般緩速分開計時。 */
export function snowCardFactor(
  ext: Readonly<Record<string, number>>, tags: readonly string[], frozen: boolean,
): number {
  const ranged = tags.includes(SkillTag.Physical) && (tags.includes(SkillTag.Projectile) || tags.includes(SkillTag.RangedStrike));
  return (ranged ? 1 + (ext['xmasRangedPhysicalDamage'] ?? 0) : 1) *
    (frozen ? 1 + (ext['xmasFrozenDamage'] ?? 0) : 1);
}

/** 雪夜祭的追加傷害不再觸發命中效果。首領只承受半程緩速。 */
function triggerSnowCards(host: BattleMonsterDamage, target: RuntimeMonster, amount: number, crit: boolean): void {
  const ext = host.derived.ext;
  const cooldowns = host.gearEffectState.cooldowns;
  const status = target.statuses;
  const duration = target.tier === MonsterTier.Normal ? 1000 : 500;
  if (ext['xmasChillChance'] && host.rng() < ext['xmasChillChance']) {
    status.chillMs = Math.max(status.chillMs ?? 0, duration * 2);
    status.slowMs = Math.max(status.slowMs, status.chillMs);
    status.slowFactor = Math.max(status.slowFactor, 0.5);
  }
  if (ext['xmasSnowball'] && host.rng() < ext['xmasSnowball']) {
    status.slowMs = Math.max(status.slowMs, duration * 3);
    status.slowFactor = Math.max(status.slowFactor, 0.5);
  }
  const storm = ext['xmasStormGust'] && !cooldowns['snowStorm'] && host.rng() < ext['xmasStormGust'];
  const pumpkin = crit && ext['xmasPumpkin'] && !cooldowns['snowPumpkin'];
  if (!storm && !pumpkin) return;
  if (storm) cooldowns['snowStorm'] = 8000;
  if (pumpkin) cooldowns['snowPumpkin'] = 3000;
  // 等本次命中完成才處理追加傷害，避免搶先擊殺原目標。
  const { x, y } = target;
  const power = Math.round(3 * Math.max(host.stats.atk, host.stats.matk));
  if (storm) host.scheduled.push({ delayMs: 100, fn: () => {
    if (host.hp <= 0) return;
    for (const mob of host.monsters) {
      if (mob.dead || Math.hypot(mob.x - x, mob.y - y) > 140) continue;
      if (mob.tier === MonsterTier.Normal) mob.statuses.freezeMs = Math.max(mob.statuses.freezeMs, 2000);
      host.applyRawDamageToMonster(mob, power, false, 'xmasStormGust', 'water', undefined, undefined, 0, undefined, true);
    }
  } });
  if (pumpkin) {
    const nearby = host.monsters.filter(mob => !mob.dead && mob !== target && Math.hypot(mob.x - x, mob.y - y) <= 90);
    host.scheduled.push({ delayMs: 120, fn: () => {
      if (host.hp <= 0) return;
      for (const mob of nearby) {
        if (!mob.dead) host.applyRawDamageToMonster(mob, amount * ext['xmasPumpkin']!, false, 'xmasPumpkin',
          undefined, undefined, undefined, 0, undefined, true);
      }
    } });
  }
}

/** 結算技能命中，並在擊殺後更新會影響後續施放的觸發狀態。 */
export function damageMonsterWithPipeline(this: BattleMonsterDamage, params: {
    readonly monster: RuntimeMonster;
    readonly rawDamage: number;
    readonly zonePulse?: true;
    readonly modifiers?: HitModifiers;
    readonly skillId: string;
    readonly part?: string;
    /** 傷害事件與統計的分項，命中鉤子仍使用 part。 */
    readonly damagePart?: string;
    readonly numberSeries?: DamageNumberSeries;
    readonly feedbackDelayMs?: number;
    readonly meleeContact?: MeleeContact;
    readonly skillAtom?: true;
    readonly hitContext?: SkillHitContext;
    readonly autoCast?: boolean;
    readonly isBasic: boolean;
    readonly element: string;
    readonly hitFlags?: SkillHitFlags;
    readonly fromX: number;
    readonly fromY: number;
  }): void {
  const { monster } = params;
  if (!this.canTargetMonster(monster)) return;
  const contact = params.meleeContact;
  const triggersGunpowder = params.skillId === 'bash' && contact?.gunpowderBash === 'ready' &&
    !params.autoCast && !params.hitContext?.copy && !params.hitContext?.extraEcho && !params.hitContext?.triggerOrigin;
  const isGunpowderDamage = params.skillId === 'magnum' && params.part === GUNPOWDER_BASH_PART;
  const { x: hitX, y: hitY } = monster;
  // 原作 dmg 0 的技能（`Ye("frost_diver"…, dmg:F(0))`）只套用命中狀態，不造成傷害。
  // 太陽的溫暖本體只建立光環，只有正式區域脈衝可以使用技能處理器設定的傷害。
  const warmthPulse = this.config.starSkillRules && params.zonePulse && params.skillId === 'warmth_sun';
  const zeroDamageHit = this.zeroDamageSkillRules &&
    (params.rawDamage <= 0 || (!warmthPulse && ZERO_DAMAGE_SKILL_IDS.has(params.skillId)));
  if (zeroDamageHit) {
    this.applyZeroDamageHit(monster, params);
    return;
  }
  const convertedBolt = params.hitContext?.convertedBolt;
  const { stats, derived } = convertedBolt ? convertedBoltStats(this.derived) ?? this : this;
  const extraEcho = params.hitContext?.extraEcho === true;
  const suppressProcs = extraEcho || params.hitContext?.suppressEquipmentProcs === true || (this.overflowRules && params.autoCast === true);
  const guardReduction = this.bossAttacks.guardReduction(monster, this.elapsedMs);

  const buffs = this.getBuffSnapshot();
  const lowHp = isPlayerLowHp(this.hp, stats.maxHp, derived.berserk);
  const talentDamageMult = convertedBolt ? 1 : evaluateDamageMultHooks({
    grouped: this.config.talentGrowthRules,
    skillId: params.skillId,
    part: params.part,
    isBasic: params.isBasic,
    element: params.element,
    nowSec: this.elapsedMs / 1000,
    derived,
    buffs,
    hookState: this.hookState,
    monsterId: monster.id,
    monsterHp: monster.hp,
    monsterMaxHp: monster.maxHp,
    monsterIsBoss: monster.tier !== MonsterTier.Normal,
    monsterIsElite: monster.elite,
    monsterStatuses: monster.statuses,
    consumeFervor: suppressProcs ? undefined : () => this.spendBuff('fervor'),
  });
  const rollSeed = params.hitContext?.wizardTalentRollSeed;
  const hitRng = rollSeed === undefined ? this.rng : createMulberry32(rollSeed);
  const statusMods = this.getPlayerStatusModifiers();
  if (statusMods && statusMods.hitMult < 1 && hitRng() >= statusMods.hitMult) {
    return;
  }
  const endow = this.secondJobSkillRules && params.isBasic && !params.part && !suppressProcs
    ? this.buffs.find(({ id }) => id === SECOND_JOB_SKILLS.endowQuake.skill.id) : undefined;
  // 血債：低生命時技能傷害提高（普攻不吃）。
  const gearDamageMult = params.isBasic
    ? 1 : bloodDebtMultiplier(this.gearEffectState, this.gearEffectIds, this.hp, stats.maxHp);
  const physicalBonus = derived.ext['physicalBossDamage'];
  const bossFactor = physicalBonus && monster.tier !== MonsterTier.Normal &&
    !getSkillTags(params.skillId).includes(SkillTag.Magic) ? 1 + physicalBonus : 1;
  const clockFactor = clockTowerCardFactor(derived.ext, monster.tier, getSkillTags(params.skillId));
  if (!suppressProcs) triggerTimeholderCard(this, monster, params);
  const cardFactor = this.config.combatBalanceRules
    ? 1 + skillCardDamageBonus(params.skillId, this.skills.find(({ id }) => id === params.skillId)?.history.length ?? 0)
    : 1;
  const snowFactor = snowCardFactor(derived.ext, getSkillTags(params.skillId),
    monster.statuses.freezeMs > 0 || (monster.statuses.chillMs ?? 0) > 0);
  const rawDamage = params.rawDamage * snowFactor * bossFactor * clockFactor * (endow ? 1 + endow.value : 1) * gearDamageMult * cardFactor *
    orcDamageFactor(monster.defId, derived.ext['orcDamage']);
  const effectiveRawDamage = statusMods ? rawDamage * statusMods.atkMult : rawDamage;
  const effectiveStats =
    statusMods && statusMods.lukOverride !== null
      ? {
          ...stats,
          luk: statusMods.lukOverride,
          critChance: Math.max(
            0,
            stats.critChance - LUK_CRIT_PER_POINT * Math.max(0, stats.luk - statusMods.lukOverride),
          ),
        }
      : stats;

  const element = endow ? SkillTag.Earth : params.element;
  const rolled = computeSkillDamage({
    rawDamage: effectiveRawDamage,
    modifiers: this.config.training ? { ...params.modifiers, details: true } : params.modifiers,
    overflowRules: this.overflowRules,
    attackMultiplier: params.hitContext?.attackMultiplier,
    skillId: params.skillId,
    isBasic: params.isBasic,
    element,
    hitFlags: params.hitFlags,
    stats: effectiveStats,
    derived,
    buffs,
    talentDamageMult: talentDamageMult * (1 - guardReduction),
    playerJobId: this.config.character.job,
    mvpJob: this.config.mvpSkillRules && monster.tier === MonsterTier.Mvp
      ? this.config.character.promotion ?? this.config.character.job : undefined,
    lowHp,
    playerStill: this.stillTimeSec > STILL_THRESHOLD_SEC,
    comboDmgMult: comboDamageMultiplier(this.combo.count),
    easyMode: this.difficulty.easy === 1,
    monsterDefId: monster.defId,
    // 舊重播即使支援怪物等級縮放，也必須保留當時的零防禦。
    monsterLevel: this.monsterScalingRules && this.config.monsterDefenseRules !== false
      ? this.waveState.script.mobLevels?.[monster.defId] ?? monster.def.level : 0,
    monsterUndead: monster.def.undead,
    monsterIsBoss: monster.tier !== MonsterTier.Normal,
    monsterIsElite: monster.elite,
    monsterStatuses: monster.statuses,
    expandedContent: this.expandedContent,
    expandedCardAttackModifiers: this.loadout.expandedAttackModifiers,
    rng: hitRng,
  });

  const { stageId, stageTier } = this.waveState.script;
  const amount = this.config.bossPhaseRules
    ? limitBossDamage(monster, rolled.amount, this.elapsedMs, stageId, stageTier) : rolled.amount;
  if (amount <= 0) return;
  const naturalTrialHit = this.assassinTrial && !params.autoCast && !params.part && !params.hitContext?.copy &&
    !params.hitContext?.doubleAttack && !params.hitContext?.extraEcho && !params.hitContext?.triggerOrigin;
  const sonicReach = params.hitFlags?.['crossSonicReach'];
  if (naturalTrialHit && hasAssassinTalent(this, 'cross_sonic') && params.skillId === 'sonic_blow' &&
      typeof sonicReach === 'number') {
    beginCrossSonic(this, monster.id, amount, rolled.crit, sonicReach);
    return;
  }
  const venomCast = naturalTrialHit && hasAssassinTalent(this, 'venom_fangs') && params.skillId === 'venom_knife'
    ? params.hitFlags?.['venomFangsCast'] : undefined;
  if (this.config.training && rolled.factors) {
    const auto = params.autoCast || params.hitContext?.suppressEquipmentProcs;
    const echo = params.hitContext?.copy || extraEcho || params.hitContext?.doubleAttack;
    this.events.push({
      type: 'training_hit', skillId: params.skillId, atMs: this.elapsedMs, damage: amount,
      sources: { ...rolled.sources, skillCard: cardFactor, talent: talentDamageMult, debt: gearDamageMult, guard: 1 - guardReduction },
      factors: rolled.factors, trigger: params.hitContext?.triggerOrigin ?? (auto ? 'auto' : echo ? 'echo' : 'normal'),
    });
  }
  // 吸血以溢出前傷害為基準。保留原倍率，讓後續溢出補血只計入實際命中的部分。
  const base = rolled.damageBeforeOverflow ?? rolled.amount;
  const result = amount === rolled.amount ? rolled : {
    ...rolled, amount, damageBeforeOverflow: Math.min(base, amount),
    lifestealHeal: base > 0 ? rolled.lifestealHeal * Math.min(base, amount) / base : 0,
  };
  if (!suppressProcs && result.amount > 0) triggerSnowCards(this, monster, result.amount, result.crit);
  // 版 1 仍即時縮短冷卻。版 2 只刷新計時，步進時讀取當下普攻頻率。
  if (result.crit && !isGunpowderDamage) {
    const spark = applySpark(this.gearEffectState, this.gearEffectIds);
    if (spark > 0 && this.gearEffectRules === 1) {
      for (const slot of this.skills) slot.cooldownMs = Math.max(0, slot.cooldownMs * (1 - spark));
    }
  }
  // 匠擊：每第 7 次普攻改為範圍打擊。
  if (params.isBasic && this.gearEffectRules === 1) {
    const artisan = artisanStrike(this.gearEffectState, this.gearEffectIds);
    if (artisan) {
      const radius = 120 * artisan.radiusFactor;
      for (const nearby of this.monsters) {
        if (nearby.dead || nearby.id === monster.id) continue;
        if (Math.hypot(nearby.x - monster.x, nearby.y - monster.y) > radius) continue;
        this.damageMonsterWithPipeline({
          monster: nearby, rawDamage: result.amount, skillId: params.skillId, isBasic: true,
          element, hitFlags: { ...params.hitFlags, knock: 0 }, fromX: monster.x, fromY: monster.y,
        });
      }
      this.events.push({ type: 'fx', x: monster.x, y: monster.y, radius, fx: 'fx_bash_hit', durationMs: 240 });
    }
  }
  const hindsightCast = params.skillId === 'hindsight' ? HINDSIGHT_BOLT_AUDIO[params.element]?.cast : undefined;
  if (hindsightCast) this.events.push({ type: 'sfx', sound: hindsightCast, volume: skillCastVolume(hindsightCast, 0.3), limit: 3 });
  const soundOverride = params.hitFlags?.['sound'] ?? ACTIVE_SKILL_SPECS[params.skillId]?.hit?.['sound'];
  const hitSound = isGunpowderDamage ? undefined : battleSkillHitSound(params.skillId, Math.floor(this.elapsedMs) + monster.id,
    typeof soundOverride === 'string' ? soundOverride : undefined, params.element, params.part);
  if (params.skillId === 'soul_strike') {
    this.events.push({ type: 'fx', x: monster.x, y: monster.y, radius: 30, fx: 'fx_soul_strike_hit' });
  }
  const hitSoundEvent = hitSound && { type: 'sfx' as const, ...hitSound };
  if (hitSoundEvent) {
    if (params.meleeContact) legacyMeleeFeedback.add(hitSoundEvent);
    this.emitSkillHitSound(hitSoundEvent, params.skillId, params.feedbackDelayMs, params.skillAtom);
  }
  if (guardReduction > 0) this.bossAttacks.markGuardHit(monster, this.elapsedMs);

  const resonance = !suppressProcs && element === 'fire' && monster.statuses.freezeMs > 0 &&
    this.config.character.talents['mage.2.resonance'] === 1 && gearCooldownReady(this.gearEffectState, 'mage_resonance');
  const hpBeforeHit = monster.hp;
  const baseDamage = result.damageBeforeOverflow ?? result.amount;
  this.applyRawDamageToMonster(monster, result.amount, result.crit, params.skillId, element,
    undefined, params.damagePart ?? params.part, params.feedbackDelayMs, result.critTier, suppressProcs,
    params.numberSeries, result.elementMult, hitSoundEvent, params.skillAtom, convertedBolt, params.meleeContact);
  if (this.config.roomTrial && hpBeforeHit > monster.hp && params.hitContext && !params.autoCast && !params.isBasic) {
    triggerRoomTrackHit(params.skillId, params.hitContext, () => {
      const status = this.getPlayerStatusModifiers();
      if (this.hp <= 0 || status?.incapacitated || status?.cannotCastSkills) return;
      return this.buildSkillHost(this.getBuffSnapshot());
    });
  }
  if (!suppressProcs && this.gearTriggers.length && hpBeforeHit > monster.hp) {
    triggerAt(this, TriggerEvent.OnHit, monster.x, monster.y);
  }
  const splash = derived.ext['splash:' + params.skillId];
  if (splash && !convertedBolt && !suppressProcs && !params.part && hpBeforeHit > monster.hp) {
    const radius = derived.ext['splashR:' + params.skillId] * 60 * stats.areaMult;
    const host = this.buildTalentHookHost(buffs);
    for (const other of this.findEnemiesInRadius(monster.x, monster.y, radius)) {
      if (other.id === monster.id) continue;
      host.dealFlatDamage({ targetId: other.id, amount: baseDamage * splash, finalDamage: true,
        skillId: params.skillId, element, part: 'splash' });
    }
  }
  if (resonance && hpBeforeHit > monster.hp) {
    setGearCooldown(this.gearEffectState, 'mage_resonance', 200);
    const { x, y } = monster;
    const radius = 100 * stats.areaMult;
    this.events.push({ type: 'fx', x, y, radius, fx: 'fx_ice_burst', durationMs: 350 });
    const host = this.buildTalentHookHost(buffs);
    for (const other of this.findEnemiesInRadius(x, y, radius)) {
      if (other.id === monster.id) continue;
      host.dealFlatDamage({ targetId: other.id, amount: baseDamage * 0.25, finalDamage: true,
        skillId: params.skillId, element, part: 'resonance' });
    }
  }
  const artisanRadiusFactor = params.hitContext?.artisanStrikeRadiusFactor;
  if (this.gearEffectRules === 2 && artisanRadiusFactor !== undefined && !suppressProcs) {
    countGearTrigger(this.gearEffectState, 'artisan_strike');
    const radius = 120 * artisanRadiusFactor;
    for (const nearby of [...this.monsters]) {
      if (nearby === monster || !this.canTargetMonster(nearby)) continue;
      if (Math.hypot(nearby.x - monster.x, nearby.y - monster.y) > radius) continue;
      // 延伸同一次命中的傷害。範圍命中不再判定暴擊、吸血或其他普攻效果。
      this.applyRawDamageToMonster(nearby, result.amount, false, params.skillId, element,
        undefined, undefined, undefined, undefined, true);
    }
    this.events.push({ type: 'fx', x: monster.x, y: monster.y, radius, fx: 'fx_bash_hit', durationMs: 240 });
  }
  if (!convertedBolt && !suppressProcs) {
    runHitHooks(
      this.buildTalentHookHost(buffs),
      this.toHitHookTarget(monster),
      baseDamage,
      { skillId: params.skillId, isBasic: params.isBasic, crit: result.crit, part: params.part },
    );
  }
  const tags = getSkillTags(params.skillId);
  const physical = tags.includes(SkillTag.Physical);
  const humanDrain = physical && tags.includes(SkillTag.Melee) && derived.ext['humanDrain'] && this.hp > 0 &&
    getMonsterAttributes(monster.defId)?.race === MonsterRace.Demihuman ? derived.ext['humanDrain'] * baseDamage : 0;
  const sonic = derived.ext['sonicBlowChance'];
  if (sonic && physical && hpBeforeHit > monster.hp && !params.part && !suppressProcs && !monster.dead && monster.hp > 0 &&
      (this.gearEffectState.cooldowns['injustice'] ?? 0) <= 0 && this.rng() < sonic) {
    this.gearEffectState.cooldowns['injustice'] = 1000;
    // 鎖定原命中目標，追加八連擊不再觸發裝備。
    this.scheduled.push({ delayMs: 50, fn: () => {
      if (monster.dead || monster.hp <= 0 || this.hp <= 0) return;
      const spec = ACTIVE_SKILL_SPECS['sonic_blow']!;
      const host = this.buildSkillHost(this.getBuffSnapshot());
      host.dealDirectDamage({ targetId: monster.id, skillId: spec.id, rawDamage: spec.dmgBase, element: spec.element,
        isBasic: false, fromX: this.playerX, fromY: this.playerY, hitContext: { suppressEquipmentProcs: true, triggerOrigin: 'card' } });
    } });
  }
  const drainChance = derived.ext['hunterFlyChance'] ?? 0;
  if (result.lifestealHeal > 0 || drainChance > 0 || humanDrain > 0) {
    const rate = baseDamage > 0 ? result.lifestealHeal / baseDamage : 0;
    const addedDamage = Math.min(result.amount, hpBeforeHit) - Math.min(baseDamage, hpBeforeHit);
    const normalHeal = extraEcho ? Math.min(baseDamage, hpBeforeHit) * rate : result.lifestealHeal + addedDamage * rate;
    const heal = drainChance > 0 || humanDrain > 0
      ? drainWithHunterFly(this.gearEffectState, stats.maxHp, normalHeal + humanDrain, baseDamage,
        suppressProcs || this.hp <= 0 ? 0 : drainChance, this.rng) : normalHeal;
    const hp = this.hp;
    if (heal > 0) this.healPlayer(heal, false);
    if (this.hp > hp) this.events.push({ type: 'life_drain', amount: this.hp - hp });
  }

  if (!monster.dead) {
    const { knockForce } = applyHitStatuses({
      statuses: monster.statuses,
      hitDamage: baseDamage,
      crit: result.crit,
      skillId: params.skillId,
      hitFlags: typeof venomCast === 'number' && venomFangsPoisonImmune(monster)
        ? { ...params.hitFlags, poison: 0, poisonDps: 0 } : params.hitFlags,
      stats,
      derived,
      lowHp,
      monsterIsBoss: monster.tier !== MonsterTier.Normal,
      rng: hitRng,
    });

    if (this.expandedContent && !suppressProcs) {
      this.tryInflictMonsterExpandedStatuses(monster);
    }

    if (knockForce > 0 && monster.tier === MonsterTier.Normal) {
      const dx = monster.x - params.fromX;
      const dy = monster.y - params.fromY;
      const len = Math.hypot(dx, dy) || 1;
      monster.kx += (dx / len) * knockForce;
      monster.ky += (dy / len) * knockForce;
    }
    if (!suppressProcs && params.skillId !== 'magnum' && this.buffs.some((buff) => buff.id === 'igniteWeapon')) {
      const duration = queryTalentExt(derived, 'magnumInferno') > 0 ? 5 : 10;
      this.applyMonsterBurn(monster.id, baseDamage, duration, 'magnum');
    }
  }

  if (endow) this.applyEndowSplash(monster, params.rawDamage);
  if ((this.config.knightTalentTrial === 'ironwall' || hasOfficialTalent(this.config.expeditionPlan, IRONWALL_BASH.id)) && params.skillId === 'bash' && contact && !params.part &&
      !params.autoCast && !params.hitContext?.triggerOrigin && hpBeforeHit > monster.hp) {
    raiseIronwall(this, contact, monster, hitX, hitY, baseDamage);
  }
  if ((this.config.knightTalentTrial === 'trident' || hasOfficialTalent(this.config.expeditionPlan, TRIDENT_PIERCE.id)) && params.skillId === 'pierce' && !params.part &&
      contact && !contact.tridentPierceSpent && hpBeforeHit > monster.hp &&
      !params.autoCast && !params.hitContext?.copy && !params.hitContext?.extraEcho && !params.hitContext?.triggerOrigin &&
      this.config.expeditionPlan?.pickedTalents?.[TRIDENT_PIERCE.id]) {
    strikeTridentPierce(this, contact, monster, Math.min(baseDamage, hpBeforeHit - monster.hp), element);
  }
  if (hpBeforeHit > monster.hp && typeof venomCast === 'number') {
    const angle = params.hitFlags?.['venomFangsAngle'];
    strikeVenomFangs(this, monster, baseDamage, params.fromX, params.fromY, venomCast,
      typeof angle === 'number' ? angle : undefined);
  }
  if (hpBeforeHit > monster.hp && naturalTrialHit && !suppressProcs && hasAssassinTalent(this, 'red_shadow') &&
      params.isBasic && params.skillId === 'atk_katar') {
    registerRedShadowHit(this, monster, baseDamage, result.crit);
  }
  if (triggersGunpowder && contact && hpBeforeHit > monster.hp) {
    burstGunpowderBash(this, contact, hitX, hitY);
  }
}

/** 讓地屬性武器命中時震及鄰近敵人。濺射不觸發額外的裝備或附魔效果。 */
export function applyEndowSplash(this: BattleMonsterDamage, target: RuntimeMonster, baseDamage: number): void {
  const { spec, splashFactor, splashRadius } = SECOND_JOB_SKILLS.endowQuake;
  const { x, y } = target;
  const host = this.buildSkillHost(this.getBuffSnapshot());
  host.emitFx(x, y, splashRadius, 'fx_endow_quake_hit', 350);
  host.emitSfx(spec.sound, skillHitVolume(spec.sound), 3);
  for (const victim of this.findEnemiesInRadius(x, y, splashRadius)) {
    if (victim.id === target.id) continue;
    host.dealDirectDamage({
      targetId: victim.id, rawDamage: baseDamage * splashFactor, skillId: spec.id, isBasic: false,
      element: spec.element, hitContext: { suppressEquipmentProcs: true }, fromX: x, fromY: y,
    });
  }
}

/** 碰撞或傷害已成立時，依技能時序送出畫面與聲音。 */
export function emitHitFeedback(this: BattleMonsterDamage, fn: () => void, delayMs = 0): void {
  if (delayMs > 0) this.scheduled.push({ delayMs, fn });
  else fn();
}

/** 原子延後的命中聲保留可讀檔的事件。冰箭命中仍在播音時去重。 */
export function emitSkillHitSound(
  this: BattleMonsterDamage,
  event: Extract<SkillAtomTask, { kind: 'playSound' }>['event'], skillId: string,
    delayMs = 0, skillAtom?: true,
  ): void {
  if (delayMs > 0 && skillAtom && skillId !== 'coldbolt') {
    this.atomHost.schedule(delayMs, { kind: 'playSound', event });
    return;
  }
  this.emitHitFeedback(() => {
    this.events.push(event);
    if (skillId === 'coldbolt' && !this.coldBoltIceHitEmitted) {
      this.coldBoltIceHitEmitted = true;
      this.events.push({ type: 'sfx', ...COLD_BOLT_ICE_HIT_SFX });
    }
  }, delayMs);
}

/** 在命中事件到期時提示傷害。怪物已離場時仍發出這次命中的事件。 */
export function presentMonsterHit(
  this: BattleMonsterDamage,
  monster: RuntimeMonster | undefined, event: Extract<BattleEvent, { type: 'damage' }>, hurtSound?: string,
  ): void {
  if (monster) {
    monster.hitFlashMs = 120;
    if (!monster.dead && !event.status && monster.tier === MonsterTier.Normal &&
        !monster.meleeAnimLeftMs && !monster.rangedAnimLeftMs &&
        monster.statuses.freezeMs <= 0 && monster.statuses.stunMs <= 0 &&
        this.elapsedMs >= (monster.hurtAnimReadyAtMs ?? 0)) {
      monster.hurtAnimLeftMs = MONSTER_HURT_ANIMATION_MS;
      // 原作 N8 限制同一怪物每秒最多播放一次受擊動作。
      monster.hurtAnimReadyAtMs = this.elapsedMs + 1000;
    }
  }
  this.events.push(event);
  if (hurtSound) {
    const sound = { type: 'sfx' as const, sound: hurtSound, volume: 0.3, limit: 3 };
    if (legacyMeleeFeedback.has(event)) legacyMeleeFeedback.add(sound);
    this.events.push(sound);
  }
}

/** 更新怪物生命與戰鬥統計，致死時保留轉換來源供擊殺效果判定。 */
export function applyRawDamageToMonster(
  this: BattleMonsterDamage,
  monster: RuntimeMonster,
    amount: number,
    crit: boolean,
    skillId: string,
    element?: string,
    status?: 'poison' | 'burn' | 'bleed',
    part?: string,
    feedbackDelayMs?: number,
    critTier?: number,
    suppressProcs = false,
    numberSeries?: DamageNumberSeries,
    numberElementMult?: number,
    hitSound?: Extract<BattleEvent, { type: 'sfx' }>,
    skillAtom?: true,
    convertedBolt?: boolean,
    meleeContact?: MeleeContact,
  ): void {
  if (!this.canTargetMonster(monster) || amount <= 0) return;
  // 持續傷害、反射與追加命中可直接進入此處，必須按當前血量重新判斷。
  if (this.config.bossPhaseRules && monster.tier !== MonsterTier.Normal) {
    const { stageId, stageTier } = this.waveState.script;
    amount = limitBossDamage(monster, amount, this.elapsedMs, stageId, stageTier);
    if (amount <= 0) return;
  }
  const practice = this.roomCombat?.practiceTarget === monster;
  const clampedDamage = practice ? amount : Math.min(monster.hp, amount);
  if (amount > 0) monster.statuses.sleepMs = 0;
  // 固定靶保留血量差供命中連接判定，傷害照原數值統計，測試副本每步回滿。
  monster.hp = practice ? Math.max(1, monster.hp - amount) : monster.hp - amount;

  const killed = monster.hp <= 0;
  this.recordSkillDamage(skillId, part ?? status ?? 'Golpe', clampedDamage, amount, killed);

  const skillSpec = status ? undefined : ACTIVE_SKILL_SPECS[skillId];
  const display = skillSpec?.damageNumbers;
  // 「連發」標籤的技能有施放群組時，同一目標的多段傷害累計成一個總數。已指定拆段者不受影響。
  const sumHits = !!numberSeries && (part === CROSS_SONIC_PART || (display ? 'sumHits' in display : !!skillSpec?.tags.includes('burst')));
  const hitCount = display && 'hitCount' in display && !numberSeries && part !== CROSS_SONIC_PART ? display.hitCount : undefined;
  const event: BattleEvent = {
    type: 'damage',
    ...(hitCount && { hitCount }),
    ...(sumHits && { sumHits: true as const }),
    x: monster.x,
    y: monster.y,
    amount,
    crit,
    ...(critTier !== undefined && { critTier }),
    isPlayerTarget: false,
    targetDefId: monster.defId,
    ...(numberSeries && { numberSeries }),
    ...((numberSeries || hitCount) && { numberTargetId: monster.id }),
    ...(numberSeries && numberElementMult !== undefined && numberElementMult !== 1 && { numberElementMult }),
    ...(numberSeries && killed && { numberFinishedAtMs: this.elapsedMs + (feedbackDelayMs ?? 0) }),
    skillId,
    element,
    status,
    ...(part ? { part } : {}),
  };
  if (numberSeries && hitSound) cumulativeHitSounds.set(event, hitSound);
  const isGunpowderDamage = skillId === 'magnum' && part === GUNPOWDER_BASH_PART;
  const shadow = skillId === 'pierce' && part === TRIDENT_PIERCE_PART;
  const hurtSound = !killed && !status && !isGunpowderDamage && !shadow ? monster.def.hurtSound : undefined;
  if (meleeContact) {
    meleeContact.contacts.set(monster.id, { defeated: killed });
    const sound = hitSound ?? meleeContact.fallbackSound;
    if (sound && !isGunpowderDamage && !shadow) meleeContact.events.push(sound);
    if (hurtSound) meleeContact.events.push({ type: 'sfx', sound: hurtSound, volume: 0.3, limit: 3 });
    meleeDamageTargets.set(event, monster.id);
    atMeleeContact(event, meleeContact);
    if (isGunpowderDamage) {
      meleeContact.events.push({ type: 'fx', x: monster.x, y: monster.y, radius: monster.radius,
        fx: 'fx_gunpowder_bash_ignite', durationMs: 350 });
    }
    if (!isGunpowderDamage && !shadow && !meleeContact.gunpowderBash) {
      meleeContact.events.push({ type: 'fx', x: monster.x, y: monster.y, radius: 44, fx: `fx_${skillId}`, durationMs: 320 });
    }
  }
  if (skillAtom && feedbackDelayMs && feedbackDelayMs > 0) {
    this.atomHost.schedule(feedbackDelayMs, { kind: 'hitFeedback', targetId: monster.id, hurtSound, event });
  } else {
    this.emitHitFeedback(() => this.presentMonsterHit(monster, event, hurtSound), feedbackDelayMs);
  }

  if (killed) {
    const trialFollowup = !!this.assassinTrial && (part === CROSS_SONIC_PART || part === 'venomFangs' ||
      part === 'venomFangsPoison' || part?.startsWith('redShadow.'));
    const firstDeathEvent = this.events.length;
    this.killMonster(monster, suppressProcs, convertedBolt, meleeContact, trialFollowup);
    if (!meleeContact && feedbackDelayMs && feedbackDelayMs > 0) {
      const death = this.events.slice(firstDeathEvent)
        .find(candidate => candidate.type === 'monster_die' && candidate.monsterId === monster.id);
      if (death) fatalFeedback.set(death, { event, delayMs: feedbackDelayMs });
    }
  } else if (this.config.bossPhaseRules && activateBossFury(monster, this.waveState.script.stageTier, this.elapsedMs)) {
    this.bossAttacks.cancel(monster);
  } else {
    this.bossAttacks.reactToDamage(monster, this.elapsedMs);
  }
}

/** 以技能識別碼累計本局的傷害來源。 */
export function recordSkillDamage(
  this: BattleMonsterDamage,
  skillId: string,
    part: string,
    effectiveDamage: number,
    hitAmount: number,
    killed: boolean,
  ): void {
  let entry = this.damageLogMap.get(skillId);
  if (!entry) {
    entry = {
      skillId,
      totalDamage: 0,
      hits: 0,
      kills: 0,
      maxHit: 0,
      sinceSec: Number((this.elapsedMs / 1000).toFixed(2)),
      byPart: {},
    };
    this.damageLogMap.set(skillId, entry);
  }
  entry.totalDamage += effectiveDamage;
  entry.hits += 1;
  if (killed) entry.kills += 1;
  if (hitAmount > entry.maxHit) entry.maxHit = hitAmount;
  entry.byPart[part] = (entry.byPart[part] ?? 0) + effectiveDamage;
}
