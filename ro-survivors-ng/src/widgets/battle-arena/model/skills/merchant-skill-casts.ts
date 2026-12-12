import { skillCastVolume } from '../battle-skill-audio';
import { mergeSkillHitFlags } from './skill-modifiers';
import type { DedicatedSkillCast } from './dedicated-skill-cast';

/** 依技能識別碼執行專用施放。呼叫端已完成施放條件檢查。 */
export const merchantSkillCasts = {
  steal_coin: ({ spec, eff, rawDamage, hitFlags, host, ie }) => {
    const target = host.findNearestEnemy(95 * host.stats.reachMult * eff.reachFactor);
    if (!target) return false;
    host.dealDirectDamage({
      targetId: target.id,
      rawDamage,
      skillId: spec.id,
      isBasic: false,
      element: 'neutral',
      hitFlags,
      fromX: host.playerX,
      fromY: host.playerY,
    });
    const zenyGain = Math.max(1, Math.round(4 * (1 + ie('coinZeny')) * host.stats.zenyMult));
    host.grantZeny?.(zenyGain);
    host.emitSfx('ef_steal', skillCastVolume('ef_steal', 0.45));
    return true;
  },

  graffiti: ({ spec, eff, hitFlags, host, durMs }) => {
    const target = host.findNearestEnemy(340);
    if (!target) return false;
    const radius = 110 * host.stats.areaMult * eff.areaFactor;
    host.spawnZone({
      skillId: spec.id,
      kind: 'ground',
      x: target.x,
      y: target.y,
      radius,
      ttlMs: durMs(7),
      tickMs: 500,
      rawDamagePerTick: 6 * eff.dmgFactor,
      element: 'neutral',
      fx: 'fx_graffiti',
      hitFlags: mergeSkillHitFlags(hitFlags, { slow: 0.6, mark: 0.1, markTime: 1 }),
    });
    host.emitSfx('water_spray', skillCastVolume('water_spray', 0.4));
    return true;
  },
} satisfies Readonly<Record<string, DedicatedSkillCast>>;
