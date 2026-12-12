import { skillCastVolume } from '../battle-skill-audio';
import { scheduleEpiclesis } from './skill-deity-effects';
import { createDamageNumberSeries } from './skill-execution-host';
import { getEffectVal, mergeSkillHitFlags } from './skill-modifiers';
import { scaledSkillArea } from './skill-area-plans';
import type { DedicatedSkillCast } from './dedicated-skill-cast';

/** 依技能識別碼執行專用施放。呼叫端已完成施放條件檢查。 */
export const groundSkillCasts = {
  bowling_bash: ({ spec, eff, rawDamage, hitFlags, host }) => {
    const reach = 140 * host.stats.reachMult * eff.reachFactor;
    const target = host.findNearestEnemy(reach);
    if (!target) return false;
    const dmg = 28 * eff.dmgFactor;
    const splashR = 110 * host.stats.areaMult * eff.areaFactor;
    const numberSeries = createDamageNumberSeries(host, 100);
    /** 只在主目標仍可命中時播放揮擊和命中聲。 */
    const strike = (): void => {
      const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
      if (!current || current.dead) return;
      host.emitSfx('ef_bash', skillCastVolume('ef_bash'));
      host.dealDirectDamage({
        targetId: target.id,
        rawDamage: dmg,
        numberSeries,
        skillId: spec.id,
        isBasic: false,
        element: 'neutral',
        hitFlags: mergeSkillHitFlags(hitFlags, { knock: 200, sound: 'ef_hit2' }),
        fromX: host.playerX,
        fromY: host.playerY,
      });
      for (const other of host.findEnemiesInRadius(target.x, target.y, splashR)) {
        if (other.id === target.id) continue;
        host.dealDirectDamage({
          targetId: other.id,
          rawDamage: dmg * 0.65,
          numberSeries,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { knock: 200 }),
          fromX: target.x,
          fromY: target.y,
        });
      }
    };
    host.scheduleAction(0, strike);
    host.scheduleAction(100, strike);
    host.emitFx(target.x, target.y, splashR, 'fx_bowling_bash', 400);
    return true;
  },

  spear_quicken: ({ spec, eff, host, ie, durMs }) => {
    if (!host.findNearestEnemy(450)) return false;
    const dur = durMs(10);
    const haste = getEffectVal(spec, 'haste', eff.effectRank, 25);
    host.applyBuff('haste', haste, dur);
    host.applyBuff('crit', 0.04 + ie('quickenCrit'), dur);
    host.applyBuff('quicken', 1, dur);
    host.emitFx(host.playerX, host.playerY, 64, 'fx_spear_quicken', 600);
    host.emitSfx('ac_concentration', skillCastVolume('ac_concentration'));
    return true;
  },

  grand_cross: ({ spec, eff, rawDamage, hitFlags, host, ie, areaX, areaY }) => {
    const radius = scaledSkillArea(spec.radius ?? 160, host, eff.areaFactor);
    const enemies = host.findEnemiesInRadius(areaX, areaY, radius);
    if (enemies.length === 0) return false;
    const hpCostPct = Math.max(0, 0.15 - ie('gcCost'));
    if (hpCostPct > 0 && host.consumeSelfHp) {
      host.consumeSelfHp(Math.round(host.playerHp * hpCostPct));
    }
    const gcHeal = ie('gcHeal');
    if (gcHeal > 0) host.healPlayer(host.playerMaxHp * gcHeal);
    for (const e of enemies) {
      host.dealDirectDamage({
        targetId: e.id,
        rawDamage,
        skillId: spec.id,
        isBasic: false,
        element: 'holy',
        hitFlags: mergeSkillHitFlags(hitFlags, { knock: 90 }),
        fromX: areaX,
        fromY: areaY,
      });
    }
    host.emitFx(areaX, areaY, radius, 'str_cross', 500);
    host.emitSfx('ef_signum', skillCastVolume('ef_signum'));
    return true;
  },

  enchant_poison: ({ host, durMs }) => {
    if (!host.findNearestEnemy(400)) return false;
    host.applyBuff('enchant_poison', 1, durMs(12));
    host.emitFx(host.playerX, host.playerY, 64, 'fx_enchant_poison', 800);
    host.emitSfx('ef_poisonattack', skillCastVolume('ef_poisonattack'));
    return true;
  },

  venom_dust: ({ spec, eff, hitFlags, host, durMs }) => {
    const target = host.findNearestEnemy(340);
    if (!target) return false;
    const radius = 100 * host.stats.areaMult * eff.areaFactor;
    host.spawnZone({
      skillId: spec.id,
      kind: 'ground',
      x: target.x,
      y: target.y,
      radius,
      ttlMs: durMs(6),
      tickMs: 500,
      rawDamagePerTick: 7.7 * eff.dmgFactor,
      element: 'poison',
      fx: 'fx_venom_dust',
      hitFlags: mergeSkillHitFlags(hitFlags, { poison: 0.35 }),
    });
    host.emitSfx('ef_venomsplasher', skillCastVolume('ef_venomsplasher'));
    return true;
  },

  signum_crucis: ({ spec, eff, rawDamage, hitFlags, host, ie, durMs, groundDurFactor, deityRank, areaX, areaY }) => {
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

  aqua_benedicta: ({ spec, eff, rawDamage, hitFlags, host, groundCast, ie, durMs, groundDurFactor, deityRank }) => {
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
} satisfies Readonly<Record<string, DedicatedSkillCast>>;
