/**
 * acolyte 系譜（一轉 acolyte、二轉 priest／monk）的專用施放處理器。
 * 只依賴 skill-execution-host 的 Host 介面與 casts/shared 共用 helper；跨職業的共用邏輯留在 skills/。
 */
import { skillCastVolume } from '../../../battle-skill-audio';
import { scheduleColuceo, scheduleEpiclesis } from '../../skill-deity-effects';
import { getEffectVal, mergeSkillHitFlags } from '../../skill-modifiers';
import { scaledSkillArea } from '../../skill-area-plans';
import type { CastHandler } from '../shared/handler';

/** acolyte、priest 與 monk 的技能 ID 對應到專用施放處理器。 */
export const acolyteCastHandlers = {
  heal: {
    cast: ({ spec, eff, rawDamage, hitFlags, host, ie, groundDurFactor, deityRank }) => {
      const healBase = getEffectVal(spec, 'heal', eff.effectRank, 13) * (1 + host.stats.int * 0.04) * 0.5;
      const healAmount = healBase * (eff.forge?.baseDamageFactor ?? eff.dmgFactor);
      const damageAmount = healBase * eff.dmgFactor;
      const r = scaledSkillArea(spec.radius ?? 140, host, eff.areaFactor);
      const near = host.findEnemiesInRadius(host.playerX, host.playerY, r);
      const hasFountain = ie('fountain') > 0;
      if (host.playerHp >= host.playerMaxHp && near.length === 0 && !hasFountain) return false;
      if (host.playerHp < host.playerMaxHp) {
        host.healPlayer(Math.max(10, Math.round(healAmount)));
      }
      const graceBonus = ie('graceDmg');
      if (graceBonus > 0) {
        host.applyBuff('grace', graceBonus, 8000);
      }
      for (const target of near) {
        host.dealDirectDamage({
          targetId: target.id,
          rawDamage: Math.max(8, damageAmount),
          skillId: spec.id,
          isBasic: false,
          element: 'holy',
          hitFlags: mergeSkillHitFlags(hitFlags, { undeadMult: 2 }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
      if (hasFountain) {
        const pools = 1 + Math.max(0, eff.countBonus);
        for (let i = 0; i < pools; i++) {
          const angle = (i / pools) * Math.PI * 2;
          host.spawnZone({
            skillId: 'heal',
            kind: 'ground',
            x: host.playerX + Math.cos(angle) * 65,
            y: host.playerY + Math.sin(angle) * 65,
            radius: 75 * host.stats.areaMult * eff.areaFactor,
            ttlMs: Math.round(5000 * eff.durationFactor * groundDurFactor),
            tickMs: 1000,
            rawDamagePerTick: Math.max(6, damageAmount * 0.5),
            healPerTick: Math.max(6, Math.round(healAmount * 0.35)),
            element: 'holy',
            fx: 'fx_heal',
          });
        }
      }
      if (deityRank > 0) {
        scheduleColuceo(host, {
          x: host.playerX, y: host.playerY, radius: r, skillId: spec.id,
          rawDamage: Math.max(8, damageAmount), element: 'holy', hitFlags: { knock: 30 },
        }, healAmount, deityRank);
      }
      host.emitFx(host.playerX, host.playerY, r, 'fx_heal', 500);
      host.emitFx(host.playerX, host.playerY, r, 'fx_heal_column', 1500);
      host.emitSfx('heal', skillCastVolume('heal'));
      return true;
    },
  },

  blessing: {
    cast: ({ spec, eff, host, rank, ie, durMs, deityRank }) => {
      const dmg = getEffectVal(spec, 'dmg', eff.effectRank, 0.12);
      const dur = durMs(12);
      host.applyBuff('blessing', dmg, dur);
      const blessHaste = ie('blessHaste');
      if (blessHaste > 0) host.applyBuff('haste', blessHaste, dur);
      if (deityRank > 0) {
        // Clementia：sM(rank)=1.5+.25*(rank-1)，受 MATK 加成。
        host.applyBuff('regen', (1.5 + 0.25 * (deityRank - 1)) * (1 + host.stats.matk / 150), dur);
      }
      host.emitFx(host.playerX, host.playerY, 70, 'fx_blessing', 600);
      host.emitSfx('ef_blessing', skillCastVolume('ef_blessing'));
      return true;
    },
  },

  sanctuary: {
    cast: ({ spec, eff, hitFlags, host, ie, durMs, groundDurFactor }) => {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 300).length === 0 && host.playerHp >= host.playerMaxHp) {
        return false;
      }
      const radius = 130 * host.stats.areaMult * eff.areaFactor;
      const healPerTick = Math.max(6, Math.round(host.playerMaxHp * (0.025 + ie('sanctHeal')) * 0.5));
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: host.playerX,
        y: host.playerY,
        radius,
        ttlMs: Math.round(durMs(8) * groundDurFactor),
        tickMs: 500,
        rawDamagePerTick: 12 * eff.dmgFactor,
        healPerTick,
        element: 'holy',
        fx: 'fx_sanctuary',
        hitFlags: mergeSkillHitFlags(hitFlags, { undeadMult: 2 }),
      });
      host.emitSfx('heal', skillCastVolume('heal'));
      return true;
    },
  },

  safety_wall: {
    cast: ({ eff, host, ie, durMs }) => {
      const charges = 3 + Math.round(ie('wallHits'));
      host.applyBuff('safetywall', 1, durMs(15), charges);
      host.grantShield(Math.max(20, Math.round(host.playerMaxHp * 0.2 * eff.durationFactor)));
      host.emitFx(host.playerX, host.playerY, 75, 'fx_safety_wall', 700);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus'));
      return true;
    },
  },

  impositio: {
    cast: ({ host, ie, durMs }) => {
      if (!host.findNearestEnemy(450)) return false;
      const dur = durMs(14);
      host.applyBuff('damage', 0.16 + ie('impoPower'), dur);
      host.applyBuff('impositio', 1, dur);
      host.emitFx(host.playerX, host.playerY, 70, 'fx_impositio', 500);
      host.emitSfx('ef_blessing', skillCastVolume('ef_blessing'));
      return true;
    },
  },

  magnificat: {
    cast: ({ spec, eff, host, ie, durMs }) => {
      const dur = durMs(12);
      const haste = getEffectVal(spec, 'haste', eff.effectRank, 30) + ie('magniPower') * 100;
      host.applyBuff('haste', haste, dur);
      host.applyBuff('magnificat', 1, dur);
      const regenPct = ie('magniRegen');
      if (regenPct > 0) host.applyBuff('regen', host.playerMaxHp * regenPct, dur);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_magnificat', 1500);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus'));
      return true;
    },
  },

  fury: {
    cast: ({ host, ie, durMs }) => {
      if (!host.findNearestEnemy(450)) return false;
      const dur = durMs(12);
      host.applyBuff('crit', 0.2 + ie('furyCrit'), dur);
      host.applyBuff('damage', 0.15, dur);
      const fHaste = ie('furyHaste');
      if (fHaste > 0) host.applyBuff('haste', fHaste * 100, dur);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_fury', 600);
      host.emitSfx('ef_rageburst', skillCastVolume('ef_rageburst'));
      return true;
    },
  },

  signum_crucis: {
    cast: ({ spec, eff, rawDamage, hitFlags, host, ie, durMs, groundDurFactor, deityRank, areaX, areaY }) => {
      const radius = scaledSkillArea(spec.radius ?? 140, host, eff.areaFactor);
      const dur = Math.round(durMs(spec.duration ?? 6) * groundDurFactor);
      const fervorCharges = ie('fervorCharges');
      if (fervorCharges > 0) host.applyBuff('fervor', 1, 10000, Math.round(fervorCharges));
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: areaX,
        y: areaY,
        radius,
        ttlMs: dur,
        tickMs: 1000,
        rawDamagePerTick: rawDamage,
        element: 'holy',
        fx: 'fx_signum_crucis',
        hitFlags: deityRank > 0 ? {
          ...hitFlags,
          oratioMark: getEffectVal(spec, 'holy', eff.effectRank, 0.2) + 0.1,
          oratioBurst: 1.5 + 0.15 * (deityRank - 1),
        } : hitFlags,
      });
      if (deityRank === 0 && host.applySignum) {
        for (const e of host.findEnemiesInRadius(areaX, areaY, radius)) {
          host.applySignum(e.id, 0.25, dur / 1000, rawDamage * 1.5);
        }
      }
      host.emitSfx('ef_signum', skillCastVolume('ef_signum'));
      return true;
    },
  },

  aqua_benedicta: {
    cast: ({ spec, eff, rawDamage, hitFlags, host, groundCast, ie, durMs, groundDurFactor, deityRank }) => {
      const target = groundCast?.area ?? host.findNearestEnemy(360);
      if (!target) return false;
      const radius = scaledSkillArea(spec.radius ?? 110, host, eff.areaFactor);
      const dur = Math.round(durMs(spec.duration ?? 6) * groundDurFactor);
      const aquaHeal = Math.max(4, Math.round(host.playerMaxHp * 0.02 * (1 + ie('aquaHeal'))));
      const judgeMult = ie('divineJudgement') > 0 ? 1.5 : 1;
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: target.x,
        y: target.y,
        radius,
        ttlMs: dur,
        tickMs: 1000,
        rawDamagePerTick: rawDamage * judgeMult,
        healPerTick: aquaHeal,
        element: 'holy',
        fx: 'fx_aqua_benedicta',
        hitFlags,
      });
      if (deityRank > 0) {
        const treeHeal = getEffectVal(spec, 'heal', eff.effectRank, 6) * 0.5 * (1 + host.stats.matk / 150);
        scheduleEpiclesis(host, {
          x: target.x, y: target.y, radius, rawDamage: rawDamage * judgeMult,
          skillId: spec.id, element: 'holy', hitFlags,
        }, dur, eff.durationFactor, treeHeal, 3 + Math.max(0, eff.targetsBonus), deityRank);
      }
      host.emitSfx('water_spray', skillCastVolume('water_spray', 0.45));
      return true;
    },
  },
} satisfies Record<string, CastHandler>;
