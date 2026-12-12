import type { SkillHitFlags } from '@entities/skill';
import { skillCastVolume } from '../../../battle-skill-audio';
import type { DedicatedSkillCast } from '../../dedicated-skill-cast';
import { scaledSkillArea } from '../../skill-area-plans';
import { getEffectVal, mergeSkillHitFlags } from '../../skill-modifiers';

/** 在鎖定位置建立火屬性區域，並於同一次施放授予傷害增益。 */
export const castVolcano: DedicatedSkillCast = ({ spec, eff, hitFlags, host, groundCast, ie, durMs, areaX, areaY }) => {
  if (!groundCast && !host.findNearestEnemy(300)) return false;
  const radius = scaledSkillArea(140, host, eff.areaFactor);
  const dur = durMs(8);
  host.applyBuff('damage', 0.15 + ie('volcanoBuff'), dur);
  host.spawnZone({
    skillId: spec.id,
    kind: 'ground',
    x: areaX,
    y: areaY,
    radius,
    ttlMs: dur,
    tickMs: 500,
    firstTickMs: 500,
    rawDamagePerTick: 9 * eff.dmgFactor,
    element: 'fire',
    fx: 'fx_volcano',
    hitFlags,
  });
  host.emitSfx('ef_firewall', skillCastVolume('ef_firewall'));
  return true;
};

/** 建立定時傷害與治療的水屬性區域。 */
export const castDeluge: DedicatedSkillCast = ({ spec, eff, hitFlags, host, groundCast, ie, durMs, areaX, areaY }) => {
  if (!groundCast && !host.findNearestEnemy(300)) return false;
  const radius = scaledSkillArea(140, host, eff.areaFactor);
  const dur = durMs(8);
  const healTick = Math.max(4, Math.round(host.playerMaxHp * (0.01 + ie('delugeHeal') / 2)));
  host.spawnZone({
    skillId: spec.id,
    kind: 'ground',
    x: areaX,
    y: areaY,
    radius,
    ttlMs: dur,
    tickMs: 500,
    rawDamagePerTick: 8 * eff.dmgFactor,
    healPerTick: healTick,
    element: 'water',
    fx: 'fx_deluge',
    hitFlags: mergeSkillHitFlags(hitFlags, { slow: 0.35 }),
  });
  host.emitSfx('water_spray', skillCastVolume('water_spray'));
  return true;
};

/** 依共用亂數選擇效果。敵人不足時不消耗亂數。 */
export const castAbracadabra: DedicatedSkillCast = ({ spec, eff, hitFlags, host, ie }) => {
  const enemies = host.findEnemiesInRadius(host.playerX, host.playerY, 420);
  if (enemies.length === 0) return false;
  const luck = Math.round(ie('abraLuck') * 4);
  const table = [0, 1, 2, 3, 4, 5, ...Array.from({ length: Math.max(0, luck) }, (_v, idx) => (idx % 2 ? 3 : 5))];
  const roll = table[Math.floor(host.rng() * table.length)] ?? 0;
  host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell'));
  if (roll === 3) {
    host.healPlayer(host.playerMaxHp * 0.2);
    host.emitFx(host.playerX, host.playerY, 90, 'fx_abracadabra_heal', 450);
  } else if (roll === 5) {
    host.applyBuff('damage', 0.3, 6000);
    host.emitFx(host.playerX, host.playerY, 90, 'fx_abracadabra_luck', 450);
  } else {
    const elem = roll === 0 ? 'fire' : roll === 1 ? 'water' : roll === 2 ? 'wind' : 'neutral';
    const extraHit: SkillHitFlags = roll === 1 ? { freeze: 1.8 } : roll === 4 ? { stun: 1.5 } : {};
    if (roll === 1) host.emitFx(host.playerX, host.playerY, 180, 'fx_abracadabra_ice', 1000);
    if (roll === 4) host.emitFx(enemies[0]!.x, enemies[0]!.y, 160, 'fx_abracadabra_gravity', 450);
    for (const e of enemies.slice(0, roll === 2 ? 6 : 8)) {
      if (roll === 0) host.emitFx(e.x, e.y, 65, 'fx_abracadabra_meteor', 450);
      if (roll === 2) host.emitFx(e.x, e.y, 40, 'fx_abracadabra_lightning', 450);
      host.dealDirectDamage({
        targetId: e.id,
        rawDamage: 30 * eff.dmgFactor,
        skillId: spec.id,
        isBasic: false,
        element: elem,
        hitFlags: mergeSkillHitFlags(hitFlags, extraHit),
        fromX: host.playerX,
        fromY: host.playerY,
      });
    }
  }
  return true;
};

/** 在附近有敵人時啟用自動念咒增益。 */
export const castHindsight: DedicatedSkillCast = ({ spec, eff, host, durMs }) => {
  if (!host.findNearestEnemy(400)) return false;
  const secs = getEffectVal(spec, 'time', eff.effectRank, 10);
  host.applyBuff('hindsight', 1, durMs(secs));
  host.emitFx(host.playerX, host.playerY, 64, 'fx_hindsight', 600);
  host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell'));
  return true;
};
