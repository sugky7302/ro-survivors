import { skillCastVolume } from '../battle-skill-audio';
import { findStrongestTarget } from './casts/shared/strongest-target';
import { getEffectVal, mergeSkillHitFlags } from './skill-modifiers';
import type { DedicatedSkillCast } from './dedicated-skill-cast';

/** 依技能識別碼執行專用施放。呼叫端已完成施放條件檢查。 */
export const movementSkillCasts = {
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
} satisfies Readonly<Record<string, DedicatedSkillCast>>;
