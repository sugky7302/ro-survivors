import type { Character } from '../../characters/character.types';
import { computeLoadoutStats, summarizeLoadoutStats } from '../../characters/stats/battle-stat-projection';
import { FIELD_GEAR_DISCOVERY_CAP, fieldDropDiscovery, fieldRewardStats, luckRewards } from '../../characters/stats/expedition-stats';
import { weaponTiming } from '../../combat/attack-speed';
import { activeTiming } from '../../combat/cast-time';
import { CAST_EXAMPLE_SECONDS } from '../../characters/combat-preview';
import type { AccountStash } from '../../inventory/account-stash';
import { secondaryScaling } from '../../skills/expedition-skill';
import { expeditionPool } from './expedition-pool';

/** 沿用角色面板的配裝與開局規則，保留取整前的攻擊和機率，讓單點差異可見。 */
export function previewStatEffects(character: Character, stash: AccountStash) {
  const computed = computeLoadoutStats({ character, stash });
  const { stats, derived, loadout } = computed;
  const { agi, dex, int, castHaste, flatAspd, attackRate } = stats;
  const attack = weaponTiming({ agi, flat: flatAspd, percent: attackRate });
  /** 以面板的最大詠唱範例顯示秒數，保留瞬發下限。 */
  const cast = (mode: 'single' | 'area') => activeTiming({
    castMs: CAST_EXAMPLE_SECONDS[mode] * 1000, actionMs: 300, cooldownMs: 0,
  }, mode, { dex, int, castReduction: castHaste }).castMs / 1000;
  const pool = expeditionPool(character, loadout);
  const { zenyMult } = fieldRewardStats(stats);
  const discovery = fieldDropDiscovery(stats, 1);
  const luck = luckRewards(stats.luk).discoveryBonus;
  return {
    summary: summarizeLoadoutStats(computed),
    discovery: { ...discovery, luk: stats.luk, luck, set: stats.luckDiscoveryBonus - luck, cap: FIELD_GEAR_DISCOVERY_CAP },
    giantWhisper: Boolean(derived.ext['giantWhisper']),
    hpRegen: Boolean(stats.regenPct5),
    skills: new Set(pool.map(skill => skill.id)),
    scaling: new Set(pool.map(skill => secondaryScaling[skill.id])),
    values: {
      counter: (derived.ext['counterStunChance'] ?? 0) * 100,
      meleeAtk: stats.atk, rangedAtk: stats.atkRanged, matk: stats.matk,
      maxHp: stats.maxHp, def: stats.def, mdef: stats.mdef, potion: stats.potionMult * 100,
      regen5: stats.regen5, aspd: attack.aspd, overflow: attack.bonus * 100, flee: stats.flee * 100,
      single: cast('single'), area: cast('area'), crit: stats.critChance * 100,
      perfect: stats.perfectFlee, gold: (zenyMult - 1) * 100, discovery: discovery.total * 100,
    },
  };
}
