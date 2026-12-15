import { sourcedBuffId } from '../runtime/buff-sources';
import { ADVANCED_ACTIONS, type AdvancedCastContext } from './advanced-actions';
import type { AdvancedSkill } from './advanced-skills.schema';
import type { computeEffectiveSkillMod } from './skill-modifiers';
import {
  createDamageNumberSeries, type RuntimeSkillSlot, type SkillExecutionHost, type SkillGroundCast,
  type SkillTargetRef,
} from './skill-execution-host';
import type { SkillHitFlags } from './skill-specs.schema';
import { scaledSkillArea } from './casts/shared/area';

/** 檢查生命門檻並固定施放落點。多段傷害共用一個浮字群組，地面效果由單局保存。 */
export function castAdvancedSkill(
  skill: AdvancedSkill, slot: RuntimeSkillSlot, host: SkillExecutionHost,
  eff: ReturnType<typeof computeEffectiveSkillMod>, flags: SkillHitFlags | undefined,
  ground?: SkillGroundCast, imitate?: () => boolean,
): boolean {
  const { id, range, sound } = skill;
  const action = ADVANCED_ACTIONS[id];
  const hp = host.playerHp / host.playerMaxHp;
  if (!action || (skill.healing && hp >= 0.8) || (id === 'advanced_martyr' && hp <= 0.35) ||
      ((id === 'advanced_tension_relax' || id === 'advanced_berserk') && hp >= 0.6)) return false;
  const enemy = host.findNearestEnemy(range);
  if (!enemy && !(skill.self && skill.allowWithoutEnemy) && !(skill.ground && ground)) return false;
  const origin = { x: host.playerX, y: host.playerY };
  const point = skill.self ? origin : ground?.area ?? { x: enemy!.x, y: enemy!.y };
  const radius = scaledSkillArea(skill.radius ?? 0, host, eff.areaFactor);
  const durationMs = (skill.duration ?? 0) * eff.durationFactor * 1000;
  const damage = (skill.damage ?? 0) * eff.dmgFactor;
  const element = skill.tags.at(-1) ?? 'neutral';
  const extra = skill.type === 'single' ? Math.max(0, eff.countBonus + eff.targetsBonus) : 0;
  const others = extra ? host.findNearestEnemies(1 + extra, range).filter(t => t.id !== enemy?.id).slice(0, extra) : [];
  let series: ReturnType<typeof createDamageNumberSeries> | undefined;
  host.emitSkillCast(id, point.x - origin.x, point.y - origin.y, true);
  host.emitSfx(sound);

  /** 延遲命中須重查目標，避免對已死亡或被回收的怪物再次結算。 */
  const strike = (target: SkillTargetRef, ratio: number, status?: SkillHitFlags): void => {
    const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
    if (!current || current.dead) return;
    host.dealDirectDamage({
      targetId: current.id, rawDamage: damage * ratio, skillId: id, isBasic: false, element,
      hitFlags: { ...flags, ...status }, numberSeries: series, fromX: origin.x, fromY: origin.y,
    });
    const recovery = status?.['healOnKill'];
    if (typeof recovery === 'number' && host.findEnemyById && !(host.findEnemyById(current.id)?.hp ?? 0)) {
      host.healPlayer(host.playerMaxHp * recovery);
    }
  };
  const cast: AdvancedCastContext = {
    host, point, random: host.rng,
    /** 只有指定目標的招式才會讀取敵人，允許無目標時使用自補。 */
    get enemy() {
      if (!enemy) throw new Error('技能缺少指定目標 ' + id);
      return enemy;
    },
    show: (at, size) => host.emitFx(at.x, at.y, size, 'fx_' + id, 340),
    buff: effects => {
      cast.show(origin, 65);
      for (const [key, value] of Object.entries(effects)) {
        host.applyBuff(key === 'advancedReject' ? id : sourcedBuffId(key, id), value, durationMs);
      }
    },
    charge: (key, count) => {
      cast.show(origin, 60);
      host.applyBuff(key, count, durationMs, count);
    },
    heal: ratio => {
      cast.show(origin, radius);
      const bonus = (host.stats.skillMods[id]?.dmg ?? 0) + slot.mods.dmg;
      host.healPlayer(host.playerMaxHp * ratio * Math.min(2, 1 + bonus));
    },
    imitate: imitate ?? (() => false),
    hit: (target, ratio, status) => {
      strike(target, ratio, status);
      for (const other of others) strike(other, ratio, status);
    },
    repeat: (count, step, pulse) => {
      series = createDamageNumberSeries(host, (count - 1) * step * 1000);
      pulse(0);
      for (let index = 1; index < count; index++) {
        host.scheduleAction(index * step * 1000, () => pulse(index));
      }
    },
    area: (at, factor, status) => {
      cast.show(at, radius);
      for (const target of host.findEnemiesInRadius(at.x, at.y, radius)) {
        strike(target, factor(target), typeof status === 'function' ? status(target) : status);
      }
    },
    field: (at, count, step, ratio, status, delay = 0) => {
      cast.show(at, radius);
      const firstTickMs = delay * 1000;
      const tickMs = Math.max(1, step * 1000);
      host.spawnZone({
        x: at.x, y: at.y, radius, skillId: id, kind: 'ground', tickMs, firstTickMs,
        ttlMs: firstTickMs + (count - 1) * tickMs + 1, rawDamagePerTick: damage * ratio,
        element, fx: 'fx_' + id, hitFlags: { ...flags, ...status },
      });
    },
    line: (at, status) => {
      const dx = at.x - origin.x, dy = at.y - origin.y;
      const distance = Math.hypot(dx, dy) || 1;
      const length = skill.length ?? range;
      const width = scaledSkillArea(skill.width ?? 0, host, eff.areaFactor);
      host.emitFx(origin.x, origin.y, width, 'fx_' + id, 340, at);
      for (const target of host.findEnemiesInRadius(origin.x, origin.y, length)) {
        const x = target.x - origin.x, y = target.y - origin.y;
        if (x * dx + y * dy >= 0 && Math.abs(x * dy - y * dx) <= (width + target.radius) * distance) {
          strike(target, 1, status);
        }
      }
    },
  };
  action(cast);
  return true;
}
