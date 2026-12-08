import activeSkillData from '../data/tower-active-skills.data.json';

const TOWER_ACTIVE_SKILL_IDS: ReadonlySet<string> = new Set(activeSkillData.skillIds);

/** 原作 we 的需求檢查。武器值是戰鬥使用的類型 ID。 */
const SHIELD_SKILLS: ReadonlySet<string> = new Set(['shield_bash', 'shield_charge', 'shield_boomerang', 'auto_guard']);
const HOLY_SMITE_WEAPONS: ReadonlySet<string> = new Set(['클럽', '너클', '책']);

export function isTowerActiveSkill(id: string): boolean {
  return TOWER_ACTIVE_SKILL_IDS.has(id);
}

export function canPreselectTowerSkill(id: string, weaponType: string | undefined, hasShield: boolean): boolean {
  return isTowerActiveSkill(id) &&
    (hasShield || !SHIELD_SKILLS.has(id)) &&
    (id !== 'holy_smite' || HOLY_SMITE_WEAPONS.has(weaponType ?? ''));
}
