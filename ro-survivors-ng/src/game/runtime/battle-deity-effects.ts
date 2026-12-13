import { MonsterTier } from '../monsters/monster.constants';
import { hitDeityArea } from '../skills/skill-deity-effects';
import type { SkillPoint } from '../skills/skill-execution-host';
import { nearestWalkablePoint, sweepGroundMotion } from '@engine';
import { skillCastVolume } from '../skills/battle-skill-audio';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import type { SkillHitFlags } from '../skills/skill-specs.schema';
import { queryTalentExt } from '../characters/stats/compute-battle-stats';
import { type SkillTargetRef, createRuntimeSkillSlot, executeActiveSkill } from '../skills/skill-executor';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleDeityEffects = Pick<BattleSimulationContext,
  | 'applyMonsterPoison' | 'applyMonsterSlow' | 'applyMonsterStun' | 'bastion' | 'buffs' | 'buildSkillHost'
  | 'burstBastion' | 'burstElementalConvergence' | 'derived' | 'elapsedMs' | 'emitShake' | 'events'
  | 'findEnemiesInRadius' | 'freeDeityCast' | 'getBuffSnapshot' | 'mapBounds' | 'monsters' | 'playerVx'
  | 'playerVy' | 'playerX' | 'playerY' | 'provokedUntil' | 'rng' | 'scheduled' | 'skills' | 'stats'
  | 'toSkillTargetRef' | 'updateVending' | 'yggdrasil'
>;

/** 判斷玩家是否仍在有效的世界樹範圍內。 */
export function isInsideYggdrasil(this: BattleDeityEffects): boolean {
  const tree = this.yggdrasil;
  return !!tree && this.elapsedMs < tree.expiresMs && Math.hypot(this.playerX - tree.x, this.playerY - tree.y) <= 110;
}

/** 回收已到期的神祇效果。 */
export function updateDeityObjects(this: BattleDeityEffects): void {
  if (this.bastion && this.bastion.expiresMs <= this.elapsedMs) this.burstBastion();
  this.updateVending();
}

/** main @624905：反擊為已吸收傷害的兩倍，最低為最大生命 10%。 */
export function burstBastion(this: BattleDeityEffects): void {
  const bastion = this.bastion;
  if (!bastion) return;
  this.bastion = null;
  this.buffs = this.buffs.filter((buff) => buff.id !== 'bastion');
  const radius = 90 * this.stats.areaMult;
  const host = this.buildSkillHost(this.getBuffSnapshot());
  host.emitFx(this.playerX, this.playerY, radius, 'fx_bastion_burst', 420);
  this.emitShake(200, 5);
  hitDeityArea(host, {
    x: this.playerX, y: this.playerY, radius, skillId: 'endure',
    rawDamage: Math.max(bastion.absorbed * 2, this.stats.maxHp * 0.1),
    element: 'neutral', hitFlags: { knock: 160 },
  }, 'Bastión (Deity)');
  this.freeDeityCast('demoralizing_shout');
  this.freeDeityCast('provoke');
}

/** 執行神祇觸發的額外施放。 */
export function freeDeityCast(this: BattleDeityEffects, skillId: string): void {
  const skill = this.skills.find((slot) => slot.id === skillId) ?? createRuntimeSkillSlot(skillId, false);
  executeActiveSkill(skill, this.buildSkillHost(this.getBuffSnapshot()));
}

/** @2983938：以平方緩動靠近落點。完成拉動時附加易傷四秒。 */
export function arcanePull(this: BattleDeityEffects, origin: SkillPoint, radius: number, mark: number, power: number): void {
  const targets = this.findEnemiesInRadius(origin.x, origin.y, radius).filter((target) => !target.isBoss);
  this.events.push({ type: 'fx', x: origin.x, y: origin.y, radius, fx: 'fx_arcane_pull', durationMs: 260 });
  for (let step = 1; step <= 8; step++) {
    const progress = (step / 8) ** 2;
    this.scheduled.push({
      delayMs: step * 260 / 8,
      fn: () => {
        let burning = false;
        for (const target of targets) {
          const monster = this.monsters.find((candidate) => candidate.id === target.id && !candidate.dead);
          if (!monster) continue;
          const dx = target.x - origin.x;
          const dy = target.y - origin.y;
          const distance = Math.hypot(dx, dy) || 1;
          const factor = 1 - Math.max(0, distance - 22) / distance * progress;
          Object.assign(monster, sweepGroundMotion(this.mapBounds, monster, {
            x: origin.x + dx * factor, y: origin.y + dy * factor,
          }, false));
          monster.kx = monster.ky = 0;
          if (step === 8) {
            monster.statuses.stunMs = Math.max(monster.statuses.stunMs, 500);
            burning ||= monster.statuses.burnMs > 0;
            if (mark > 0) {
              monster.statuses.vulnMult = Math.max(monster.statuses.vulnMult, mark);
              monster.statuses.vulnMs = Math.max(monster.statuses.vulnMs, 4000);
              monster.statuses.markedMs = Math.max(monster.statuses.markedMs, 4000);
            }
          }
        }
        if (burning && queryTalentExt(this.derived, 'elemConverge') > 0) this.burstElementalConvergence(origin, power);
      },
    });
  }
}

/** soul @2984595：拉動完成時的火焰爆發。 */
export function burstElementalConvergence(this: BattleDeityEffects, center: SkillPoint, power: number): void {
  const radius = 180 * this.stats.areaMult;
  this.events.push(
    { type: 'boss_area_fx', area: { kind: 'circle', ...center, radius }, style: 'blaze' },
    { type: 'sfx', sound: 'ef_firehit', volume: skillCastVolume('ef_firehit', 0.45), limit: 3 },
  );
  this.emitShake(180, 5);
  const host = this.buildSkillHost(this.getBuffSnapshot());
  hitDeityArea(host, {
    ...center, radius, rawDamage: 45 * power, skillId: 'arcane_shot',
    element: ACTIVE_SKILL_SPECS['arcane_shot']!.element,
    hitFlags: { burn: 1.5, burnTime: 10, knock: 120 },
  }, 'Convergencia elemental');
}

/** 將已決定的神祇命中效果套到有效目標。 */
export function applyDeityStatus(this: BattleDeityEffects, targetId: number, skillId: string, flags: SkillHitFlags, x: number, y: number): void {
  const target = this.monsters.find((monster) => monster.id === targetId && !monster.dead);
  if (!target) return;
  const boss = target.tier !== MonsterTier.Normal;
  if (flags.slow && flags.slowTime) {
    this.applyMonsterSlow(targetId, flags.slow, flags.slowTime * (boss ? 0.5 : 1));
  }
  if (flags.poisonDps) {
    const dps = flags.poisonDps * (1 + this.stats.poisonDmg + this.stats.dotDmg) * this.derived.poisonIntX;
    this.applyMonsterPoison(targetId, dps, 3 + this.stats.poisonTime, skillId);
  }
  if (boss) return;
  if (flags.blind) {
    target.statuses.blindMs = Math.max(target.statuses.blindMs, flags.blind * 1000);
    target.statuses.blindAngle = this.rng() * Math.PI * 2;
  }
  if (flags.stun) this.applyMonsterStun(targetId, flags.stun);
  if (flags.knock) {
    const dx = target.x - x;
    const dy = target.y - y;
    const distance = Math.hypot(dx, dy) || 1;
    target.kx += dx / distance * flags.knock;
    target.ky += dy / distance * flags.knock;
  }
}

/** 求得技能使用的目標背後位置。 */
export function stepBehind(this: BattleDeityEffects, target: SkillTargetRef): { x: number; y: number } {
  const angle = Math.atan2(target.y - this.playerY, target.x - this.playerX);
  const behindX = target.x + Math.cos(angle) * 34;
  const behindY = target.y + Math.sin(angle) * 34;
  // 原作 shadowstep `e.walk.nearestWalkable`：背後受阻時搜尋最近可行走點，而非留在原地。
  const dest = this.mapBounds.isWalkable
    ? nearestWalkablePoint(this.mapBounds.isWalkable, this.mapBounds.width, this.mapBounds.height, behindX, behindY)
    : { x: behindX, y: behindY };
  this.playerX = Math.max(24, Math.min(this.mapBounds.width - 24, dest.x));
  this.playerY = Math.max(24, Math.min(this.mapBounds.height - 24, dest.y));
  this.playerVx = this.playerVy = 0;
  return { x: this.playerX, y: this.playerY };
}

/** main @620358、@624584：非首領在 0.3 秒內以 cubic ease-out 靠近玩家。 */
export function chainProvoked(this: BattleDeityEffects, radius: number, durationMs: number): void {
  const x = this.playerX;
  const y = this.playerY;
  const targets = this.findEnemiesInRadius(x, y, radius);
  for (const target of targets) {
    this.provokedUntil.set(target.id, this.elapsedMs + durationMs);
    if (target.isBoss) continue;
    const angle = Math.atan2(target.y - y, target.x - x);
    const distance = 34 + this.rng() * 26;
    const endX = x + Math.cos(angle) * distance;
    const endY = y + Math.sin(angle) * distance;
    for (let step = 1; step <= 15; step++) {
      this.scheduled.push({
        delayMs: step * 20,
        fn: () => {
          const monster = this.monsters.find((candidate) => candidate.id === target.id && !candidate.dead);
          if (!monster) return;
          const progress = 1 - (1 - step / 15) ** 3;
          Object.assign(monster, sweepGroundMotion(this.mapBounds, monster, {
            x: target.x + (endX - target.x) * progress, y: target.y + (endY - target.y) * progress,
          }, false));
          monster.kx = monster.ky = 0;
          monster.statuses.stunMs = Math.max(monster.statuses.stunMs, 100);
        },
      });
    }
  }
  if (targets.some((target) => !target.isBoss)) this.emitShake(120, 2);
}

/** main @623177：對 Frost Diver 已凍結的首個目標施放 Cold Bolt。 */
export function castFrostDiverBolt(this: BattleDeityEffects, targetId: number): void {
  const monster = this.monsters.find((target) =>
    target.id === targetId && !target.dead && target.statuses.freezeMs > 0,
  );
  if (!monster) return;
  const coldBolt = this.skills.find((slot) => slot.id === 'coldbolt') ?? createRuntimeSkillSlot('coldbolt', false);
  const host = this.buildSkillHost(this.getBuffSnapshot());
  executeActiveSkill(coldBolt, host, undefined, this.toSkillTargetRef(monster));
}
