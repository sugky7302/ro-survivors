/** 塔內強化與成本、詛咒。資料以目前 build 為準：
 *  build/main-B5fPZH1M.js 的 `Rf`（20 強化）、`$z`（強化基價）、`Mz`（強化上限）、
 *  `Ez=1.08`（成本成長）、`Cz(a,e)=ceil(($z[a]??1)*(e+1)*1.08^e)`。
 *  詛咒來源：`Elige maldiciones` 與詛咒字串。 */
import type { StoragePort } from '@shared/lib/storage';
import { TOWER_RULES } from './floors';
import type { TowerProgress, TowerSpeed, TowerUpgrade } from './types';
import { nonNegativeInteger, plainRecord } from './types';

/** 塔內倍速儲存鍵與倍率清單（來源：main-B5fPZH1M.js `Bm=[1,2,4]`、`_3="ro-survivors:tower-speed"`）。 */
export const TOWER_SPEED_STORAGE_KEY = 'ro-survivors:tower-speed';
export const TOWER_SPEEDS: readonly TowerSpeed[] = [1, 2, 4];

/** 讀取塔內倍速偏好（預設 1x）。 */
export function readTowerSpeed(storage: StoragePort): TowerSpeed {
  try {
    const raw = Number(storage.read(TOWER_SPEED_STORAGE_KEY));
    return raw === 2 || raw === 4 ? raw : 1;
  } catch {
    return 1;
  }
}

/** 寫入塔內倍速偏好至 `ro-survivors:tower-speed`。 */
export function writeTowerSpeed(storage: StoragePort, speed: TowerSpeed): void {
  storage.write(TOWER_SPEED_STORAGE_KEY, String(speed));
}

/** 循環切換下一個塔內倍速（1 -> 2 -> 4 -> 1）。 */
export function nextTowerSpeed(current: TowerSpeed): TowerSpeed {
  const index = TOWER_SPEEDS.indexOf(current);
  return TOWER_SPEEDS[(index + 1) % TOWER_SPEEDS.length] ?? 1;
}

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

export function createTowerProgress(): TowerProgress {
  return { reached: 1, best: 0, earned: 0, spent: 0, ups: {}, skills: [] };
}

/** 取得一般角色已通過的最高樓層，供帳號染色解鎖使用。 */
export function bestClearedTowerFloor(
  roster: readonly { readonly id: string; readonly dev?: unknown; readonly endless?: unknown }[],
): number {
  return roster.reduce((best, character) => {
    if (character.id === 'dev' || character.dev) return best;
    const tower = character.endless;
    const floor = plainRecord(tower) ? tower['best'] : undefined;
    return nonNegativeInteger(floor) ? Math.max(best, floor) : best;
  }, 0);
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

  const ups: Record<string, number> = {};
  if (plainRecord(value['ups'])) {
    for (const [key, rawRank] of Object.entries(value['ups'])) {
      const def = towerUpgradeDefinition(key);
      if (def && nonNegativeInteger(rawRank) && rawRank > 0) {
        ups[key] = Math.min(def.maximum, rawRank);
      }
    }
  }

  const skills: string[] = [];
  if (Array.isArray(value['skills'])) {
    for (const entry of value['skills']) {
      if (typeof entry === 'string' && entry.length > 0 && !skills.includes(entry) && skills.length < 5) {
        skills.push(entry);
      }
    }
  }

  return {
    reached: Number(reached),
    best: Number(best),
    earned: Number(earned),
    spent: Number(spent),
    ups,
    skills,
  };
}

/** 結算一局無盡之塔後寫回最佳樓層、已達樓層與累積塔點數（對齊 bundle Xn / qu）。 */
export function recordTowerRunProgress(
  progress: TowerProgress,
  highestClearedFloor: number,
  pointsEarned: number,
): TowerProgress {
  const cleared = nonNegativeInteger(highestClearedFloor) ? highestClearedFloor : 0;
  const gained = nonNegativeInteger(pointsEarned) ? pointsEarned : 0;
  const nextBest = Math.max(progress.best, cleared);
  const nextReached = Math.min(nextBest + 1, Math.max(progress.reached, cleared + 1));
  return {
    ...progress,
    best: nextBest,
    reached: Math.max(1, nextReached),
    earned: progress.earned + gained,
    ups: { ...progress.ups },
    skills: [...progress.skills],
  };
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
  if (kafra < TOWER_RULES.resetKafra) return { progress, kafra, errorKey: 'tower.errors.notEnoughKafra' };
  return { progress: { ...progress, ups: {}, spent: 0 }, kafra: kafra - TOWER_RULES.resetKafra };
}
