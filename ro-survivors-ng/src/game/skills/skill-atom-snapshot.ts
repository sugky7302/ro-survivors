import { z } from 'zod';

const n = z.number().finite();
const unsigned = z.number().int().nonnegative();
const id = z.number().int().positive();
const key = z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_. -]*$/);
const flags = z.record(key, z.union([n, z.boolean(), z.string()]));
const position = { x: n, y: n };
const target = z.strictObject({
  ...position, id, defId: key, radius: n, hp: n, maxHp: n, incomingBoltDamage: n.optional(),
  isBoss: z.boolean(), isElite: z.boolean(), dead: z.boolean(),
});
const series = z.strictObject({ endsAtMs: n, echoesOnDeadTarget: z.literal(true).optional() });
const hitContext = z.strictObject({
  attackMultiplier: n.optional(), doubleAttack: z.literal(true).optional(), extraEcho: z.literal(true).optional(), suppressEquipmentProcs: z.literal(true).optional(),
  artisanStrikeRadiusFactor: n.optional(),
});
const damage = z.strictObject({
  skillId: key,
  element: key, rawDamage: n, fromX: n, fromY: n, isBasic: z.boolean(), hitFlags: flags, series: series.optional(), hitContext: hitContext.optional(),
});
const projectile = {
  ...position, skillId: key, isBasic: z.boolean(), vx: n, vy: n, radius: n, ttlMs: n,
  rawDamage: n, element: key, fx: key, hitFlags: flags.optional(), hitContext: hitContext.optional(),
  returning: z.boolean().optional(),
};
const inFlightProjectile = z.strictObject({
  ...projectile, id, skyrendSplit: z.boolean().optional(), pierceLeft: n, maxTtlMs: n, hitIds: z.array(id), shakeOnShieldEnd: z.boolean().optional(),
  carry: z.strictObject({
    kind: z.enum(['drag', 'vortex']), multiplier: n, targets: z.array(z.strictObject({ id, ...position })),
  }).optional(),
});
const damageFeedback = z.strictObject({
  type: z.literal('damage'), hitCount: z.number().int().min(1).max(32).optional(), sumHits: z.literal(true).optional(), ...position, amount: n, crit: z.boolean(), critTier: n.optional(),
  isPlayerTarget: z.boolean(), targetDefId: key.optional(),
  numberSeries: series.optional(), numberTargetId: id.optional(), numberElementMult: n.optional(), numberFinishedAtMs: n.optional(),
  skillId: key, element: key.optional(), status: z.enum(['poison', 'burn', 'bleed']).optional(), part: z.string().optional(),
});
const cone = { source: damage, radius: n, angle: n, halfAngle: n, fx: key };
const atom = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('showFx'), ...position, radius: n, fx: key, durationMs: n }),
  z.strictObject({ kind: z.literal('playSound'), event: z.strictObject({
    type: z.literal('sfx'), sound: key, volume: n, limit: n.optional(),
  }) }),
  z.strictObject({ kind: z.literal('hitFeedback'), targetId: id, hurtSound: key.optional(), event: damageFeedback }),
  z.strictObject({ kind: z.literal('areaHit'), source: damage, radius: n, fx: key, durationMs: n,
    scatter: z.strictObject({ area: n, factor: n }).optional() }),
  z.strictObject({ kind: z.literal('coneVolley'), ...cone, sound: key.optional(),
    echo: z.strictObject({ delayMs: n, scale: n, fx: key }).optional() }),
  z.strictObject({ kind: z.literal('coneEcho'), ...cone }),
  z.strictObject({ kind: z.literal('projectile'), projectile: z.strictObject({
    ...projectile, skillAtom: z.literal(true), pierce: n, leadShield: z.boolean().optional(),
  }) }),
  z.strictObject({ kind: z.literal('launch'), source: damage, target, reach: n, enabledFallback: z.boolean(),
    firstInGroup: z.boolean(), soundIndex: unsigned, atom: z.strictObject({
      id: key, type: z.literal('Emit'), target: z.enum(['nearest', 'random']), flightMs: unsigned, gapMs: unsigned, fx: key,
      fallback: z.strictObject({ launchRange: n, impactRange: n, reserve: n }).optional(),
      launchSounds: z.array(key).min(1).max(16).optional(), soundVolume: n.optional(), soundLimit: id.optional(),
    }) }),
  z.strictObject({ kind: z.literal('impact'), source: damage, aim: target,
    impactRange: n.optional(), reservation: n.optional() }),
  z.strictObject({ kind: z.literal('pulse'), source: damage, wave: unsigned, radius: n,
    scatter: n.optional(), sound: z.boolean(), deityFinal: z.literal(true).optional() }),
  z.strictObject({ kind: z.literal('zoneHit'), source: damage, targetId: id }),
]);
const monster = z.strictObject({
  id, defId: key, ...position, bornAtSec: n, hp: n, maxHp: n, elite: z.boolean(), isT3Unit: z.boolean(),
  radius: n, scale: n, exp: n, gemMult: n, damage: n, baseDamage: n, speedMult: n, hitFlashMs: n,
  vx: n, vy: n, kx: n, ky: n, facingX: n, facingY: n.optional(), mvpClearAtSec: n.optional(),
  mvpSummon: z.literal(true).optional(), summonerId: z.number().int().positive().optional(), combat: z.unknown(), bossTree: z.unknown().optional(),
});
const zone = z.strictObject({
  ...position, id, skillId: z.enum(['summon_flora', 'call_spirits']), owner: z.literal('player'), kind: z.enum(['ground', 'orbit']),
  radius: n, ttlMs: n, maxTtlMs: n, tickMs: n, tickAccMs: n, pulseThroughExpiry: z.boolean().optional(),
  nearestTargetDelayMs: n.optional(), rawDamagePerTick: n, element: key, fx: key, hitFlags: flags.optional(),
  hitContext: hitContext.optional(), orbitAngle: n.optional(), orbitRadius: n.optional(), orbitSpeed: n.optional(),
});

/** 受支援的技能延遲工作、施放者時鐘及必要場上實體。 */
export const skillAtomSnapshotSchema = z.strictObject({
  version: z.literal(1), seed: unsigned, elapsedMs: n, nextEntityId: id, hp: n, exp: n,
  facingX: n, facingY: n, aimX: n, aimY: n, spawnAcc: n, mvpClearUntilSec: n.optional(),
  nextHordeAtSec: n.optional(),
  rng: z.strictObject({ mode: z.enum(['mulberry32', 'lcg']), state: unsigned.max(0xffffffff) }).optional(),
  tasks: z.array(z.strictObject({ delayMs: n, atom, seriesGroup: unsigned.optional() })),
  bossIds: z.array(id), pickupIds: z.array(id), projectiles: z.array(inFlightProjectile).optional(),
  monsters: z.array(monster), zones: z.array(zone), player: z.unknown(),
});
