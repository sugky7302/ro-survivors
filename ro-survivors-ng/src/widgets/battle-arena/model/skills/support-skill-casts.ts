import { skillCastVolume } from '../battle-skill-audio';
import { scheduleColuceo } from './skill-deity-effects';
import { getEffectVal, mergeSkillHitFlags } from './skill-modifiers';
import { scaledSkillArea } from './skill-area-plans';
import type { DedicatedSkillCast } from './dedicated-skill-cast';

/** 依技能識別碼執行專用施放。呼叫端已完成施放條件檢查。 */
export const supportSkillCasts = {
  endure: ({ spec, eff, host, ie, durMs, deityRank }) => {
    if (host.findEnemiesInRadius(host.playerX, host.playerY, 240).length === 0) return false;
    const val = Math.min(0.5, getEffectVal(spec, 'reduction', eff.effectRank, 0.24));
    const secs = 8 + ie('endureSecs');
    host.applyBuff('reduction', val, durMs(secs));
    if (deityRank > 0) {
      // @2972995：Bastion 容量取最大生命的 20%，每階追加 5 個百分點。
      host.raiseBastion?.(host.playerMaxHp * (0.2 + 0.05 * (deityRank - 1)), durMs(secs));
    }
    const healPct = ie('endureHeal');
    if (healPct > 0) host.healPlayer(host.playerMaxHp * healPct);
    host.emitFx(host.playerX, host.playerY, 70, 'fx_endure', 600);
    host.emitSfx('ef_endure', skillCastVolume('ef_endure'));
    return true;
  },

  hp_recovery: ({ spec, eff, host, durMs, deityRank }) => {
    if (host.playerHp >= host.playerMaxHp * (deityRank > 0 ? 0.8 : 0.85)) return false;
    const pctPerSec = getEffectVal(spec, 'heal', eff.effectRank, 0.01);
    const duration = durMs(deityRank > 0 ? 10 : 8);
    host.applyBuff('regen', host.playerMaxHp * pctPerSec, duration);
    if (deityRank > 0) host.plantYggdrasil?.(duration);
    host.emitFx(host.playerX, host.playerY, 60, 'fx_heal', 700);
    host.emitSfx('heal', skillCastVolume('heal', 0.4));
    return true;
  },

  heal: ({ spec, eff, rawDamage, hitFlags, host, ie, groundDurFactor, deityRank }) => {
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

  blessing: ({ spec, eff, host, rank, ie, durMs, deityRank }) => {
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

  concentration: ({ spec, eff, host, durMs, deityRank }) => {
    if (!host.findNearestEnemy(500)) return false;
    const val = getEffectVal(spec, 'agiDex', eff.effectRank, 0.12);
    const duration = durMs(10);
    host.applyBuff('agiDex', val, duration);
    if (deityRank > 0) {
      host.applyBuff('trueSight', 0.5 + 0.05 * (deityRank - 1), duration);
      host.applyBuff('trueSightPierce', 0.1, duration);
      host.applyBuff('crit', 0.05, duration);
    }
    host.emitFx(host.playerX, host.playerY, 70, 'str_concentration', 600);
    host.emitSfx('ac_concentration', skillCastVolume('ac_concentration'));
    return true;
  },

  auto_guard: ({ spec, eff, host, ie, durMs }) => {
    if (host.findEnemiesInRadius(host.playerX, host.playerY, 260).length === 0) return false;
    const block = getEffectVal(spec, 'block', eff.effectRank, 0.25) + ie('guardCap');
    host.applyBuff('autoguard', Math.min(0.85, block), durMs(12));
    host.emitFx(host.playerX, host.playerY, 64, 'fx_auto_guard', 900);
    host.emitSfx('ef_endure', skillCastVolume('ef_endure'));
    return true;
  },

  hindsight: ({ spec, eff, host, durMs }) => {
    if (!host.findNearestEnemy(400)) return false;
    const secs = getEffectVal(spec, 'time', eff.effectRank, 10);
    host.applyBuff('hindsight', 1, durMs(secs));
    host.emitFx(host.playerX, host.playerY, 64, 'fx_hindsight', 600);
    host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell'));
    return true;
  },

  sanctuary: ({ spec, eff, hitFlags, host, ie, durMs, groundDurFactor }) => {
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

  safety_wall: ({ eff, host, ie, durMs }) => {
    const charges = 3 + Math.round(ie('wallHits'));
    host.applyBuff('safetywall', 1, durMs(15), charges);
    host.grantShield(Math.max(20, Math.round(host.playerMaxHp * 0.2 * eff.durationFactor)));
    host.emitFx(host.playerX, host.playerY, 75, 'fx_safety_wall', 700);
    host.emitSfx('ef_angelus', skillCastVolume('ef_angelus'));
    return true;
  },

  impositio: ({ host, ie, durMs }) => {
    if (!host.findNearestEnemy(450)) return false;
    const dur = durMs(14);
    host.applyBuff('damage', 0.16 + ie('impoPower'), dur);
    host.applyBuff('impositio', 1, dur);
    host.emitFx(host.playerX, host.playerY, 70, 'fx_impositio', 500);
    host.emitSfx('ef_blessing', skillCastVolume('ef_blessing'));
    return true;
  },

  magnificat: ({ spec, eff, host, ie, durMs }) => {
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

  fury: ({ host, ie, durMs }) => {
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

  chemical_protection: ({ host, ie, durMs }) => {
    if (host.findEnemiesInRadius(host.playerX, host.playerY, 300).length === 0) return false;
    const dur = durMs(15);
    host.applyBuff('reduction', 0.12 + ie('cpPower'), dur);
    host.applyBuff('armor', 1, dur);
    host.applyBuff('cp', 1, dur);
    host.emitFx(host.playerX, host.playerY, 64, 'fx_chemical_protection', 600);
    host.emitSfx('ef_angelus', skillCastVolume('ef_angelus', 0.4));
    return true;
  },

  kaizel: ({ host, durMs }) => {
    if (!host.findNearestEnemy(400)) return false;
    host.applyBuff('kaizel', 1, durMs(30));
    host.emitFx(host.playerX, host.playerY, 64, 'fx_kaizel', 700);
    host.emitSfx('ef_angelus', skillCastVolume('ef_angelus', 0.4));
    return true;
  },

  kaahi: ({ host, durMs }) => {
    if (host.findEnemiesInRadius(host.playerX, host.playerY, 300).length === 0) return false;
    host.applyBuff('kaahi', 1, durMs(15));
    host.emitFx(host.playerX, host.playerY, 64, 'fx_kaahi', 600);
    host.emitSfx('heal', skillCastVolume('heal', 0.4));
    return true;
  },

  kaupe: ({ host, ie, durMs }) => {
    if (host.findEnemiesInRadius(host.playerX, host.playerY, 220).length === 0) return false;
    const charges = 3 + Math.round(ie('kaupeCharges'));
    host.applyBuff('kaupe', 1, durMs(20), charges);
    host.emitFx(host.playerX, host.playerY, 64, 'fx_kaupe', 700);
    host.emitSfx('ef_hiding', skillCastVolume('ef_hiding', 0.4));
    return true;
  },
} satisfies Readonly<Record<string, DedicatedSkillCast>>;
