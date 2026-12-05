/** 塔內強化與成本、詛咒。資料以目前 build 為準：
 *  build/main-B5fPZH1M.js 的 `Rf`（20 強化）、`$z`（強化基價）、`Mz`（強化上限）、
 *  `Ez=1.08`（成本成長）、`Cz(a,e)=ceil(($z[a]??1)*(e+1)*1.08^e)`。
 *  詛咒來源：`Elige maldiciones` 與詛咒字串。 */
import type { TowerCurse, TowerProgress, TowerUpgrade } from './types';
import { nonNegativeInteger, plainRecord } from './types';

/** 強化基價（缺省 1）。來源：`$z={speed:3,regen:3,lifesteal:3,targets:15,proj:10,repeat:15,pierce:10}`。 */
const COST_BASE: Record<string, number> = {
  speed: 3, regen: 3, lifesteal: 3, targets: 15, proj: 10, repeat: 15, pierce: 10,
};

/** 強化上限（缺省 999）。來源：`Mz={guard:40,flee:50,double:50,speed:12,regen:12,targets:3,proj:5,repeat:3,pierce:5,lifesteal:10}`。 */
const MAX_RANK: Record<string, number> = {
  guard: 40, flee: 50, double: 50, speed: 12, regen: 12, targets: 3, proj: 5, repeat: 3, pierce: 5, lifesteal: 10,
};

function upgrade(id: string, group: string, name: string, effect: TowerUpgrade['effect']): TowerUpgrade {
  return {
    id,
    group,
    nameKey: name,
    detailKey: name,
    icon: `/assets/runitems/${id}.png`,
    maximum: MAX_RANK[id] ?? 999,
    costBase: COST_BASE[id] ?? 1,
    effect,
  };
}

/** 20 種塔內強化（來源：build/main-B5fPZH1M.js 的 `Rf`）。 */
export const TOWER_UPGRADES: readonly TowerUpgrade[] = [
  upgrade('damage', 'dmg', 'Daño', { field: 'damageMult', type: 'multiply', perRank: 0.05 }),
  upgrade('crit', 'dmg', 'Crítico', { field: 'critChance', type: 'add', perRank: 0.01 }),
  upgrade('critDmg', 'dmg', 'Daño crítico', { field: 'critMult', type: 'add', perRank: 0.075 }),
  upgrade('boss', 'dmg', 'Daño a jefes y élites', { field: 'bossEliteMult', type: 'add', perRank: 0.1 }),
  upgrade('dot', 'dmg', 'Daño en el tiempo', { field: 'dotDmg', type: 'add', perRank: 0.3 }),
  upgrade('haste', 'pace', 'Celeridad', { field: 'haste', type: 'add', perRank: 0.02 }),
  upgrade('cast', 'pace', 'Rapidez de casteo', { field: 'castHaste', type: 'add', perRank: 0.02 }),
  upgrade('double', 'pace', 'Doble casteo', { field: 'doubleChance', type: 'add', perRank: 0.02 }),
  upgrade('area', 'reach', 'Área', { field: 'areaMult', type: 'multiply', perRank: 0.15 }),
  upgrade('reach', 'reach', 'Alcance cuerpo a cuerpo', { field: 'reachMult', type: 'add', perRank: 0.1 }),
  upgrade('targets', 'reach', 'Objetivos', { field: 'towerTargets', type: 'add', perRank: 1 }),
  upgrade('proj', 'reach', 'Proyectiles', { field: 'towerProj', type: 'add', perRank: 1 }),
  upgrade('repeat', 'reach', 'Pulsos', { field: 'towerRepeat', type: 'add', perRank: 1 }),
  upgrade('pierce', 'reach', 'Penetración', { field: 'towerPierce', type: 'add', perRank: 0.1 }),
  upgrade('hp', 'survive', 'Vida máxima', { field: 'maxHp', type: 'multiply', perRank: 0.1 }),
  upgrade('guard', 'survive', 'Aguante', { field: 'damageReduction', type: 'add', perRank: 0.015 }),
  upgrade('flee', 'survive', 'Esquiva', { field: 'flee', type: 'add', perRank: 0.01 }),
  upgrade('regen', 'survive', 'Regeneración', { field: 'regen', type: 'add', perRank: 0.5 }),
  upgrade('lifesteal', 'survive', 'Robo de vida', { field: 'lifesteal', type: 'add', perRank: 0.0001 }),
  upgrade('speed', 'survive', 'Velocidad', { field: 'speedMult', type: 'multiply', perRank: 0.04 }),
];

/** 塔內詛咒（負面難度，來源：`Elige maldiciones` 與詛咒字串）。 */
export const TOWER_CURSES: readonly TowerCurse[] = [
  { id: 'vengeance', name: 'Vengeance', description: 'Enemies deal more damage as their HP drops.' },
  { id: 'breathless', name: 'Breathless', description: 'Reduce healing on clearing a wave.' },
  { id: 'fragile_combo', name: 'Fragile combo', description: 'The combo breaks sooner.' },
  { id: 'monster_speed', name: 'Monster speed', description: 'Monsters move faster.' },
  { id: 'boss_enrage', name: 'Furious bosses', description: 'Bosses enrage earlier.' },
  { id: 'boss_hp', name: 'Boss health', description: 'Bosses have more health and damage.' },
];

export function createTowerProgress(): TowerProgress {
  return { reached: 1, best: 0, earned: 0, spent: 0, ups: {}, skills: [] };
}

export function towerAvailablePoints(progress: TowerProgress): number {
  return progress.earned - progress.spent;
}

export function towerUpgradeDefinition(id: string): TowerUpgrade | undefined {
  return TOWER_UPGRADES.find((u) => u.id === id);
}

/** 下一階價格：ceil(基價 × (階級+1) × 1.08^階級)。來源：`Cz`。 */
export function towerUpgradeCost(id: string, rank = 0): number | undefined {
  const u = towerUpgradeDefinition(id);
  return u && nonNegativeInteger(rank) && rank < u.maximum
    ? Math.ceil(u.costBase * (rank + 1) * 1.08 ** rank)
    : undefined;
}

export function readTowerProgress(value: unknown): TowerProgress | null {
  if (value === undefined) return createTowerProgress();
  if (!plainRecord(value)) return null;
  const reached = value['reached'] ?? 1;
  const best = value['best'] ?? 0;
  const earned = value['earned'] ?? 0;
  const spent = value['spent'] ?? 0;
  if (![reached, best, earned, spent].every(nonNegativeInteger)) return null;
  if (Number(reached) < 1 || Number(reached) > Number(best) + 1 || Number(spent) > Number(earned)) return null;
  return { reached: Number(reached), best: Number(best), earned: Number(earned), spent: Number(spent), ups: {}, skills: [] };
}

export function upgradeTower(progress: TowerProgress, id: string): { progress: TowerProgress; errorKey?: string } {
  if (!readTowerProgress(progress)) return { progress, errorKey: 'tower.errors.invalidProgress' };
  const u = towerUpgradeDefinition(id);
  const rank = progress.ups[id] ?? 0;
  if (!u) return { progress, errorKey: 'tower.errors.invalidUpgrade' };
  if (rank >= u.maximum) return { progress, errorKey: 'tower.errors.upgradeMaximum' };
  const cost = towerUpgradeCost(id, rank)!;
  if (cost > towerAvailablePoints(progress)) return { progress, errorKey: 'tower.errors.notEnoughPoints' };
  return { progress: { ...progress, ups: { ...progress.ups, [id]: rank + 1 }, spent: progress.spent + cost } };
}

export function resetTowerUpgrades(
  progress: TowerProgress,
  kafra: number,
): { progress: TowerProgress; kafra: number; errorKey?: string } {
  if (!readTowerProgress(progress) || !nonNegativeInteger(kafra)) {
    return { progress, kafra, errorKey: 'tower.errors.invalidProgress' };
  }
  if (!progress.spent) return { progress, kafra, errorKey: 'tower.errors.nothingToReset' };
  if (kafra < 500) return { progress, kafra, errorKey: 'tower.errors.notEnoughKafra' };
  return { progress: { ...progress, ups: {}, spent: 0 }, kafra: kafra - 500 };
}
