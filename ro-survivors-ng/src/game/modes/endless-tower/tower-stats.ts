import type { BattlePlayerStats } from '../../characters/stats/stats.types';
import { MAX_DAMAGE_REDUCTION, MAX_FLEE_CHANCE } from '../../combat/formulas';
import { finalMaxHp } from '../../characters/stats/primary-stats';
import { TOWER_UPGRADES } from './tower.catalog';

/** 將無盡之塔 20 項永久強化套用至角色戰鬥屬性（對齊 bundle `Wz(t, this.endlessUps)`）。 */
export function applyTowerUpgradesToStats(
  stats: BattlePlayerStats,
  ups: Readonly<Record<string, number>>,
): BattlePlayerStats {
  const entries = Object.entries(ups).filter(([, rank]) => rank > 0);
  if (entries.length === 0) return stats;
  const next = { ...stats };
  for (const [id, rawRank] of entries) {
    const def = TOWER_UPGRADES.find((u) => u.id === id);
    if (!def) continue;
    const rank = Math.min(def.maximum, Math.max(0, Math.trunc(rawRank)));
    if (rank <= 0) continue;
    const delta = def.effect.perRank * rank;
    switch (def.effect.field) {
      case 'damageMult':
        next.damageMult *= 1 + delta;
        break;
      case 'critChance':
        next.critChance += delta;
        break;
      case 'critMult':
        next.critMult += delta;
        break;
      case 'bossEliteMult':
        next.bossEliteMult += delta;
        break;
      case 'dotDmg':
        next.dotDmg += delta;
        break;
      case 'haste':
        next.haste += delta;
        break;
      case 'castHaste':
        next.castHaste += delta;
        break;
      case 'doubleChance':
        next.doubleChance += delta;
        break;
      case 'areaMult':
        next.areaMult *= 1 + delta;
        break;
      case 'reachMult':
        next.reachMult += delta;
        break;
      case 'towerProj':
        next.extraProjectiles += Math.trunc(delta);
        break;
      case 'towerPierce':
        next.pierceChance += delta;
        break;
      case 'maxHp':
        next.maxHp = finalMaxHp(next.maxHp * (1 + delta));
        break;
      case 'damageReduction':
        next.damageReduction = Math.min(MAX_DAMAGE_REDUCTION, next.damageReduction + delta);
        break;
      case 'flee':
        next.flee = Math.min(MAX_FLEE_CHANCE, next.flee + delta);
        break;
      case 'regen':
        next.regen += delta;
        break;
      case 'lifesteal':
        next.lifesteal += delta;
        break;
      case 'speedMult':
        next.speedMult *= 1 + delta;
        break;
      default:
        break;
    }
  }
  return next;
}
