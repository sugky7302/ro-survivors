import { WeaponType } from '../items/item-identifiers';
import { describe, expect, it } from 'vitest';
import {
  ELEMENT_LEVELS,
  MONSTER_ELEMENTS,
  MONSTER_SIZES,
  type ElementLevel,
  type MonsterElement,
  type MonsterSize,
} from './monster-attributes';
import {
  ELEMENT_TABLE,
  WEAPON_SIZE_CATEGORIES,
  WEAPON_SIZE_TABLE,
  WEAPON_WTYPE_TO_SIZE_CATEGORY,
  elementMultiplier,
  resolveWeaponSizeCategory,
  sizeMultiplier,
  type WeaponSizeCategory,
} from './combat-tables';

describe('屬性相剋表（10×10×4）與 elementMultiplier', () => {
  it('10 × 10 × 4 全部 400 組組合皆存在且為有限非負倍率', () => {
    let count = 0;
    for (const attack of MONSTER_ELEMENTS) {
      for (const defense of MONSTER_ELEMENTS) {
        const levels = ELEMENT_TABLE[attack][defense];
        expect(levels).toHaveLength(4);
        for (const lv of ELEMENT_LEVELS) {
          const mult = elementMultiplier(attack, defense, lv);
          expect(Number.isFinite(mult)).toBe(true);
          expect(mult).toBeGreaterThanOrEqual(0);
          expect(mult).toBeLessThanOrEqual(2);
          count++;
        }
      }
    }
    expect(count).toBe(400);
  });

  it.each<[MonsterElement, MonsterElement, ElementLevel, number]>([
    // 火攻對水 2（逆剋 80%）
    ['fire', 'water', 2, 0.8],
    // 聖攻對不死 4（剋制 200%）
    ['holy', 'undead', 4, 2.0],
    // 念攻對無屬性 1–4（90% / 70% / 50% / 0%）
    ['ghost', 'neutral', 1, 0.9],
    ['ghost', 'neutral', 2, 0.7],
    ['ghost', 'neutral', 3, 0.5],
    ['ghost', 'neutral', 4, 0],
    // 無攻對念屬性 1–4（對稱 90% / 70% / 50% / 0%）
    ['neutral', 'ghost', 1, 0.9],
    ['neutral', 'ghost', 4, 0],
    // 水攻對火 1 / 2 / 3（150% / 175% / 200%）
    ['water', 'fire', 1, 1.5],
    ['water', 'fire', 2, 1.75],
    ['water', 'fire', 3, 2.0],
    // 火攻對地 3 與不死 3
    ['fire', 'earth', 3, 2.0],
    ['fire', 'undead', 3, 1.75],
    // 風攻對水 2、地攻對風 2
    ['wind', 'water', 2, 1.75],
    ['earth', 'wind', 2, 1.75],
    // 毒攻對地 1（150%）與毒 1（0% 免疫）
    ['poison', 'earth', 1, 1.5],
    ['poison', 'poison', 1, 0],
    // 暗攻對聖 4（200%）與不死 1（0%）
    ['shadow', 'holy', 4, 2.0],
    ['shadow', 'undead', 1, 0],
    // 同屬抗性：水對水 1（25%）、水對水 2（0%）
    ['water', 'water', 1, 0.25],
    ['water', 'water', 2, 0],
    // 新屬性表四大屬性對聖／暗維持 100%
    ['fire', 'holy', 4, 1.0],
    ['water', 'shadow', 4, 1.0],
  ])('elementMultiplier(%s, %s, %i) = %d', (attack, defense, level, expected) => {
    expect(elementMultiplier(attack, defense, level)).toBe(expected);
  });

  it('防禦屬性等級超出 1–4 時自動夾限於邊界', () => {
    expect(elementMultiplier('fire', 'water', 0)).toBe(elementMultiplier('fire', 'water', 1));
    expect(elementMultiplier('fire', 'water', 9)).toBe(elementMultiplier('fire', 'water', 4));
  });
});

describe('武器體型修正表與 sizeMultiplier（對齊 docs/content-expansion/PLAN.md 第 5 節）', () => {
  it('全部 19 種武器分類的小／中／大體型修正皆與 PLAN.md（roidv /size）一致', () => {
    const expected: Readonly<Record<WeaponSizeCategory, readonly [number, number, number]>> = {
      unarmed: [1, 1, 1],
      dagger: [1, 0.75, 0.5],
      sword: [0.75, 1, 0.75],
      two_hand_sword: [0.75, 0.75, 1],
      spear: [0.75, 0.75, 1],
      two_hand_spear: [0.75, 0.75, 1],
      axe: [0.5, 0.75, 1],
      two_hand_axe: [0.5, 0.75, 1],
      staff: [1, 1, 1],
      two_hand_staff: [1, 1, 1],
      katar: [0.75, 1, 0.75],
      mace: [0.75, 1, 1],
      bow: [1, 1, 0.75],
      book: [1, 1, 0.5],
      knuckle: [1, 1, 0.75],
      instrument: [0.75, 1, 0.75],
      whip: [0.75, 1, 0.75],
      gun: [1, 1, 1],
      shuriken: [0.75, 0.75, 1],
    };

    expect(WEAPON_SIZE_CATEGORIES).toHaveLength(19);
    for (const category of WEAPON_SIZE_CATEGORIES) {
      const [small, medium, large] = expected[category];
      expect(WEAPON_SIZE_TABLE[category]).toEqual({ small, medium, large });
      expect(sizeMultiplier(category, 'small')).toBe(small);
      expect(sizeMultiplier(category, 'medium')).toBe(medium);
      expect(sizeMultiplier(category, 'large')).toBe(large);
    }
  });

  it('逐項核對武器的體型修正與空手回退', () => {
    const cases: readonly [string | null | undefined, MonsterSize, number][] = [
      [null, 'large', 1],
      [undefined, 'small', 1],
      ['', 'medium', 1],
      [WeaponType.Dagger, 'large', 0.5],
      [WeaponType.Sword, 'medium', 1],
      [WeaponType.TwoHandSword, 'large', 1],
      [WeaponType.Spear, 'small', 0.75],
      [WeaponType.TwoHandSpear, 'large', 1],
      [WeaponType.Axe, 'small', 0.5],
      [WeaponType.TwoHandAxe, 'large', 1],
      [WeaponType.Staff, 'large', 1],
      [WeaponType.TwoHandStaff, 'large', 1],
      [WeaponType.Katar, 'medium', 1],
      [WeaponType.Mace, 'large', 1],
      [WeaponType.Bow, 'large', 0.75],
      [WeaponType.Book, 'large', 0.5],
      [WeaponType.Knuckle, 'large', 0.75],
      [WeaponType.Instrument, 'small', 0.75],
      [WeaponType.Whip, 'medium', 1],
      [WeaponType.Pistol, 'large', 1],
      [WeaponType.Rifle, 'small', 1],
      [WeaponType.Shotgun, 'medium', 1],
      [WeaponType.Shuriken, 'large', 1],
    ];
    for (const [wtype, size, mult] of cases) {
      expect(sizeMultiplier(wtype, size), `${String(wtype)} vs ${size}`).toBe(mult);
    }
    expect(MONSTER_SIZES).toEqual(['small', 'medium', 'large']);
    expect(Object.keys(WEAPON_WTYPE_TO_SIZE_CATEGORY).sort()).toEqual(['', ...Object.values(WeaponType)].sort());
    for (const type of Object.values(WeaponType)) {
      const gun = type === WeaponType.Pistol || type === WeaponType.Rifle || type === WeaponType.Shotgun;
      expect(resolveWeaponSizeCategory(type)).toBe(gun ? 'gun' : type);
    }
    expect(resolveWeaponSizeCategory('constructor')).toBe('unarmed');
  });
});
