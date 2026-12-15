import { sourcedBuffId } from '../../../runtime/buff-sources';
import { skillCastVolume } from '../../battle-skill-audio';
import { applyDeityStatusInRadius } from '../../skill-deity-effects';
import { getEffectVal, mergeSkillHitFlags } from '../../skill-modifiers';
import type { CastHandler } from '../shared/handler';

/** 盜賊系譜（盜賊、刺客、流氓）共用的施放表。處理器沿用 Host 介面，呼叫端已完成施放條件檢查。 */
export const thiefCastHandlers = {
  hiding: {
    cast: ({ spec, eff, host, durMs, deityRank }) => {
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
  },

  shadowstep: {
    cast: ({ spec, eff, rawDamage, hitFlags, host, ie, durMs, deityRank }) => {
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
  },

  cloaking: {
    cast: ({ host, ie, durMs }) => {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 200).length === 0) return false;
      const dur = durMs(6);
      host.applyBuff(sourcedBuffId('speed', 'cloaking'), 0.2, dur);
      host.applyBuff(sourcedBuffId('damage', 'cloaking'), 0.2 + ie('cloakDmg'), dur);
      host.applyBuff('flee', 0.3, dur);
      const cloakCrit = ie('cloakCrit');
      if (cloakCrit > 0) {
        host.scheduleAction(dur, () => host.applyBuff(sourcedBuffId('crit', 'cloaking'), cloakCrit, 2000));
      }
      host.emitFx(host.playerX, host.playerY, 64, 'fx_cloaking', dur);
      host.emitSfx('cloaking', skillCastVolume('cloaking'));
      return true;
    },
  },

  back_stab: {
    cast: ({ spec, eff, rawDamage, hitFlags, host }) => {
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
  },

  divest_weapon: {
    cast: ({ spec, eff, rawDamage, hitFlags, host, ie }) => {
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
  },

  venom_dust: {
    cast: ({ spec, eff, hitFlags, host, durMs }) => {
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
  },

  enchant_poison: {
    cast: ({ host, durMs }) => {
      if (!host.findNearestEnemy(400)) return false;
      host.applyBuff('enchant_poison', 1, durMs(12));
      host.emitFx(host.playerX, host.playerY, 64, 'fx_enchant_poison', 800);
      host.emitSfx('ef_poisonattack', skillCastVolume('ef_poisonattack'));
      return true;
    },
  },

  steal_coin: {
    cast: ({ spec, eff, rawDamage, hitFlags, host, ie }) => {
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
  },

  graffiti: {
    cast: ({ spec, eff, hitFlags, host, durMs }) => {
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
  },
} satisfies Record<string, CastHandler>;
