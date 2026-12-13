import type { SkillTargetRef } from '../../skill-execution-host';
import type { SkillHitFlags } from '../../skill-specs.schema';
import { skillCastVolume } from '../../battle-skill-audio';
import { computeEffectiveSkillMod, getEffectVal, mergeSkillHitFlags } from '../../skill-modifiers';
import { type CastHandler, standardCast } from '../shared/handler';
import { findStrongestTarget } from '../shared/strongest-target';

/** 受擊時先回擊攻擊者，再依原順序打擊周圍的其他敵人。 */
const counterKick: CastHandler['onPlayerHit'] = (slot, spec, attacker, host, startCooldown) => {
  const eff = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode);
  const radius = (spec.radius ?? 90) * host.stats.areaMult * eff.areaFactor;
  const rawDamage = spec.dmgBase * eff.dmgFactor;
  startCooldown();
  host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
  host.emitFx(host.playerX, host.playerY, radius, 'fx_counter_kick', 450);
  if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound));

  /** 以相同出手位置處理主目標和周圍目標。 */
  const hit = (target: SkillTargetRef, damage: number, hitFlags: SkillHitFlags): void => {
    host.dealDirectDamage({
      targetId: target.id,
      rawDamage: damage,
      skillId: spec.id,
      isBasic: false,
      element: spec.element,
      hitFlags,
      fromX: host.playerX,
      fromY: host.playerY,
    });
  };
  hit(attacker, rawDamage * 1.5, { knock: 260, ...spec.hit });
  for (const enemy of host.findEnemiesInRadius(host.playerX, host.playerY, radius)) {
    if (enemy.id !== attacker.id) hit(enemy, rawDamage, { knock: 180 });
  }
};

/** 跆拳少年及其轉職共用的施放表。受擊技不進入主動施放流程。 */
export const taekwonCastHandlers = {
  tornado_kick: { cast: standardCast },
  heel_drop: { cast: standardCast },
  roundhouse: { cast: standardCast },
  counter_kick: { onPlayerHit: counterKick },
  solar_burst: { cast: standardCast },
  full_moon_kick: { cast: standardCast },
  falling_star: { cast: standardCast, flightMs: 400, impactFx: true },
  esma: { cast: standardCast, flightMs: 250 },
  estin: { cast: standardCast },
  estun: { cast: standardCast },
  sprint: {
    cast: ({ spec, eff, host, durMs }) => {
      if (!host.findNearestEnemy(450)) return false;
      const spd = getEffectVal(spec, 'speed', eff.effectRank, 0.35);
      host.applyBuff('speed', spd, durMs(5));
      host.emitFx(host.playerX, host.playerY, 55, 'str_dust', 500);
      host.emitSfx('ef_incagility', skillCastVolume('ef_incagility', 0.45));
      return true;
    },
  },
  new_moon_kick: {
    cast: ({ spec, eff, rawDamage, hitFlags, host }) => {
      const target = findStrongestTarget(host, 320);
      if (!target) return false;
      host.emitSfx('hit_fist4', skillCastVolume('hit_fist4', 0.6));
      host.dealDirectDamage({
        targetId: target.id,
        rawDamage: 34 * eff.dmgFactor,
        skillId: spec.id,
        isBasic: false,
        element: 'neutral',
        hitFlags: mergeSkillHitFlags(hitFlags, { stun: 1, knock: 120 }),
        fromX: host.playerX,
        fromY: host.playerY,
      });
      host.emitFx(target.x, target.y, 65, 'fx_new_moon_kick', 350);
      return true;
    },
  },
  warmth_sun: {
    cast: ({ spec, eff, hitFlags, host, durMs }) => {
      if (!host.findNearestEnemy(300)) return false;
      const radius = 95 * host.stats.areaMult * eff.areaFactor;
      host.spawnZone({
        skillId: spec.id,
        kind: 'orbit',
        x: host.playerX,
        y: host.playerY,
        radius,
        ttlMs: durMs(8),
        tickMs: 500,
        firstTickMs: 500,
        rawDamagePerTick: 14 * eff.dmgFactor,
        element: 'fire',
        fx: 'fx_warmth_sun',
        hitFlags: mergeSkillHitFlags(hitFlags, { knock: 90 }),
        orbitAngle: 0,
        orbitRadius: 0,
        orbitSpeed: 0,
      });
      host.emitSfx('ef_firewall', skillCastVolume('ef_firewall', 0.4));
      return true;
    },
  },
  union: {
    cast: ({ host, ie, durMs }) => {
      if (!host.findNearestEnemy(400)) return false;
      const dur = durMs(15);
      if (host.consumeSelfHp) host.consumeSelfHp(Math.round(host.playerHp * 0.1));
      host.applyBuff('damage', 0.2 + ie('unionPower'), dur);
      host.applyBuff('haste', 20, dur);
      host.applyBuff('speed', 0.15, dur);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_union', 700);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus'));
      return true;
    },
  },
  kaizel: {
    cast: ({ host, durMs }) => {
      if (!host.findNearestEnemy(400)) return false;
      host.applyBuff('kaizel', 1, durMs(30));
      host.emitFx(host.playerX, host.playerY, 64, 'fx_kaizel', 700);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus', 0.4));
      return true;
    },
  },
  kaahi: {
    cast: ({ host, durMs }) => {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 300).length === 0) return false;
      host.applyBuff('kaahi', 1, durMs(15));
      host.emitFx(host.playerX, host.playerY, 64, 'fx_kaahi', 600);
      host.emitSfx('heal', skillCastVolume('heal', 0.4));
      return true;
    },
  },
  kaupe: {
    cast: ({ host, ie, durMs }) => {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 220).length === 0) return false;
      const charges = 3 + Math.round(ie('kaupeCharges'));
      host.applyBuff('kaupe', 1, durMs(20), charges);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_kaupe', 700);
      host.emitSfx('ef_hiding', skillCastVolume('ef_hiding', 0.4));
      return true;
    },
  },
} satisfies Record<string, CastHandler>;
