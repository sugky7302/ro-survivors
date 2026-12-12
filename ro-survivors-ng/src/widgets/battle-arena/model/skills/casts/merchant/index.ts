import { skillCastVolume } from '../../../battle-skill-audio';
import { applyDeityStatusInRadius, startStampede } from '../../skill-deity-effects';
import { getEffectVal, mergeSkillHitFlags } from '../../skill-modifiers';
import type { CastHandler } from '../shared/handler';

/** 商人系譜（商人、鐵匠、鍊金術師）的專用施放處理器表。呼叫端已完成施放條件檢查。 */
export const merchantCastHandlers = {
  crazy_uproar: {
    cast: ({ eff, host, durMs, deityRank }) => {
      if (!host.findNearestEnemy(450)) return false;
      if (deityRank > 0) {
        // @3012218：三次基礎充能與一次神祇充能，命中增傷隨階級成長。
        host.applyBuff('marketCry', 0.15 + 0.03 * (deityRank - 1), Number.MAX_SAFE_INTEGER, 4 + eff.countBonus);
      } else {
        host.applyBuff('damage', 0.18 + eff.effectRank * 0.03, durMs(12));
      }
      host.emitFx(host.playerX, host.playerY, 75, 'str_loud', 600);
      host.emitSfx('mc_loud', skillCastVolume('mc_loud'));
      return true;
    },
  },

  enlarge_weight: {
    cast: ({ spec, eff, rawDamage, hitFlags, host, rank, durMs, deityRank }) => {
      host.emitSfx('ef_magnumbreak', skillCastVolume('ef_magnumbreak'), 2);
      host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell', 0.4));
      host.emitFx(host.playerX, host.playerY, 190, 'fx_armored_cart', 650);
      if (deityRank > 0) {
        // @3013490：架勢持續 4 秒，基礎治療 20%，神祇額外治療 bk(rank)。
        const duration = durMs(4);
        host.applyBuff('brace', 0.8, duration);
        host.applyBuff('slow', 0.25, duration);
        host.applyBuff('armoredCart', 1, duration);
        host.healPlayer(host.playerMaxHp * (0.35 + 0.02 * (deityRank - 1)));
        applyDeityStatusInRadius(host, host.playerX, host.playerY, 190, spec.id, { knock: 420 });
        return true;
      }
      host.applyBuff('brace', 0.4, durMs(8));
      for (const e of host.findEnemiesInRadius(host.playerX, host.playerY, 160)) {
        host.dealDirectDamage({
          targetId: e.id,
          rawDamage: 8 * eff.dmgFactor,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { knock: 260 }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
      return true;
    },
  },

  vending: {
    cast: ({ spec, eff, hitFlags, host, rank, ie, durMs, deityRank }) => {
      if (!host.startVending) return false;
      const blastRadius = 241.5 * (1 + 0.08 * (rank - 1)) * host.stats.areaMult * eff.areaFactor;
      const deity = deityRank > 0;
      const lureRadius = blastRadius * (deity ? 1.5 : 1);
      if (host.findEnemiesInRadius(host.playerX, host.playerY, lureRadius).length === 0) return false;
      const duration = durMs(getEffectVal(spec, 'secs', eff.effectRank, 3.5));
      host.startVending({
        x: host.playerX, y: host.playerY, deity, blastRadius, lureRadius, durationMs: duration,
        targetCount: Math.round(getEffectVal(spec, 'lure', eff.effectRank, 40)),
        damage: 115 * (1 + 0.2 * (rank - 1)) * eff.dmgFactor * (1 + 0.04 * duration / 1000),
        hitFlags, marked: ie('greatMerchant') > 0,
        doubleChance: ie('vendDouble') > 0 ? host.stats.doubleChance : 0,
      });
      host.emitSfx('ef_coin2', skillCastVolume('ef_coin2'), 2);
      return true;
    },
  },

  cart_rush: {
    cast: ({ spec, eff, rawDamage, hitFlags, host, ie, deityRank }) => {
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
  },

  greed: {
    cast: ({ spec, eff, rawDamage, hitFlags, host, ie }) => {
      const radius = (spec.radius ?? 150) * host.stats.areaMult * eff.areaFactor;
      const targets = host.findEnemiesInRadius(host.playerX, host.playerY, radius);
      host.applyBuff('pickup', 600, 600);
      for (const t of targets) {
        host.dealDirectDamage({
          targetId: t.id,
          rawDamage,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { knock: 60 }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
        host.grantZeny?.(Math.max(1, Math.round((1 + ie('greedZeny')) * host.stats.zenyMult)));
      }
      host.emitFx(host.playerX, host.playerY, radius, 'fx_greed', 450);
      host.emitSfx('ef_coin', skillCastVolume('ef_coin', 0.45));
      return true;
    },
  },

  weapon_perfection: {
    cast: ({ host, ie, durMs }) => {
      if (!host.findNearestEnemy(450)) return false;
      const dur = durMs(14);
      host.applyBuff('damage', 0.12, dur);
      host.applyBuff('wp', 1, dur);
      const wpHaste = ie('wpHaste');
      if (wpHaste > 0) host.applyBuff('haste', wpHaste, dur);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_weapon_perfection', 600);
      host.emitSfx('bs_refinesuccess', skillCastVolume('bs_refinesuccess'));
      return true;
    },
  },

  demonstration: {
    cast: ({ spec, eff, hitFlags, host, durMs }) => {
      const target = host.findNearestEnemy(340);
      if (!target) return false;
      const radius = 95 * host.stats.areaMult * eff.areaFactor;
      host.emitSfx('nj_throw', skillCastVolume('nj_throw', 0.4));
      host.scheduleAction(450, () => {
        host.emitSfx('ef_firewall', skillCastVolume('ef_firewall'));
        host.spawnZone({
          skillId: spec.id,
          kind: 'ground',
          x: target.x,
          y: target.y,
          radius,
          ttlMs: durMs(6),
          tickMs: 500,
          firstTickMs: 500,
          rawDamagePerTick: 10 * eff.dmgFactor,
          element: 'fire',
          fx: 'fx_demonstration',
          hitFlags,
        });
      });
      return true;
    },
  },

  call_homunculus: {
    cast: ({ spec, eff, hitFlags, host, ie, durMs }) => {
      if (!host.findNearestEnemy(400)) return false;
      const count = 1 + Math.max(0, eff.countBonus);
      const tickMs = Math.max(200, Math.round(1000 / (1 + ie('homunHaste'))));
      for (let i = 0; i < count; i++) {
        host.spawnZone({
          skillId: spec.id,
          kind: 'orbit',
          x: host.playerX - 40 - i * 30,
          y: host.playerY + 18,
          radius: 230,
          ttlMs: durMs(18),
          tickMs,
          firstTickMs: 400,
          nearestTargetDelayMs: 120,
          rawDamagePerTick: 18 * eff.dmgFactor,
          element: 'neutral',
          fx: 'fx_homunculus',
          hitFlags,
          orbitAngle: (i / count) * Math.PI * 2,
          orbitRadius: 75,
          orbitSpeed: 2.4,
        });
      }
      host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell', 0.4));
      return true;
    },
  },

  summon_flora: {
    cast: ({ spec, eff, hitFlags, host, durMs }) => {
      if (!host.findNearestEnemy(350)) return false;
      const count = 1 + Math.max(0, eff.countBonus);
      const radius = 170 * host.stats.areaMult * eff.areaFactor;
      for (let i = 0; i < count; i++) {
        const angle = host.rng() * Math.PI * 2;
        host.spawnZone({
          skillId: spec.id,
          kind: 'ground',
          x: host.playerX + Math.cos(angle) * 60,
          y: host.playerY + Math.sin(angle) * 45,
          radius,
          ttlMs: durMs(14),
          tickMs: 900,
          firstTickMs: 400,
          nearestTargetDelayMs: 200,
          rawDamagePerTick: 16 * eff.dmgFactor,
          element: 'neutral',
          fx: 'fx_summon_flora',
          hitFlags,
        });
      }
      host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell', 0.4));
      return true;
    },
  },

  potion_pitcher: {
    cast: ({ spec, eff, rawDamage, hitFlags, host, ie }) => {
      if (host.playerHp > host.playerMaxHp * 0.8) return false;
      const healPct = 0.25 + ie('pitcherHeal');
      host.healPlayer(Math.round(host.playerMaxHp * healPct * host.stats.potionMult));
      const pRegen = ie('pitcherRegen');
      if (pRegen > 0) host.applyBuff('regen', host.playerMaxHp * pRegen, 5000);
      const pBurst = ie('pitcherBurst');
      if (pBurst > 0) {
        const r = 120 * host.stats.areaMult;
        for (const e of host.findEnemiesInRadius(host.playerX, host.playerY, r)) {
          host.dealDirectDamage({
            targetId: e.id,
            rawDamage: pBurst * eff.dmgFactor,
            skillId: spec.id,
            isBasic: false,
            element: 'neutral',
            hitFlags: { knock: 100 },
            fromX: host.playerX,
            fromY: host.playerY,
          });
        }
      }
      host.emitFx(host.playerX, host.playerY, 65, 'fx_heal', 500);
      host.emitSfx('heal', skillCastVolume('heal'));
      return true;
    },
  },

  chemical_protection: {
    cast: ({ host, ie, durMs }) => {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 300).length === 0) return false;
      const dur = durMs(15);
      host.applyBuff('reduction', 0.12 + ie('cpPower'), dur);
      host.applyBuff('armor', 1, dur);
      host.applyBuff('cp', 1, dur);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_chemical_protection', 600);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus', 0.4));
      return true;
    },
  },
} satisfies Record<string, CastHandler>;
