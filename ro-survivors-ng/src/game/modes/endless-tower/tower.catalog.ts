import towerCatalog from './data/tower-catalog.data.json';
import towerUpgrades from './data/tower-upgrades.data.json';
import activeSkillData from './data/tower-active-skills.data.json';
import type { TowerBlock } from './tower-catalog.schema';
import type { TowerUpgrade } from './tower-upgrades.schema';

export const TOWER_BLOCKS: readonly TowerBlock[] = towerCatalog.catalog.blocks;
export const TOWER_MONSTERS = towerCatalog.catalog.monsters;
export const TOWER_ACTIVE_SKILL_IDS: ReadonlySet<string> = new Set(activeSkillData.skillIds);

/** 塔內強化與價格依管理畫面的顯示順序排列。 */
export const TOWER_UPGRADES = towerUpgrades.upgrades as readonly TowerUpgrade[];
