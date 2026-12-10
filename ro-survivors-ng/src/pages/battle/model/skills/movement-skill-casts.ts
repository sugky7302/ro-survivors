import { skillCastVolume } from '../battle-skill-audio';
import { applyDeityStatusInRadius, fireDeityLine, startStampede } from './skill-deity-effects';
import { compareTargetPriority } from '../combat/target-priority';
import { type SkillExecutionHost, type SkillTargetRef } from './skill-execution-host';
import { getEffectVal, mergeSkillHitFlags } from './skill-modifiers';
import type { DedicatedSkillCast } from './dedicated-skill-cast';

/** 依技能識別碼執行專用施放。呼叫端已完成施放條件檢查。 */
export const movementSkillCasts = {
  hiding: ({ spec, eff, host, durMs, deityRank }) => {
    if (host.findEnemiesInRadius(host.playerX, host.playerY, 160).length === 0) return false;
    const dmg = getEffectVal(spec, 'dmg', eff.effectRank, 0.15);
    host.applyBuff('flee', 0.35, durMs(3));
    host.applyBuff('ambush', dmg, durMs(5));
    if (deityRank > 0) {
      // @3003409：煙霧彈的作用半徑 160，致盲兩秒。
      applyDeityStatusInRadius(host, host.playerX, host.playerY, 160, spec.id, { blind: 2, knock: 160 });
      host.emitFx(host.playerX, host.playerY, 128, 'fx_smoke_bomb', 1200);
    }
    host.emitFx(host.playerX, host.playerY, 0, 'fx_cloaking', durMs(3));
    host.emitSfx('ef_hiding', skillCastVolume('ef_hiding'));
    return true;
  },

  shadowstep: ({ spec, eff, rawDamage, hitFlags, host, ie, durMs, deityRank }) => {
    const near = host.findNearestEnemy(260);
    if (!near) return false;
    const stun = getEffectVal(spec, 'stun', eff.effectRank, 1.5);
    const flee = getEffectVal(spec, 'flee', eff.effectRank, 0.15);
    host.applyBuff('flee', flee, durMs(5));
    const ls = ie('stepLifesteal');
    if (ls > 0) host.applyBuff('lifesteal', ls, 1000);
    host.dealDirectDamage({
      targetId: near.id,
      rawDamage: 12 * eff.dmgFactor,
      skillId: spec.id,
      isBasic: false,
      element: spec.element,
      hitFlags: mergeSkillHitFlags(hitFlags, { stun }),
      fromX: host.playerX,
      fromY: host.playerY,
    });
    if (deityRank > 0) {
      // @3005916：出現時的波及半徑為 120。
      const point = host.stepBehind?.(near) ?? near;
      applyDeityStatusInRadius(host, point.x, point.y, 120, spec.id, { stun: 1, knock: 90 });
      host.emitFx(point.x, point.y, 120, 'fx_shadow_dance', 450);
    }
    host.emitFx(near.x, near.y, 55, 'fx_shadowstep', 450);
    host.emitSfx('ef_hiding', skillCastVolume('ef_hiding'));
    return true;
  },

  cart_rush: ({ spec, eff, rawDamage, hitFlags, host, ie, deityRank }) => {
    const range = 260 * host.stats.reachMult * eff.reachFactor;
    if (!host.findNearestEnemy(range)) return false;
    if (deityRank > 0 && host.startDeityDash) {
      return startStampede(host, eff.reachFactor, eff.dmgFactor, hitFlags, () => {
        const rushCart = ie('rushCart');
        if (rushCart > 0 && host.freeDeityCast && host.rng() < rushCart) host.freeDeityCast('cart_revolution');
      });
    }
    const targets = host.findEnemiesInRadius(host.playerX + host.facingX * 90, host.playerY + host.facingY * 90, 110 * host.stats.areaMult * eff.areaFactor);
    host.emitSfx('ef_magnumbreak', skillCastVolume('ef_magnumbreak', 0.35), 2);
    host.applyBuff('immune', 1, 500);
    for (const t of targets) {
      host.dealDirectDamage({
        targetId: t.id,
        rawDamage: 24 * eff.dmgFactor,
        skillId: spec.id,
        isBasic: false,
        element: 'neutral',
        hitFlags: mergeSkillHitFlags(hitFlags, { stun: 1.5, knock: 160 }),
        fromX: host.playerX,
        fromY: host.playerY,
      });
    }
    if (targets.length > 0) host.scheduleAction(0, () => host.emitSfx('ef_hit2', skillCastVolume('ef_hit2', 0.4), 3));
    const rushCart = ie('rushCart');
    if (rushCart > 0 && host.rng() < rushCart) {
      for (const t of host.findEnemiesInRadius(host.playerX, host.playerY, 140 * host.stats.areaMult)) {
        host.dealDirectDamage({
          targetId: t.id,
          rawDamage: 22 * eff.dmgFactor,
          skillId: 'cart_revolution',
          isBasic: false,
          element: 'neutral',
          hitFlags: { knock: 180 },
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
    }
    const cartEnd = { x: host.playerX + host.facingX * 280, y: host.playerY + host.facingY * 280 };
    host.emitFx(host.playerX, host.playerY, 110, 'fx_cart_rush', 500);
    host.emitFx(host.playerX, host.playerY, 75, 'fx_cart_rush_travel', 260, cartEnd);
    host.scheduleAction(260, () => host.emitFx(cartEnd.x, cartEnd.y, 80, 'fx_cart_rush_end', 400));
    return true;
  },

  retreat: ({ spec, rawDamage, hitFlags, host, deityRank }) => {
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

  sprint: ({ spec, eff, host, durMs }) => {
    if (!host.findNearestEnemy(450)) return false;
    const spd = getEffectVal(spec, 'speed', eff.effectRank, 0.35);
    host.applyBuff('speed', spd, durMs(5));
    host.emitFx(host.playerX, host.playerY, 55, 'str_dust', 500);
    host.emitSfx('ef_incagility', skillCastVolume('ef_incagility', 0.45));
    return true;
  },

  charge_attack: ({ spec, eff, rawDamage, hitFlags, host, ie }) => {
    const reach = 360 * host.stats.reachMult * eff.reachFactor;
    const target = findStrongestTarget(host, reach);
    if (!target) return false;
    const dist = Math.hypot(target.x - host.playerX, target.y - host.playerY);
    const distBonus = 1 + Math.min(1, dist / Math.max(1, reach));
    const stun = getEffectVal(spec, 'stun', eff.effectRank, 0.8);
    host.scheduleAction(200, () => {
      const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
      if (!current || current.dead) return;
      host.dealDirectDamage({
        targetId: target.id,
        rawDamage: 26 * eff.dmgFactor * distBonus,
        skillId: spec.id,
        isBasic: false,
        element: 'neutral',
        hitFlags: mergeSkillHitFlags(hitFlags, { stun, knock: 140, sound: 'ef_hit2' }),
        fromX: host.playerX,
        fromY: host.playerY,
      });
    });
    const pathPct = ie('chargePath');
    if (pathPct > 0) {
      const midX = (host.playerX + target.x) / 2;
      const midY = (host.playerY + target.y) / 2;
      for (const other of host.findEnemiesInRadius(midX, midY, Math.max(70, dist / 2))) {
        if (other.id === target.id) continue;
        host.dealDirectDamage({
          targetId: other.id,
          rawDamage: 26 * eff.dmgFactor * pathPct,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: { knock: 90 },
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
    }
    host.emitFx(target.x, target.y, 70, 'fx_charge_attack', 400);
    host.emitSfx('ef_bash', skillCastVolume('ef_bash'));
    return true;
  },

  shield_charge: ({ spec, eff, rawDamage, hitFlags, host }) => {
    const target = host.findNearestEnemy(360);
    if (!target) return false;
    const radius = 85 * host.stats.areaMult * eff.areaFactor;
    const stunChance = getEffectVal(spec, 'stun', eff.effectRank, 0.3);
    for (const e of host.findEnemiesInRadius(target.x, target.y, radius)) {
      host.dealDirectDamage({
        targetId: e.id,
        rawDamage: 24 * eff.dmgFactor,
        skillId: spec.id,
        isBasic: false,
        element: 'neutral',
        hitFlags: mergeSkillHitFlags(hitFlags, { stun: 1.2, stunChance, knock: 240 }),
        fromX: host.playerX,
        fromY: host.playerY,
      });
    }
    host.emitFx(target.x, target.y, radius, 'fx_shield_charge', 400);
    host.emitSfx('ef_shieldpress', skillCastVolume('ef_shieldpress'));
    return true;
  },

  cloaking: ({ host, ie, durMs }) => {
    if (host.findEnemiesInRadius(host.playerX, host.playerY, 200).length === 0) return false;
    const dur = durMs(6);
    host.applyBuff('speed', 0.2, dur);
    host.applyBuff('damage', 0.2 + ie('cloakDmg'), dur);
    host.applyBuff('flee', 0.3, dur);
    const cloakCrit = ie('cloakCrit');
    if (cloakCrit > 0) {
      host.scheduleAction(dur, () => host.applyBuff('crit', cloakCrit, 2000));
    }
    host.emitFx(host.playerX, host.playerY, 64, 'fx_cloaking', dur);
    host.emitSfx('cloaking', skillCastVolume('cloaking'));
    return true;
  },

  back_stab: ({ spec, eff, rawDamage, hitFlags, host }) => {
    const target = host.findNearestEnemy(300);
    if (!target) return false;
    host.emitSfx('attack_dagger', skillCastVolume('attack_dagger', 0.6));
    host.dealDirectDamage({
      targetId: target.id,
      rawDamage: 42 * eff.dmgFactor,
      skillId: spec.id,
      isBasic: false,
      element: 'neutral',
      hitFlags: mergeSkillHitFlags(hitFlags, { critBonus: 0.35 }),
      fromX: target.x,
      fromY: target.y,
    });
    host.emitFx(target.x, target.y, 60, 'fx_back_stab', 350);
    return true;
  },

  divest_weapon: ({ spec, eff, rawDamage, hitFlags, host, ie }) => {
    const targets = host.findNearestEnemies(2 + Math.max(0, eff.countBonus), 260);
    if (targets.length === 0) return false;
    const weakVal = 0.25 + ie('divestWeak');
    const weakSecs = 6 + ie('divestTime');
    for (const t of targets) {
      host.emitFx(t.x, t.y, 36, 'fx_divest_weapon', 750);
      host.dealDirectDamage({
        targetId: t.id,
        rawDamage: 1,
        skillId: spec.id,
        isBasic: false,
        element: 'neutral',
        hitFlags: mergeSkillHitFlags(hitFlags, { weak: weakVal, weakTime: weakSecs }),
        fromX: host.playerX,
        fromY: host.playerY,
      });
    }
    host.emitSfx('ef_steal', skillCastVolume('ef_steal'));
    return true;
  },

  new_moon_kick: ({ spec, eff, rawDamage, hitFlags, host }) => {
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
} satisfies Readonly<Record<string, DedicatedSkillCast>>;

/** 在有效攻擊範圍內依優先層級鎖定。同層先選目前生命值較高者。 */
function findStrongestTarget(host: SkillExecutionHost, reach: number): SkillTargetRef | undefined {
  return host.findEnemiesInRadius(host.playerX, host.playerY, reach)
    .filter((enemy) => !enemy.dead && Math.hypot(enemy.x - host.playerX, enemy.y - host.playerY) <= reach)
    .sort((a, b) => compareTargetPriority(a, b) || b.hp - a.hp)[0];
}
