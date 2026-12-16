import type { SkillStandardCastRules } from '../../skill-execution-host';

/** 重擊用出手特效及在震波啟用時顯示的命中特效。 */
export const bashRules = {
  single: {
    slamFx: { key: 'fx_bash_slam', durationMs: 280 },
  },
} satisfies SkillStandardCastRules;

/** 怒爆在排定首次命中前顯示出手效果。 */
export const magnumRules = {
  area: {
    emitStart: (host, { x, y, radius }) => {
      host.emitFx(x, y, radius, 'fx_magnum_cast', 750, { x: x + host.facingX, y: y + host.facingY });
    },
  },
} satisfies SkillStandardCastRules;

/** 劍舞共用一個連續特效。 */
export const swordDanceRules = {
  area: {
    baseRadius: (host, radius) => (host.derived.ext['danceReach'] ?? 0) > 0
      ? Math.max(radius, 145 * host.stats.reachMult) : radius,
    emitStart: (host, { x, y, radius }, lastWaveMs) => {
      host.emitFx(x, y, radius, 'fx_sword_dance_cast', lastWaveMs + 700);
    },
    hideWaveFx: true,
  },
} satisfies SkillStandardCastRules;

/** 盾牌先在角色周圍成形。 */
export const shieldBashRules = {
  projectileFormation: {
    windupMs: 500,
    fx: 'fx_shield_bash_form',
    previewOffset: 60,
    launchOffset: 48,
    soundRelativeVolume: 0.35,
    soundLimit: 3,
  },
} satisfies SkillStandardCastRules;

/** 挑釁在逐擊套用標記並顯示命中特效。 */
export const provokeRules = {
  control: {
    hitFlags: (effectValue) => ({
      mark: effectValue('mark', 0.2),
      markTime: effectValue('markTime', 5),
    }),
    emitHit: (host, target) => host.emitFx(target.x, target.y, 40, 'fx_provoke_hit', 480),
  },
} satisfies SkillStandardCastRules;
