import { describe, expect, it } from 'vitest';

import { resolveBasicSkillId } from '../combat/battle-constants';
import { WeaponType } from '../items/item-identifiers';
import { PIERCE_ELIGIBLE_WEAPON_TYPES, TWO_HANDED_WEAPON_TYPES } from '../items/rarity.catalog';
import { canPreselectTowerSkill } from '../modes/endless-tower/tower-skill.rules';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { TALENT_EFFECT_DETAILS } from '../talents/talent-effects.catalog';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import { EQUIPMENT_CATALOG } from './equipment.catalog';
import { getEquipmentById, isPierceEligibleWeapon, isTwoHandedWeapon } from './equipment.rules';
import { MAGIC_WEAPON_TYPES, WEAPON_TYPE_POWER_WEIGHTS } from './refine.catalog';

// 以物品 ID 固定遷移前的分類與普攻。雙手杖只有體型紀錄，裝備表尚無對應物品。
const cases = [
  [1104, WeaponType.Sword, 'atk_sword'],
  [1117, WeaponType.TwoHandSword, 'atk_twohand'],
  [1202, WeaponType.Dagger, 'atk_dagger'],
  [1252, WeaponType.Katar, 'atk_katar'],
  [1302, WeaponType.Axe, 'atk_axe'],
  [1351, WeaponType.TwoHandAxe, 'atk_axe2'],
  [1402, WeaponType.Spear, 'atk_spear'],
  [1452, WeaponType.TwoHandSpear, 'atk_lance'],
  [1502, WeaponType.Mace, 'atk_blunt'],
  [1550, WeaponType.Book, 'atk_book'],
  [1602, WeaponType.Staff, 'atk_rod'],
  [1702, WeaponType.Bow, 'atk_bow'],
  [1803, WeaponType.Knuckle, 'atk_knuckle'],
  [1901, WeaponType.Instrument, 'atk_instrument'],
  [1950, WeaponType.Whip, 'atk_whip'],
  [13104, WeaponType.Pistol, 'atk_gun'],
  [13150, WeaponType.Rifle, 'atk_gun'],
  [13156, WeaponType.Shotgun, 'atk_gun'],
  [13301, WeaponType.Shuriken, 'atk_shuriken'],
] as const;

describe('裝備與戰鬥共用的武器類型', () => {
  it('正式裝備與精煉權重涵蓋相同的 19 種武器，另保留雙手杖回退', () => {
    const types = cases.map(([, type]) => type);
    expect(new Set(types).size).toBe(19);
    expect(Object.values(WeaponType).sort()).toEqual([...types, WeaponType.TwoHandStaff].sort());
    const catalog = Object.values(EQUIPMENT_CATALOG).flatMap((item) => item.wtype ? [item.wtype] : []);
    expect(new Set(catalog)).toEqual(new Set(types));
    expect(Object.keys(WEAPON_TYPE_POWER_WEIGHTS).sort()).toEqual(types.sort());
    expect(resolveBasicSkillId(WeaponType.TwoHandStaff)).toBe('atk_fist');
    for (const itemId of [1801, 1806]) {
      const item = getEquipmentById(itemId)!;
      expect(item.wtype).toBe(WeaponType.Knuckle);
      expect(isTwoHandedWeapon(item)).toBe(false);
      expect(isPierceEligibleWeapon(item)).toBe(false);
      expect(resolveBasicSkillId(item.wtype)).toBe('atk_knuckle');
    }
  });

  it.each(cases)('物品 %i 使用 %s 與 %s', (id, type, basic) => {
    const item = getEquipmentById(id)!;
    expect(item.wtype).toBe(type);
    expect(resolveBasicSkillId(item.wtype)).toBe(basic);
    expect(isTwoHandedWeapon(item)).toBe(TWO_HANDED_WEAPON_TYPES.has(type));
    expect(isPierceEligibleWeapon(item)).toBe(PIERCE_ELIGIBLE_WEAPON_TYPES.has(type));
  });

  it('雙手、穿透與魔法精煉各自保留原本的適用集合', () => {
    expect(TWO_HANDED_WEAPON_TYPES).toEqual(new Set([
      WeaponType.TwoHandSword, WeaponType.TwoHandSpear, WeaponType.TwoHandAxe, WeaponType.Bow,
      WeaponType.Pistol, WeaponType.Rifle, WeaponType.Shotgun, WeaponType.Shuriken, WeaponType.Katar,
    ]));
    expect(PIERCE_ELIGIBLE_WEAPON_TYPES).toEqual(new Set([
      WeaponType.Bow, WeaponType.Pistol, WeaponType.Rifle, WeaponType.Shotgun, WeaponType.Shuriken,
      WeaponType.Staff, WeaponType.Instrument,
    ]));
    expect(MAGIC_WEAPON_TYPES).toEqual(new Set([WeaponType.Book, WeaponType.Staff]));
  });

  it('塔樓與一般技能使用相同武器限制，天賦與進階效果保留各自的裝備條件', () => {
    const weapons = ACTIVE_SKILL_SPECS['holy_smite']!.weapons!;
    expect(weapons).toEqual([WeaponType.Mace, WeaponType.Knuckle, WeaponType.Book]);
    for (const type of Object.values(WeaponType)) {
      expect(canPreselectTowerSkill('holy_smite', type, false)).toBe(weapons.includes(type));
    }
    expect(canPreselectTowerSkill('holy_smite', undefined, false)).toBe(false);
    expect(TALENT_CATALOG['swordsman.0.sword_mastery']!.weapons).toEqual([WeaponType.Sword]);
    for (const [id, detail] of Object.entries(TALENT_EFFECT_DETAILS)) {
      if (detail.gearStat) expect(detail.gearStat.weapons).toEqual(TALENT_CATALOG[id]!.gearStatWeapons);
    }
  });
});
