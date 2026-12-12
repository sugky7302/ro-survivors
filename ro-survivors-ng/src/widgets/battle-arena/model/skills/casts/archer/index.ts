import type { SkillHitFlags } from '@entities/skill';
import { skillCastVolume } from '../../../battle-skill-audio';
import { compareTargetPriority } from '../../../combat/target-priority';
import { BLITZ_DEADLY_FLIGHT, BLITZ_DIVE_INTERVAL_MS, DETECTING_FLIGHT, blitzFlight } from '../../../player/falcon-timing';
import { fireDeityLine } from '../../skill-deity-effects';
import { createDamageNumberSeries, type SkillExecutionHost, type SkillTargetRef } from '../../skill-execution-host';
import { getEffectVal, mergeSkillHitFlags } from '../../skill-modifiers';
import { type CastHandler, standardCast } from '../shared/handler';

/** 登記弓箭手、獵人與詩人可施放的技能。通用技能沿用規格指定的原型。 */
export const archerCastHandlers: Readonly<Record<string, CastHandler>> = {
  double_strafe: { cast: standardCast },
  arrow_shower: { cast: standardCast },
  arrow_rain: { cast: standardCast },
  arrow_repel: { cast: standardCast },
  retreat: {
    cast: ({ spec, rawDamage, hitFlags, host, deityRank }) => {
      if (!host.startDeityDash) return null;
      const target = host.findNearestEnemy(260);
      if (!target) return false;
      const angle = Math.atan2(target.y - host.playerY, target.x - host.playerX);
      const started = host.startDeityDash({
        dirX: -Math.cos(angle), dirY: -Math.sin(angle), distance: 156, durationMs: 200,
        onLand: (point) => {
          // @2982978：落地獲得五次保證雙重施法與四秒移速。
          if (deityRank > 0) {
            host.applyBuff('windWalk', 1, Number.MAX_SAFE_INTEGER, 5);
            host.applyBuff('speed', 0.3 + 0.03 * (deityRank - 1), 4000);
            host.emitFx(point.x, point.y, 42, 'fx_wind_walk', 4000);
          }
          const aim = host.findEnemyById ? host.findEnemyById(target.id) : target;
          const direction = Math.atan2((aim?.y ?? host.playerY) - point.y, (aim?.x ?? host.playerX) - point.x);
          fireDeityLine(host, { ...point, skillId: spec.id, rawDamage, element: spec.element, hitFlags },
            { x: Math.cos(direction), y: Math.sin(direction) }, 540, 'Retreat');
        },
      });
      if (!started) return false;
      host.applyBuff('immune', 1, 1500);
      host.emitSfx('ef_hiding', skillCastVolume('ef_hiding', 0.45));
      return true;
    },
  },
  arcane_shot: { cast: standardCast },
  fire_arrow: { cast: standardCast },
  concentration: {
    cast: ({ spec, eff, host, durMs, deityRank }) => {
      if (!host.findNearestEnemy(500)) return false;
      const val = getEffectVal(spec, 'agiDex', eff.effectRank, 0.12);
      const duration = durMs(10);
      host.applyBuff('agiDex', val, duration);
      if (deityRank > 0) {
        host.applyBuff('trueSight', 0.5 + 0.05 * (deityRank - 1), duration);
        host.applyBuff('trueSightPierce', 0.1, duration);
        host.applyBuff('crit', 0.05, duration);
      }
      host.emitFx(host.playerX, host.playerY, 70, 'str_concentration', 600);
      host.emitSfx('ac_concentration', skillCastVolume('ac_concentration'));
      return true;
    },
  },
  blitz_beat: {
    cast: ({ spec, eff, hitFlags, host, ie }) => {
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
  },
  detecting: {
    cast: ({ spec, eff, host, ie, durMs }) => {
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
  },
  claymore_trap: {
    cast: ({ spec, eff, hitFlags, host, ie, durMs }) => {
      const targets = host.findNearestEnemies(3, 360);
      if (targets.length === 0) return false;
      const big = ie('bigCharge') > 0;
      const radius = 85 * host.stats.areaMult * eff.areaFactor * (big ? 1.6 : 1);
      const traps = big ? 1 : 2 + Math.max(0, eff.countBonus);
      const rearmCount = !big && ie('trapRearm') > 0 ? 2 : 1;
      host.emitSfx('ef_trapon', skillCastVolume('ef_trapon'));
      for (let i = 0; i < traps; i++) {
        const t = targets[i % targets.length]!;
        host.spawnZone({
          skillId: spec.id,
          kind: 'ground',
          x: host.playerX + (t.x - host.playerX) * 0.55 + (host.rng() - 0.5) * 40,
          y: host.playerY + (t.y - host.playerY) * 0.55 + (host.rng() - 0.5) * 30,
          radius,
          ttlMs: durMs(12),
          tickMs: 200,
          firstTickMs: 200,
          trapTriggers: rearmCount,
          rawDamagePerTick: 32 * eff.dmgFactor * (big ? 2 : 1),
          element: 'fire',
          fx: 'fx_claymore_trap',
          hitFlags: mergeSkillHitFlags(hitFlags, { knock: 120 }),
        });
      }
      return true;
    },
  },
  sandman: {
    cast: ({ spec, eff, hitFlags, host, ie }) => {
      const target = host.findNearestEnemy(340);
      if (!target) return false;
      const radius = 120 * host.stats.areaMult * eff.areaFactor;
      const sleepSec = getEffectVal(spec, 'sleep', eff.effectRank, 2.5) + ie('sleepExtra');
      const weaken = ie('sandWeaken');
      const slow = ie('sandSlow');
      const sandFlags = mergeSkillHitFlags(hitFlags, {
        stun: sleepSec,
        ...(weaken > 0 ? { weak: weaken, weakTime: sleepSec + 4 } : {}),
        ...(slow > 0 ? { slow: Math.min(0.65, 0.35 + slow), slowTime: sleepSec + slow } : {}),
      });
      for (const e of host.findEnemiesInRadius(target.x, target.y, radius)) {
        host.dealDirectDamage({
          targetId: e.id,
          rawDamage: 1,
          skillId: spec.id,
          isBasic: false,
          element: 'earth',
          hitFlags: sandFlags,
          fromX: target.x,
          fromY: target.y,
        });
      }
      if (ie('sandField') > 0) {
        host.spawnZone({
          skillId: spec.id,
          kind: 'ground',
          x: target.x,
          y: target.y,
          radius,
          ttlMs: 5000,
          tickMs: 1000,
          rawDamagePerTick: 1,
          element: 'earth',
          fx: 'fx_sandman',
          hitFlags: { slow: 0.45, weak: Math.max(0.15, weaken), weakTime: 2 },
        });
      }
      host.emitFx(target.x, target.y, radius, 'fx_sandman', 450);
      host.emitSfx('sandman', skillCastVolume('sandman'));
      return true;
    },
  },
  beast_strafing: { cast: standardCast },
  phantasmic_arrow: { cast: standardCast },
  arrow_vulcan: { cast: standardCast },
  dissonance: { cast: standardCast },
  lullaby: {
    cast: ({ spec, eff, hitFlags, host, ie }) => {
      const radius = 160 * host.stats.areaMult * eff.areaFactor;
      const targets = host.findEnemiesInRadius(host.playerX, host.playerY, radius);
      if (targets.length === 0) return false;
      const sleepSec = 3 + ie('lullabyTime');
      for (const e of targets) {
        host.dealDirectDamage({
          targetId: e.id,
          rawDamage: 1,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { stun: e.isBoss ? sleepSec * 0.5 : sleepSec }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
      host.emitFx(host.playerX, host.playerY, radius, 'fx_lullaby', 500);
      host.emitSfx('sandman', skillCastVolume('sandman', 0.4));
      return true;
    },
  },
  lokis_veil: {
    cast: ({ spec, eff, hitFlags, host, ie, durMs }) => {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 260).length === 0) return false;
      const radius = 150 * host.stats.areaMult * eff.areaFactor;
      const veilDmg = ie('veilDmg');
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: host.playerX,
        y: host.playerY,
        radius,
        ttlMs: durMs(8),
        tickMs: 500,
        rawDamagePerTick: veilDmg > 0 ? veilDmg * eff.dmgFactor : 1,
        element: 'neutral',
        fx: 'fx_lokis_veil',
        hitFlags: mergeSkillHitFlags(hitFlags, { weak: 0.5, weakTime: 1.5 }),
      });
      host.emitSfx('ef_hiding', skillCastVolume('ef_hiding'));
      return true;
    },
  },
  drum_battlefield: {
    cast: ({ host, ie, durMs }) => {
      if (!host.findNearestEnemy(450)) return false;
      const dur = durMs(12);
      host.applyBuff('damage', 0.15 + ie('drumPower'), dur);
      host.applyBuff('armor', 1 + ie('drumArmor'), dur);
      host.applyBuff('drum', 1, dur);
      host.emitFx(host.playerX, host.playerY, 80, 'fx_drum', 500);
      host.emitSfx('ef_rageburst', skillCastVolume('ef_rageburst', 0.4));
      return true;
    },
  },
  siegfried: {
    cast: ({ host, ie, durMs }) => {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 320).length === 0) return false;
      const dur = durMs(12);
      host.applyBuff('reduction', 0.15 + ie('siegPower'), dur);
      host.applyBuff('siegfried', 1, dur);
      const healPct = ie('siegHeal');
      if (healPct > 0) host.healPlayer(host.playerMaxHp * healPct);
      host.emitFx(host.playerX, host.playerY, 80, 'fx_siegfried', 500);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus', 0.4));
      return true;
    },
  },
};

/** 致命俯衝先鎖定首領。同級敵人中選擇能涵蓋最多同伴的落點。 */
function findBlitzCluster(candidates: readonly SkillTargetRef[], host: SkillExecutionHost, radius: number): SkillTargetRef {
  return candidates.reduce((best, candidate) => {
    const priority = compareTargetPriority(candidate, best);
    if (priority !== 0) return priority < 0 ? candidate : best;
    return host.findEnemiesInRadius(candidate.x, candidate.y, radius).length >
        host.findEnemiesInRadius(best.x, best.y, radius).length ? candidate : best;
  });
}
