import {
  castAutoGuard, castBowlingBash, castChargeAttack, castEndure, castGrandCross, castHpRecovery,
  castShieldCharge, castSpearQuicken,
} from './dedicated';
import {
  bashRules, demoralizingShoutRules, magnumRules, provokeRules, shieldBashRules, swordDanceRules,
} from './standard';
import { withLineageCastHelpers } from '../shared/dedicated-adapter';
import { type CastHandler, standardCast } from '../shared/handler';

const standard = { cast: standardCast };

/** 登錄劍士、騎士與十字軍的施放入口。原子程式仍優先於專屬與標準處理器。 */
export const swordsmanCastHandlers: Readonly<Record<string, CastHandler>> = {
  bash: {
    cast: standardCast,
    onLaunch: (host) => host.emitFx(host.playerX, host.playerY, 65, 'fx_bash_cast', 600),
    standardRules: bashRules,
  },
  magnum: { cast: standardCast, standardRules: magnumRules },
  sword_dance: { cast: standardCast, standardRules: swordDanceRules },
  shield_bash: { cast: standardCast, standardRules: shieldBashRules },
  provoke: { cast: standardCast, standardRules: provokeRules },
  demoralizing_shout: { cast: standardCast, standardRules: demoralizingShoutRules },
  endure: { cast: withLineageCastHelpers(castEndure) },
  hp_recovery: { cast: withLineageCastHelpers(castHpRecovery) },
  brandish_spear: standard,
  charge_attack: { cast: withLineageCastHelpers(castChargeAttack) },
  pierce: standard,
  spear_boomerang: standard,
  auto_counter: standard,
  bowling_bash: { cast: withLineageCastHelpers(castBowlingBash) },
  spear_quicken: { cast: withLineageCastHelpers(castSpearQuicken) },
  shield_charge: { cast: withLineageCastHelpers(castShieldCharge) },
  holy_cross: standard,
  grand_cross: { cast: withLineageCastHelpers(castGrandCross), standardRules: { selfCastingRadius: 160 } },
  shield_boomerang: standard,
  auto_guard: { cast: withLineageCastHelpers(castAutoGuard) },
};
