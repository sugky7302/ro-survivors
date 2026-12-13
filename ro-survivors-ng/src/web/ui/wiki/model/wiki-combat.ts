import catalog from '../data/wiki-combat.data.json';
import type { WikiCombatData } from '../wiki-combat.schema';

/** 依原作順序提供素質卡、傷害鏈、傷害來源與生存狀態。 */
export const { statCards, damageChain, damageSources, survivalStates } = catalog as WikiCombatData;
