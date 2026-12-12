import type { SkillStandardCastRules } from '../../skill-execution-host';

/** 重擊用出手特效及在震波啟用時顯示的命中特效。 */
export const bashRules = {
  single: {
    slamFx: { key: 'fx_bash_slam', durationMs: 280 },
  },
} satisfies SkillStandardCastRules;

/** 怒爆在排定首次命中前顯示出手效果，神祇同時附加武器點燃。 */
export const magnumRules = {
  area: {
    emitStart: (host, { x, y, radius }, _lastWaveMs, deityRank) => {
      host.emitFx(x, y, radius, 'fx_magnum_cast', 750, { x: x + host.facingX, y: y + host.facingY });
      if (deityRank > 0) {
        host.applyBuff('igniteWeapon', 1, 5000);
        host.emitFx(x, y, radius * 1.15, 'fx_ignite_weapon', 520);
      }
    },
  },
} satisfies SkillStandardCastRules;

/** 劍舞共用一個連續特效，並在最後一波開始時登記神祇充能。 */
export const swordDanceRules = {
  area: {
    baseRadius: (host, radius) => (host.derived.ext['danceReach'] ?? 0) > 0
      ? Math.max(radius, 145 * host.stats.reachMult) : radius,
    emitStart: (host, { x, y, radius }, lastWaveMs, deityRank) => {
      host.emitFx(x, y, radius, 'fx_sword_dance_cast', lastWaveMs + 700);
      if (deityRank > 0) {
        host.scheduleAction(lastWaveMs, () => host.applyBuff('swordDanceCharge', deityRank, 5000));
      }
    },
    hideWaveFx: true,
  },
} satisfies SkillStandardCastRules;

/** 盾牌先在角色周圍成形。神祇啟用時改為可向四周發射的環形。 */
export const shieldBashRules = {
  projectileFormation: {
    windupMs: 500,
    fx: 'fx_shield_bash_form',
    previewOffset: 60,
    launchOffset: 48,
    soundRelativeVolume: 0.35,
    soundLimit: 3,
    ringWithDeity: true,
  },
} satisfies SkillStandardCastRules;

/** 挑釁在逐擊套用標記後，才依神祇規則拉近敵人。 */
export const provokeRules = {
  control: {
    hitFlags: (effectValue) => ({
      mark: effectValue('mark', 0.2),
      markTime: effectValue('markTime', 5),
    }),
    emitHit: (host, target) => host.emitFx(target.x, target.y, 40, 'fx_provoke_hit', 480),
    finish: (host, radius, _targetCount, deityRank, effectValue) => {
      if (deityRank > 0) host.chainProvoked?.(radius, effectValue('markTime', 5) * 1000);
    },
  },
} satisfies SkillStandardCastRules;

/** 神祇降低敵人攻擊後，依命中數延遲套用士氣。 */
export const demoralizingShoutRules = {
  control: {
    finish: (host, _radius, targetCount, deityRank) => {
      if (deityRank > 0) {
        const morale = Math.min(0.2 + 0.02 * (deityRank - 1), 0.02 * targetCount);
        host.scheduleAction(380, () => host.applyBuff('morale', morale, 6000));
      }
    },
  },
} satisfies SkillStandardCastRules;
