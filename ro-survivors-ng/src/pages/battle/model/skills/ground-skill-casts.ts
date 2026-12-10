import { type SkillHitFlags } from '@entities/skill';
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

  volcano: ({ spec, eff, hitFlags, host, groundCast, ie, durMs, areaX, areaY }) => {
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
  },

  deluge: ({ spec, eff, hitFlags, host, groundCast, ie, durMs, areaX, areaY }) => {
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
  },

  abracadabra: ({ spec, eff, rawDamage, hitFlags, host, ie }) => {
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
  },

  claymore_trap: ({ spec, eff, hitFlags, host, ie, durMs }) => {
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

  sandman: ({ spec, eff, rawDamage, hitFlags, host, ie }) => {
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

  lullaby: ({ spec, eff, rawDamage, hitFlags, host, ie }) => {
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

  lokis_veil: ({ spec, eff, hitFlags, host, ie, durMs }) => {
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

  drum_battlefield: ({ host, ie, durMs }) => {
    if (!host.findNearestEnemy(450)) return false;
    const dur = durMs(12);
    host.applyBuff('damage', 0.15 + ie('drumPower'), dur);
    host.applyBuff('armor', 1 + ie('drumArmor'), dur);
    host.applyBuff('drum', 1, dur);
    host.emitFx(host.playerX, host.playerY, 80, 'fx_drum', 500);
    host.emitSfx('ef_rageburst', skillCastVolume('ef_rageburst', 0.4));
    return true;
  },

  siegfried: ({ host, ie, durMs }) => {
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

  warmth_sun: ({ spec, eff, hitFlags, host, durMs }) => {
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

  union: ({ host, ie, durMs }) => {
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
