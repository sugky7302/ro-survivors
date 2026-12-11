import { BLITZ_DEADLY_FLIGHT, BLITZ_DIVE_INTERVAL_MS, DETECTING_FLIGHT, blitzFlight } from '../player/falcon-timing';
import { type SkillHitFlags } from '@entities/skill';
import { skillCastVolume } from '../battle-skill-audio';
import { compareTargetPriority } from '../combat/target-priority';
import { createDamageNumberSeries, type SkillExecutionHost, type SkillTargetRef } from './skill-execution-host';
import { getEffectVal } from './skill-modifiers';
import type { DedicatedSkillCast } from './dedicated-skill-cast';

/** 依技能識別碼執行專用施放。呼叫端已完成施放條件檢查。 */
export const falconSkillCasts = {
  blitz_beat: ({ spec, eff, rawDamage, hitFlags, host, ie }) => {
    const deadly = ie('deadlyDive') > 0;
    const radius = 50 * host.stats.areaMult * eff.areaFactor * (deadly ? 2 : 1);
    const candidates = host.findEnemiesInRadius(host.playerX, host.playerY, 480)
      .filter((enemy) => !enemy.dead && Math.hypot(enemy.x - host.playerX, enemy.y - host.playerY) <= 480);
    if (candidates.length === 0) return false;
    const count = deadly ? 1 : 1 + Math.max(0, eff.countBonus);
    const lastFlight = blitzFlight(count - 1);
    const numberSeries = deadly ? undefined
      : createDamageNumberSeries(host, lastFlight.outMs + (lastFlight.dives - 1) * BLITZ_DIVE_INTERVAL_MS);
    const cluster = deadly ? findBlitzCluster(candidates, host, radius) : undefined;
    const strikeFlags: SkillHitFlags = {
      ...hitFlags, sound: 'ef_hit2', knock: deadly ? 140 : 30,
      ...(deadly && { stun: 0.6, stunChance: 1 }),
    };
    for (let i = 0; i < count; i++) {
      const target = cluster ?? candidates[Math.floor(host.rng() * candidates.length)]!;
      const flight = deadly ? BLITZ_DEADLY_FLIGHT : blitzFlight(i);
      host.launchFalcon?.(target, flight);
      for (let dive = 0; dive < flight.dives; dive++) {
        host.scheduleAction(flight.outMs + dive * BLITZ_DIVE_INTERVAL_MS, () => {
          const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
          if (!current || current.dead) return;
          host.emitFx(current.x, current.y, radius, 'fx_blitz_beat', 400);
          host.emitSfx('hit_arrow', skillCastVolume('hit_arrow', deadly ? 0.6 : 0.35));
          for (const enemy of host.findEnemiesInRadius(current.x, current.y, radius)) {
            host.dealDirectDamage({
              targetId: enemy.id,
              rawDamage: 15 * eff.dmgFactor * (deadly ? 4.5 : 1) * (enemy.id === target.id ? 1 : 0.7),
              ...(numberSeries && { numberSeries }),
              skillId: spec.id,
              isBasic: false,
              element: 'neutral',
              hitFlags: strikeFlags,
              fromX: current.x,
              fromY: current.y,
            });
          }
        });
      }
    }
    return true;
  },

  detecting: ({ spec, eff, host, ie, durMs }) => {
    const count = 3 + Math.max(0, eff.countBonus);
    const targets = host.findEnemiesInRadius(host.playerX, host.playerY, 420)
      .sort((a, b) => compareTargetPriority(a, b) || b.hp - a.hp).slice(0, count);
    if (targets.length === 0) return false;
    const markVal = getEffectVal(spec, 'mark', eff.effectRank, 0.2) + ie('detectMark');
    const markSecs = 6 * eff.durationFactor;
    host.launchFalcon?.(targets[0]!, DETECTING_FLIGHT);
    for (const t of targets) {
      host.emitFx(t.x, t.y, 36, 'fx_detecting', 500);
      host.applyDetectMark?.(t.id, markVal, markSecs);
    }
    const dDmg = ie('detectDamage');
    const dCrit = ie('detectCrit');
    const dSpd = ie('detectSpeed');
    if (dDmg > 0) host.applyBuff('damage', dDmg, durMs(6));
    if (dCrit > 0) host.applyBuff('crit', dCrit, durMs(6));
    if (dSpd > 0) host.applyBuff('speed', dSpd, durMs(6));
    host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell', 0.4));
    return true;
  },
} satisfies Readonly<Record<string, DedicatedSkillCast>>;

/** 致命俯衝先鎖定首領。同級敵人中選擇能涵蓋最多同伴的落點。 */
function findBlitzCluster(candidates: readonly SkillTargetRef[], host: SkillExecutionHost, radius: number): SkillTargetRef {
  return candidates.reduce((best, candidate) => {
    const priority = compareTargetPriority(candidate, best);
    if (priority !== 0) return priority < 0 ? candidate : best;
    return host.findEnemiesInRadius(candidate.x, candidate.y, radius).length >
        host.findEnemiesInRadius(best.x, best.y, radius).length ? candidate : best;
  });
}
