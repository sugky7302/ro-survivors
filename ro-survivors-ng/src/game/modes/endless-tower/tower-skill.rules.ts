import { WeaponType } from '../../items/item-identifiers';
import { TOWER_ACTIVE_SKILL_IDS } from './tower.catalog';

/** 原作 we 的需求檢查。武器值是戰鬥使用的類型 ID。 */
const SHIELD_SKILLS: ReadonlySet<string> = new Set(['shield_bash', 'shield_charge', 'shield_boomerang', 'auto_guard']);
const HOLY_SMITE_WEAPONS: ReadonlySet<WeaponType> = new Set([
  WeaponType.Mace, WeaponType.Knuckle, WeaponType.Book,
]);

/** 判斷技能是否列於塔內主動技能清單。 */
export function isTowerActiveSkill(id: string): boolean {
  return TOWER_ACTIVE_SKILL_IDS.has(id);
}

/** 依塔內技能清單、武器類型與盾牌限制判斷能否預選。 */
export function canPreselectTowerSkill(id: string, weaponType: WeaponType | undefined, hasShield: boolean): boolean {
  return isTowerActiveSkill(id) &&
    (hasShield || !SHIELD_SKILLS.has(id)) &&
    (id !== 'holy_smite' || (weaponType !== undefined && HOLY_SMITE_WEAPONS.has(weaponType)));
}
