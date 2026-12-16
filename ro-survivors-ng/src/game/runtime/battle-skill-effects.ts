import { MonsterTier } from '../monsters/monster.constants';
import { hitSkillArea } from '../skills/skill-area-hit';
import type { SkillPoint } from '../skills/skill-execution-host';
import { nearestWalkablePoint, sweepGroundMotion } from '@engine';
import { skillCastVolume } from '../skills/battle-skill-audio';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import type { SkillHitFlags } from '../skills/skill-specs.schema';
import { queryTalentExt } from '../characters/stats/compute-battle-stats';
import { type SkillTargetRef, createRuntimeSkillSlot, executeActiveSkill } from '../skills/skill-executor';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleSkillEffects = Pick<BattleSimulationContext,
  | 'applyMonsterPoison' | 'applyMonsterSlow' | 'applyMonsterStun' | 'buildSkillHost'
  | 'burstElementalConvergence' | 'derived' | 'emitShake' | 'events'
  | 'findEnemiesInRadius' | 'getBuffSnapshot' | 'mapBounds' | 'monsters'
  | 'rng' | 'scheduled' | 'stats'
>;

/** @2983938：以平方緩動靠近落點。 */
export function arcanePull(this: BattleSkillEffects, origin: SkillPoint, radius: number, power: number): void {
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
          }
        }
        if (burning && queryTalentExt(this.derived, 'elemConverge') > 0) this.burstElementalConvergence(origin, power);
      },
    });
  }
}

/** soul @2984595：拉動完成時的火焰爆發。 */
export function burstElementalConvergence(this: BattleSkillEffects, center: SkillPoint, power: number): void {
  const radius = 180 * this.stats.areaMult;
  this.events.push(
    { type: 'boss_area_fx', area: { kind: 'circle', ...center, radius }, style: 'blaze' },
    { type: 'sfx', sound: 'ef_firehit', volume: skillCastVolume('ef_firehit', 0.45), limit: 3 },
  );
  this.emitShake(180, 5);
  const host = this.buildSkillHost(this.getBuffSnapshot());
  hitSkillArea(host, {
    ...center, radius, rawDamage: 45 * power, skillId: 'arcane_shot',
    element: ACTIVE_SKILL_SPECS['arcane_shot']!.element,
    hitFlags: { burn: 1.5, burnTime: 10, knock: 120 },
  }, 'Convergencia elemental');
}

/** 將已決定的命中狀態（緩速、中毒、致盲、暈眩、擊退）套到有效目標。 */
export function applyHitStatus(this: BattleSkillEffects, targetId: number, skillId: string, flags: SkillHitFlags, x: number, y: number): void {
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
