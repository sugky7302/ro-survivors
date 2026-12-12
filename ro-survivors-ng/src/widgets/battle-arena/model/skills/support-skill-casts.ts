import { skillCastVolume } from '../battle-skill-audio';
import { getEffectVal, mergeSkillHitFlags } from './skill-modifiers';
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

  auto_guard: ({ spec, eff, host, ie, durMs }) => {
    if (host.findEnemiesInRadius(host.playerX, host.playerY, 260).length === 0) return false;
    const block = getEffectVal(spec, 'block', eff.effectRank, 0.25) + ie('guardCap');
    host.applyBuff('autoguard', Math.min(0.85, block), durMs(12));
    host.emitFx(host.playerX, host.playerY, 64, 'fx_auto_guard', 900);
    host.emitSfx('ef_endure', skillCastVolume('ef_endure'));
    return true;
  },
} satisfies Readonly<Record<string, DedicatedSkillCast>>;
