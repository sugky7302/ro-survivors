import { invalidateBuffs } from './battle-buffs';
import { hasHunterFalcon } from '../characters/character.rules';
import type { FalconTiming } from '../skills/falcon-timing';
import { MonsterTier } from '../monsters/monster.constants';
import { type ActiveBuffSnapshot, applyBurn, accumulatePoison } from '../combat/damage-pipeline';
import { getBurnRampMultiplier, type HitHookTarget, type TalentHookActionHost } from '../talents/talent-hooks';
import { HINDSIGHT_BOLT_AUDIO, skillCastVolume } from '../skills/battle-skill-audio';
import type { SkillTargetRef } from '../skills/skill-executor';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleTalentEffects = Pick<BattleSimulationContext,
  | 'addOrRefreshBuff' | 'applyMonsterBurn' | 'applyMonsterMark' | 'applyMonsterPoison' | 'applyMonsterSignum'
  | 'applyMonsterSlow' | 'applyMonsterStun' | 'applyRawDamageToMonster' | 'buffs' | 'canTargetMonster'
  | 'config' | 'damageMonsterWithPipeline' | 'deityRankFor' | 'derived' | 'elapsedMs' | 'emitShake'
  | 'events' | 'healPlayer' | 'hookState' | 'hp' | 'lastIceBurstShakeMs' | 'launchFalcon' | 'monsters'
  | 'moving' | 'nextEntityId' | 'playerX' | 'playerY' | 'reduceSkillCooldown' | 'rng' | 'scheduled'
  | 'skills' | 'spawnFieldZone' | 'spendBuff' | 'stats' | 'toHitHookTarget' | 'triggerFreeSkillCast'
  | 'zones'
>;

/** 提供天賦反應的怪物狀態，以及連鎖選取所需的優先層級。 */
export function toHitHookTarget(this: BattleTalentEffects, m: RuntimeMonster): HitHookTarget {
  return {
    id: m.id,
    x: m.x,
    y: m.y,
    hp: m.hp,
    maxHp: m.maxHp,
    isBoss: m.tier !== MonsterTier.Normal,
    isElite: m.elite,
    dead: m.dead,
    statuses: m.statuses,
  };
}

/** 出征獵人可由技能卡派出獵鷹。舊局仍檢查天賦。記錄起飛瞬間，繪圖端再追蹤移動中的目標。 */
export function launchFalcon(this: BattleTalentEffects, target: Pick<SkillTargetRef, 'id' | 'x' | 'y'>, timing: FalconTiming): void {
  const hero = this.config.character;
  if (!hasHunterFalcon(hero) && !(this.config.expeditionPlan && hero.job === 'hunter')) return;
  this.events.push({
    type: 'falcon_flight', ...timing, elapsedMs: this.elapsedMs, targetId: target.id,
    from: { x: this.playerX, y: this.playerY }, target: { x: target.x, y: target.y },
  });
}

/** 讓天賦反應共用戰鬥傷害、增益與音效事件。 */
export function buildTalentHookHost(this: BattleTalentEffects, buffs: ActiveBuffSnapshot): TalentHookActionHost {
  return {
    nowSec: this.elapsedMs / 1000,
    playerX: this.playerX,
    playerY: this.playerY,
    playerHp: this.hp,
    playerMaxHp: this.stats.maxHp,
    playerMoving: this.moving,
    stats: this.stats,
    derived: this.derived,
    deityRank: (skillId) => this.deityRankFor(skillId),
    launchFalcon: (target, timing) => this.launchFalcon(target, timing),
    buffs,
    hookState: this.hookState,
    rng: this.rng,
    findEnemiesInRadius: (x, y, radius) =>
      this.monsters
        .filter((m) => this.canTargetMonster(m) && Math.hypot(m.x - x, m.y - y) <= radius + m.radius)
        .map((m) => this.toHitHookTarget(m)),
    dealFlatDamage: (p) => {
      const target = this.monsters.find((m) => m.id === p.targetId && !m.dead);
      if (!target) return;
      if (p.finalDamage) {
        this.applyRawDamageToMonster(target, Math.max(1, Math.round(p.amount)), false, p.skillId, p.element,
          undefined, p.part);
        return;
      }
      if (p.skillId === 'hindsight' && p.element) {
        const cast = HINDSIGHT_BOLT_AUDIO[p.element]?.cast;
        if (cast) this.events.push(
          { type: 'fx', x: target.x, y: target.y, radius: 42, fx: `fx_hindsight_${p.element}`, durationMs: 400 },
          { type: 'sfx', sound: cast, volume: skillCastVolume(cast, 0.3), limit: 3 },
        );
      }
      this.damageMonsterWithPipeline({
        monster: target,
        rawDamage: p.amount,
        skillId: p.skillId,
        part: p.part === 'Oratio' ? p.part : undefined,
        // 碎冰沿用既有命中鉤子，傷害紀錄使用原作的分項。
        damagePart: p.part === 'Estallido helado' ? p.part : undefined,
        autoCast: p.skillId === 'hindsight' || p.part === 'Halcón libre',
        isBasic: false,
        element: p.element ?? 'neutral',
        fromX: p.fromX ?? this.playerX,
        fromY: p.fromY ?? this.playerY,
      });
    },
    applyBurn: (targetId, total, secs, skillId) => this.applyMonsterBurn(targetId, total, secs, skillId),
    applyPoison: (targetId, dps, secs, skillId) => this.applyMonsterPoison(targetId, dps, secs, skillId),
    applySlow: (targetId, factor, secs) => this.applyMonsterSlow(targetId, factor, secs),
    applyStun: (targetId, secs) => this.applyMonsterStun(targetId, secs),
    applyMark: (targetId, value, secs, isDetecting) => this.applyMonsterMark(targetId, value, secs, isDetecting),
    applySignum: (targetId, value, secs, burst) => this.applyMonsterSignum(targetId, value, secs, burst),
    addBuff: (id, value, durationMs, stacks) => this.addOrRefreshBuff(id, value, durationMs, stacks),
    spendBuff: (id) => this.spendBuff(id),
    healPlayer: (amount) => this.healPlayer(amount),
    spawnFieldZone: (x, y, radius, durationMs, tickMs, rawDmg, skillId) =>
      this.spawnFieldZone(x, y, radius, durationMs, tickMs, rawDmg, skillId),
    reduceSkillCooldown: (skillId, factorOrMaxSec, isMaxSec) =>
      this.reduceSkillCooldown(skillId, factorOrMaxSec, isMaxSec),
    triggerFreeSkillCast: (skillId, damageMult) => this.triggerFreeSkillCast(skillId, damageMult),
    scheduleAction: (delayMs, fn) => {
      this.scheduled.push({ delayMs, fn });
    },
    emitSfx: (sound, volume, limit) => {
      this.events.push({ type: 'sfx', sound, volume, ...(limit !== undefined && { limit }) });
    },
    emitFx: (x, y, radius, fx, durationMs) => {
      this.events.push({ type: 'fx', x, y, radius, fx, durationMs });
      // 原作 vQ 的碎冰震動間隔為 120 毫秒。
      if (fx === 'fx_ice_burst' && this.elapsedMs - this.lastIceBurstShakeMs >= 120) {
        this.lastIceBurstShakeMs = this.elapsedMs;
        this.emitShake(150, 3);
      }
    },
  };
}

/** 消耗指定增益，有成功消耗時回傳 true。 */
export function spendBuff(this: BattleTalentEffects, id: string): boolean {
  const buff = this.buffs.find((b) => b.id === id);
  if (!buff) return false;
  if (buff.stacks > 1) {
    invalidateBuffs(this.buffs);
    buff.stacks -= 1;
    return true;
  }
  this.buffs = this.buffs.filter((b) => b !== buff);
  return true;
}

/** 記錄目標的燃燒傷害與來源。 */
export function applyMonsterBurn(this: BattleTalentEffects, targetId: number, total: number, secs: number, skillId: string): void {
  const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
  if (!m) return;
  const ramp = getBurnRampMultiplier(this.hookState, this.elapsedMs / 1000);
  const scaled = total * ramp;
  applyBurn(m.statuses, skillId, scaled / secs, secs * 1000);
}

/** 記錄目標的中毒傷害與來源。 */
export function applyMonsterPoison(this: BattleTalentEffects, targetId: number, dps: number, secs: number, skillId: string): void {
  const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
  if (!m) return;
  accumulatePoison(m.statuses, skillId, dps, secs * 1000);
}

/** 套用可作用於目標的減速時間和倍率。 */
export function applyMonsterSlow(this: BattleTalentEffects, targetId: number, factor: number, secs: number): void {
  const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
  if (!m) return;
  m.statuses.slowMs = Math.max(m.statuses.slowMs, secs * 1000);
  m.statuses.slowFactor = Math.max(m.statuses.slowFactor, factor);
}

/** 套用可作用於目標的暈眩時間。 */
export function applyMonsterStun(this: BattleTalentEffects, targetId: number, secs: number): void {
  const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
  if (!m) return;
  m.statuses.stunMs = Math.max(m.statuses.stunMs, secs * 1000);
}

/** 記錄目標標記的持續時間、強度與識破來源。 */
export function applyMonsterMark(this: BattleTalentEffects, targetId: number, value: number, secs: number, isDetecting?: boolean): void {
  const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
  if (!m) return;
  if (isDetecting) {
    m.statuses.detectMarkMs = Math.max(m.statuses.detectMarkMs, secs * 1000);
    m.statuses.detectMarkValue = value;
  } else {
    m.statuses.preyMs = Math.max(m.statuses.preyMs, secs * 1000);
  }
}

/** 記錄天使之怒的時間與爆發資料。 */
export function applyMonsterSignum(this: BattleTalentEffects, targetId: number, value: number, secs: number, burst: number): void {
  const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
  if (!m) return;
  m.statuses.signumMs = Math.max(m.statuses.signumMs, secs * 1000);
  m.statuses.signumValue = value;
  m.statuses.signumBurst = burst;
}

/** 記錄販賣機作用於目標的標記時間。 */
export function applyMonsterVendMark(this: BattleTalentEffects, targetId: number, secs: number): void {
  const m = this.monsters.find((mon) => mon.id === targetId && !mon.dead);
  if (!m) return;
  m.statuses.vendMarkMs = Math.max(m.statuses.vendMarkMs, secs * 1000);
}

/** 依技能命中配置建立持續作用的場地區域。 */
export function spawnFieldZone(
  this: BattleTalentEffects,
  x: number,
    y: number,
    radius: number,
    durationMs: number,
    tickMs: number,
    rawDmg: number,
    skillId: string,
  ): void {
  this.zones.push({
    id: this.nextEntityId++,
    skillId,
    owner: 'player',
    kind: 'ground',
    x,
    y,
    radius,
    ttlMs: durationMs,
    maxTtlMs: durationMs,
    tickMs,
    tickAccMs: tickMs,
    rawDamagePerTick: rawDmg,
    element: 'neutral',
    fx: 'fx_field',
  });
}

/** 依技能規則調整已有槽位的剩餘冷卻。 */
export function reduceSkillCooldown(this: BattleTalentEffects, skillId: string, factorOrMaxSec: number, isMaxSec: boolean): void {
  const slot = this.skills.find((s) => s.id === skillId);
  if (!slot) return;
  if (isMaxSec) slot.cooldownMs = Math.min(slot.cooldownMs, factorOrMaxSec * 1000);
  else slot.cooldownMs = Math.max(0, slot.cooldownMs * factorOrMaxSec);
}

/** 依技能配置觸發額外施放。 */
export function triggerFreeSkillCast(this: BattleTalentEffects, skillId: string, _damageMult: number): void {
  const slot = this.skills.find((s) => s.id === skillId);
  if (!slot) return;
  slot.cooldownMs = 0;
}
