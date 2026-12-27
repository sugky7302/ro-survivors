import { hasOfficialTalent } from '../progression/official-talent-cards';
import { hasAssassinTalent } from './battle-assassin-trials';
import { IRONWALL_BASH } from '../talents/ironwall-bash';
import { legacyMeleeFeedback, meleeContacts, type MeleeContact } from '../events/melee-contact';
import { activeMirror, createMirrorImage } from '../skills/mirror-image';
import { inSkillCone } from '../skills/skill-cone-targets';
import { BASIC_ATTACK_CAST_SOUNDS, skillCastVolume, thunderstormImpactSound } from '../skills/battle-skill-audio';
import type { AtomDamageSource, SkillAtomImpactHost, SkillProjectileSpawn } from '../skills/skill-atom-types';
import type { SkillExecutionHost, SkillPoint, SkillTargetRef } from '../skills/skill-execution-host';
import type { ActiveBuffSnapshot } from '../combat/damage-pipeline';
import type { SkillBuffs, SkillDerivedPower, SkillStats } from '../skills/skill-host-values';
import { runCastHooks } from '../talents/talent-hooks';
import { applyCastCards } from '../skills/mechanic-cards.catalog';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { sharedSkillUpgrades } from '../skills/skill-modifiers';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import { type ProjectileCarry, type RuntimeProjectile, SKILL_EFFECT_SHAKES } from './battle-runtime-state';
import { artisanStrike } from '../equipment/gear-effects/gear-effect-runtime';
import { convertedBoltStats } from './battle-stat-projection';
import { crossSonicUpgrades } from './battle-cross-sonic';
import { castAssassinTrial } from './battle-assassin-trials';
import type { AssassinBattleHost } from './assassin-battle-host';
import type { BattleSimulationContext } from './battle-simulation-context';
import { hasGunpowderBashSkills } from '../progression/talent-cards';
import { GUNPOWDER_BASH } from '../talents/gunpowder-bash';
import { activeWizardTalent, onWizardColdBoltHit, onWizardFireBoltCast } from './battle-wizard-talents';
import { findGunpowderBashTargets } from './battle-gunpowder-bash';

/** 本模組需要的單局狀態與回呼。 */
type BattleSkillHost = AssassinBattleHost & Pick<BattleSimulationContext,
  | 'config' | 'addOrRefreshBuff' | 'aimX' | 'aimY' | 'applyHitStatus' | 'applyMonsterMark' | 'applyMonsterSignum'
  | 'applyMonsterVendMark' | 'applyRawDamageToMonster' | 'arcanePull' | 'atomAreaDepth' | 'atomAreaTargets'
  | 'atomHost' | 'attackAnimMs' | 'buffs' | 'buildTalentHookHost' | 'canTargetMonster'
  | 'castAnimMs' | 'castElement' | 'damageMonsterWithPipeline'
  | 'deadTargetMultiHitRules' | 'dealSkillDamage' | 'skillDash'
  | 'derived' | 'difficulty' | 'mirrorImage' | 'elapsedMs' | 'emitShake' | 'emitSkillFx' | 'events' | 'facingX'
  | 'facingY' | 'findEnemiesInRadius' | 'findNearestEnemies' | 'findNearestEnemy' | 'findRandomEnemies'
  | 'findSkillEnemyById' | 'getBuffSnapshot' | 'healPlayer' | 'hp' | 'incomingBoltDamage'
  | 'launchFalcon' | 'monsters' | 'monstersById' | 'multiTargetRules' | 'nextEntityId' | 'overflowRules'
  | 'playerX' | 'playerY' | 'projectileTargetsRules' | 'projectiles' | 'releaseBoltDamage' | 'rng'
  | 'scheduled' | 'secondJobSkillRules' | 'shield' | 'skillAtomsRules' | 'skills'
  | 'spawnSkillProjectile' | 'spendBuff' | 'startVending' | 'stats' | 'toSkillTargetRef'
  | 'gearEffectRules' | 'gearEffectIds' | 'gearEffectState' | 'vendingMachines' | 'zeny' | 'zeroDamageSkillRules' | 'zones'
>;

/** 依場上順序結算脈衝，重用候選緩衝。傷害可能產生新實體，不納入已開始的波次。 */
export function damageSkillAtomArea(
  this: BattleSkillHost,
  source: AtomDamageSource, x: number, y: number, radius: number, options: Parameters<SkillAtomImpactHost['damageArea']>[4],
  ): void {
  const depth = this.atomAreaDepth++;
  const targets = this.atomAreaTargets[depth] ??= [];
  try {
    const cone = options?.cone;
    for (const monster of this.monsters) {
      const reach = radius + monster.radius;
      const dx = monster.x - x;
      const dy = monster.y - y;
      if (dx * dx + dy * dy <= reach * reach && this.canTargetMonster(monster) &&
          (!cone || inSkillCone(x, y, monster.x, monster.y, cone.angle, cone.halfAngle))) targets.push(monster);
    }
    if (options?.thunderstormWave !== undefined && targets.length > 0) {
      const impact = thunderstormImpactSound(options.thunderstormWave);
      this.atomHost.emitSfx(impact.sound, impact.volume, impact.limit);
    }
    if (targets.length === 0) return;
    const hit = { monster: targets[0]!, rawDamage: source.rawDamage, skillId: source.skillId,
      isBasic: source.isBasic, element: source.element, hitFlags: source.hitFlags,
      hitContext: source.hitContext, numberSeries: source.series, fromX: options?.knockFrom?.x ?? x, fromY: options?.knockFrom?.y ?? y,
      part: options?.part };
    for (const monster of targets) {
      hit.monster = monster;
      this.damageMonsterWithPipeline(hit);
    }
  } finally {
    targets.length = 0;
    this.atomAreaDepth--;
  }
}

/** 依實體 ID 查詢可被當前技能命中的活怪。 */
export function findSkillEnemyById(this: BattleSkillHost, id: number): SkillTargetRef | null {
  const monster = this.monstersById.get(id);
  return monster && this.canTargetMonster(monster) ? this.toSkillTargetRef(monster) : null;
}

/** 釋放該發元素箭的估計傷害，其他發仍保留自己的額度。 */
export function releaseBoltDamage(this: BattleSkillHost, monster: RuntimeMonster, amount: number): void {
  const remaining = (this.incomingBoltDamage.get(monster) ?? 0) - amount;
  if (remaining > 0.000001) this.incomingBoltDamage.set(monster, remaining);
  else this.incomingBoltDamage.delete(monster);
}

/** 由技能共用傷害流程結算命中。已不可受擊的目標略過。 */
export function dealSkillDamage(this: BattleSkillHost, params: Parameters<SkillExecutionHost['dealDirectDamage']>[0]): void {
  const target = this.monstersById.get(params.targetId);
  if (!target || !this.canTargetMonster(target)) return;
  if (params.finalDamage) {
    if (params.hitFlags) this.applyHitStatus(target.id, params.skillId, params.hitFlags, params.fromX, params.fromY);
    this.applyRawDamageToMonster(target, Math.max(1, Math.round(params.rawDamage)), false,
      params.skillId, params.element, undefined, params.part);
    return;
  }
  const hpBeforeHit = target.hp;
  this.damageMonsterWithPipeline({
    monster: target,
    rawDamage: params.rawDamage,
    skillId: params.skillId,
    part: params.part,
    numberSeries: params.numberSeries,
    feedbackDelayMs: params.feedbackDelayMs,
    meleeContact: params.meleeContact,
    skillAtom: params.skillAtom,
    hitContext: params.hitContext,
    isBasic: params.isBasic,
    element: params.element,
    hitFlags: params.hitFlags,
    fromX: params.fromX,
    fromY: params.fromY,
  });
  const wizardCast = params.hitContext?.wizardColdBoltCast;
  if (wizardCast !== undefined && hpBeforeHit > target.hp) onWizardColdBoltHit(this, this.toSkillTargetRef(target), wizardCast);
}

/** 登記投射物與對應的發射回饋。技能原子與舊執行器共用命中流程。 */
export function spawnSkillProjectile(this: BattleSkillHost, p: SkillProjectileSpawn): void {
  const vortex = Number(p.hitFlags?.['vortex'] ?? 0);
  const drag = Number(p.hitFlags?.['drag'] ?? 0);
  // 原作 main Co.vortexGather。渦流最多移動 600 單位。
  const ttlMs = vortex > 0 ? Math.min(p.ttlMs, 600_000 / Math.hypot(p.vx, p.vy)) : p.ttlMs;
  const carry: ProjectileCarry | undefined = vortex > 0 || drag > 0
    ? { kind: vortex > 0 ? 'vortex' : 'drag', multiplier: vortex || drag, targets: new Map() }
    : undefined;
  const projectile: RuntimeProjectile = {
    id: this.nextEntityId++,
    ...(p.skillAtom && { skillAtom: true }),
    skillId: p.skillId,
    isBasic: p.isBasic,
    owner: 'player',
    x: p.x,
    y: p.y,
    vx: p.vx,
    vy: p.vy,
    radius: p.radius,
    pierceLeft: p.pierce,
    ttlMs,
    maxTtlMs: ttlMs,
    carry,
    rawDamage: p.rawDamage,
    element: p.element,
    fx: p.fx,
    hitFlags: p.hitFlags,
    hitContext: p.hitContext,
    returning: p.returning,
    shakeOnShieldEnd: p.leadShield,
    hitIds: new Set<number>(),
  };
  this.projectiles.push(projectile);
  if (p.leadShield) {
    this.emitShake(180, 6);
    this.events.push(
      { type: 'fx', x: p.x, y: p.y, radius: p.radius, fx: 'fx_shield_bash_launch', durationMs: 380 },
      { type: 'sfx', sound: 'ef_magnumbreak', volume: skillCastVolume('ef_magnumbreak', 0.35), limit: 2 },
    );
  }
}

/** 將新舊技能特效交給相同的視覺事件及震動規則。 */
export function emitSkillFx(
  this: BattleSkillHost,
  x: number, y: number, radius: number, fx: string, durationMs: number | undefined, target?: SkillPoint, deferredMelee?: MeleeContact,
  ): void {
  const event = { type: 'fx' as const, x, y, radius, fx, durationMs,
    ...(target && { targetX: target.x, targetY: target.y }) };
  if (deferredMelee) legacyMeleeFeedback.add(event);
  this.events.push(event);
  if (fx === 'fx_bash_slam') this.events.push({
    type: 'boss_area_fx', area: { kind: 'circle', x, y, radius }, style: 'charge',
  });
  const shake = SKILL_EFFECT_SHAKES[fx];
  if (shake) this.emitShake(...shake);
}

/** 擷取施放及冷卻所需的角色數值，保留舊局資料的選用欄位。 */
function projectSkillStats(stats: BattleSkillHost['stats']): SkillStats {
  const {
    int, dex, matk, flatAspd, attackRate, damageMult, critChance, critMult, doubleChance, pierceChance, haste, castHaste,
    areaMult, areaBase, areaRun, reachMult, projSpeedMult, extraProjectiles, zenyMult, potionMult,
    skillMods, equipmentSkillMods, forgeSkillAffixes, gearProjectiles,
  } = stats;
  return {
    int, dex, matk, flatAspd, attackRate, damageMult, critChance, critMult, doubleChance, pierceChance, haste, castHaste,
    areaMult, areaBase, areaRun, reachMult, projSpeedMult, extraProjectiles, zenyMult, potionMult,
    skillMods, equipmentSkillMods, forgeSkillAffixes, gearProjectiles,
  };
}

/** 擷取技能威力與天賦擴充，沿用本次戰鬥數值整備產生的查詢表。 */
function projectSkillDerivedPower(derived: BattleSkillHost['derived']): SkillDerivedPower {
  const {
    standaloneBalanceRules, powerMelee, powerRanged, powerMagic, powerHybrid,
    jumpMelee, jumpRanged, jumpMagic, jumpHybrid, skillMelee, skillRanged, skillMagic, skillHybrid,
    basicExpBonus, hybridDmg, ext, skillHitMods, skillLevelSources, scalingStats,
  } = derived;
  return {
    standaloneBalanceRules, powerMelee, powerRanged, powerMagic, powerHybrid,
    jumpMelee, jumpRanged, jumpMagic, jumpHybrid, skillMelee, skillRanged, skillMagic, skillHybrid,
    basicExpBonus, hybridDmg, ext, skillHitMods, skillLevelSources, scalingStats,
  };
}

/** 擷取本步的增益數值。延遲工作仍經由 Host 查詢或消耗即時狀態。 */
function projectSkillBuffs(buffs: ActiveBuffSnapshot): SkillBuffs {
  const { blessing, crit, trueSight, haste, basicAttackRate, adrenaline } = buffs;
  return { blessing, crit, trueSight, haste, basicAttackRate, adrenaline };
}

const projections = new WeakMap<BattleSkillHost['stats'], {
  source: BattleSkillHost['derived']; stats: SkillStats; derived: SkillDerivedPower;
}>();

/** 換裝、配點與還原會替換面板物件。只共用面板投影，命中狀態與技能等級仍即時讀取。 */
export function skillProjection(host: Pick<BattleSkillHost, 'stats' | 'derived'>, mode: 'cached' | 'direct' = 'cached') {
  const previous = projections.get(host.stats);
  if (mode === 'cached' && previous?.source === host.derived) return previous;
  const projection = { source: host.derived, stats: projectSkillStats(host.stats), derived: projectSkillDerivedPower(host.derived) };
  if (mode === 'cached') projections.set(host.stats, projection);
  return projection;
}

/** 建立技能的數值快照與即時命令，保留同局亂數、事件佇列及實體順序。 */
export function buildSkillHost(this: BattleSkillHost, buffs: ActiveBuffSnapshot): SkillExecutionHost {
  const { stats, derived } = skillProjection(this);
  const converted = convertedBoltStats(this.derived);
  const iceTalent = activeWizardTalent(this, 'icePrison') || activeWizardTalent(this, 'thunderIceNeedle');
  const fireTalent = activeWizardTalent(this, 'doublePageChant');
  return {
    playerX: this.playerX,
    playerY: this.playerY,
    playerHp: this.hp,
    playerMaxHp: this.stats.maxHp,
    facingX: this.facingX,
    facingY: this.facingY,
    aimX: this.aimX,
    aimY: this.aimY,
    ownedSkills: this.skills,
    ...((this.config.knightTalentTrial === 'ironwall' || hasOfficialTalent(this.config.expeditionPlan, IRONWALL_BASH.id)) && this.config.expeditionPlan?.pickedTalents?.[IRONWALL_BASH.id] &&
      this.skills.some(slot => !slot.isBasic && slot.id === 'bash') && { ironwallBash: true as const }),
    ...(this.assassinTrial && { castTrialSkill: (slot, host) => castAssassinTrial(this, slot, host) }),
    ...(iceTalent ? { trackWizardColdBolt: true as const } : {}),
    ...(fireTalent && {
      onWizardFireBoltCast: (target, castIndex) => onWizardFireBoltCast(this, target, castIndex),
    }),
    ...(this.config.expeditionPlan?.pickedTalents?.[GUNPOWDER_BASH.id] && hasGunpowderBashSkills(this.skills) && {
      gunpowderBashTargets: (count, reach) => findGunpowderBashTargets(this, count, reach),
    }),
    stats,
    derived,
    ...(converted && { convertedBoltPower: skillProjection(converted) }),
    buffs: projectSkillBuffs(buffs),
    easyMode: this.difficulty.easy === 1,
    overflowRules: this.overflowRules,
    traceHits: this.config.training,
    ...(this.config.phasedSkills && { expeditionAgi: this.stats.agi }),
    zeroDamageSkillRules: this.zeroDamageSkillRules,
    starSkillRules: this.config.starSkillRules,
    deadTargetMultiHitRules: this.deadTargetMultiHitRules,
    projectileTargetsRules: this.projectileTargetsRules,
    multiTargetRules: this.multiTargetRules,
    combatBalanceRules: this.config.combatBalanceRules,
    skillAtoms: this.skillAtomsRules ? this.atomHost : undefined,
    skillAtomsRules: this.skillAtomsRules || undefined,
    rng: this.rng,
    ...(this.gearEffectRules === 2 && this.gearEffectIds.includes('artisan_strike') && {
      registerArtisanAttack: () => artisanStrike(this.gearEffectState, this.gearEffectIds, 2)?.radiusFactor,
    }),
    secondJobSkillRules: this.secondJobSkillRules,
    sharedSkillUpgrades: (slot) => hasAssassinTalent(this, 'cross_sonic')
      ? crossSonicUpgrades(slot, this) : sharedSkillUpgrades(slot, this.skills, this.derived),
    applyHitStatus: (targetId, skillId, flags, x, y) => this.applyHitStatus(targetId, skillId, flags, x, y),
    startSkillDash: (effect) => {
      if (this.skillDash) return false;
      this.skillDash = { effect, ageMs: 0 };
      return true;
    },
    applyArcanePull: (target, radius, power) => this.arcanePull(target, radius, power),
    summonMirror: (hp, durationMs) => {
      if (activeMirror(this.mirrorImage, this.elapsedMs)) return false;
      this.mirrorImage = createMirrorImage(this.playerX, this.playerY, this.facingX, this.facingY, hp, this.elapsedMs, durationMs);
      return true;
    },
    startVending: (effect) => this.startVending(effect),
    // 原作 Vending 把機器運作時間寫入 cdExtra。
    extraSkillCooldownMs: (id) => id === 'vending' ? this.vendingMachines.at(-1)?.skill.durationMs ?? 0 : 0,
    readPlayerPosition: () => ({ x: this.playerX, y: this.playerY }),
    elapsedMs: this.elapsedMs,
    readBuff: (id) => this.buffs.find((buff) => buff.id === id)?.value ?? 0,
    spendBuff: (id) => this.spendBuff(id),
    findEnemyById: (id) => this.findSkillEnemyById(id),
    trackEnemy: (id) => {
      const monster = this.monstersById.get(id);
      return monster ? () => this.toSkillTargetRef(monster) : undefined;
    },
    reserveBoltDamage: (id, amount) => {
      const monster = this.monstersById.get(id);
      if (!monster || monster.dead) return undefined;
      this.incomingBoltDamage.set(monster, (this.incomingBoltDamage.get(monster) ?? 0) + amount);
      return () => this.releaseBoltDamage(monster, amount);
    },
    echoDamageNumber: (series, targetId) => this.events.push({ type: 'damage_number_echo', series, targetId }),
    findNearestEnemy: (maxRange) => this.findNearestEnemy(maxRange),
    findNearestEnemies: (count, maxRange) => this.findNearestEnemies(count, maxRange),
    findEnemiesInRadius: (x, y, radius, order) => this.findEnemiesInRadius(x, y, radius, order),
    findRandomEnemies: (count, maxRange) => this.findRandomEnemies(count, maxRange),
    launchFalcon: (target, timing) => this.launchFalcon(target, timing),

    dealDirectDamage: (params) => this.dealSkillDamage(params),

    spawnProjectile: (projectile) => this.spawnSkillProjectile(projectile),

    spawnZone: (z) => {
      this.zones.push({
        id: this.nextEntityId++,
        skillId: z.skillId,
        owner: 'player',
        kind: z.kind,
        x: z.x,
        y: z.y,
        radius: z.radius,
        ttlMs: z.ttlMs,
        maxTtlMs: z.ttlMs,
        tickMs: z.tickMs,
        tickAccMs: z.tickMs - (z.firstTickMs ?? 0),
        pulseThroughExpiry: z.firstTickMs !== undefined,
        nearestTargetDelayMs: z.nearestTargetDelayMs,
        trapTriggers: z.trapTriggers,
        rawDamagePerTick: z.rawDamagePerTick,
        hitContext: z.hitContext,
        healPerTick: z.healPerTick,
        element: z.element,
        fx: z.fx,
        hitFlags: z.hitFlags,
        orbitAngle: z.orbitAngle,
        orbitRadius: z.orbitRadius,
        orbitSpeed: z.orbitSpeed,
      });
    },

    applyBuff: (id, value, durationMs, stacks) => this.addOrRefreshBuff(id, value, durationMs, stacks),
    healPlayer: (amount) => this.healPlayer(amount),
    grantShield: (amount) => {
      this.shield = Math.max(this.shield, amount);
    },
    emitSkillCast: (skillId, dirX, dirY, isCast, melee) => {
      if (skillId === 'enlarge_weight') this.emitShake(200, 6);
      if (skillId === 'demoralizing_shout') {
        this.emitShake(180, 3);
      }
      const castSound = BASIC_ATTACK_CAST_SOUNDS[skillId];
      if (castSound && !ACTIVE_SKILL_SPECS[skillId]?.sound) {
        this.events.push({ type: 'sfx', sound: castSound, volume: 0.45 });
      }
      if (isCast) {
        this.castAnimMs = 260;
        this.castElement = ACTIVE_SKILL_SPECS[skillId]?.element;
      } else {
        this.attackAnimMs = 220;
      }
      const event = {
        type: 'skill_cast',
        skillId,
        x: this.playerX,
        y: this.playerY,
        dirX,
        dirY,
        castAction: isCast ? 'cast' : 'attack',
      } as const;
      if (melee) meleeContacts.set(event, melee);
      this.events.push(event);
    },
    emitMultiCast: (count) => this.events.push({ type: 'multi_cast', count }),
    emitFx: (x, y, radius, fx, durationMs, target, melee) => this.emitSkillFx(x, y, radius, fx, durationMs, target, melee),
    emitSfx: (sound, volume, limit, melee) => {
      const event = { type: 'sfx' as const, sound, volume, ...(limit !== undefined && { limit }) };
      if (melee) legacyMeleeFeedback.add(event);
      this.events.push(event);
    },
    emitAreaFx: (area, style) => this.events.push({ type: 'boss_area_fx', area, style }),
    scheduleAction: (delayMs, fn) => {
      this.scheduled.push({ delayMs, fn });
    },

    grantZeny: (amount) => {
      this.zeny += amount;
    },
    consumeSelfHp: (amount) => {
      this.hp = Math.max(1, this.hp - amount);
    },
    applySignum: (targetId, value, durationSec, burst) => {
      this.applyMonsterSignum(targetId, value, durationSec, burst);
    },
    applyDetectMark: (targetId, value, durationSec) => {
      this.applyMonsterMark(targetId, value, durationSec, true);
    },
    applyVendMark: (targetId, durationSec) => {
      this.applyMonsterVendMark(targetId, durationSec);
    },
    onSkillCastComplete: (skillId, convertedBolt) => {
      if (!convertedBolt) runCastHooks(this.buildTalentHookHost(this.getBuffSnapshot()), skillId);
      applyCastCards(this.skills, skillId, this.rng);
    },
  };
}
