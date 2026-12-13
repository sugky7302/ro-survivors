import { describe, expect, it } from 'vitest';
import { WeaponType } from '@entities/item';
import { WEAPON_TYPE_LABELS } from './wiki-equipment-labels';

import {
  WIKI_DATA_SNAPSHOT,
  WIKI_SECTIONS,
  evaluateWikiCalculator,
  filterWikiSections,
  normalizeWikiQuery,
} from '../index';

describe('widgets/wiki 目錄、搜尋與計算機純規則', () => {
  it('包含 21 個單機章節，並引用完整實體目錄', () => {
    expect(WIKI_SECTIONS).toHaveLength(21);
    expect(WIKI_SECTIONS.some((s) => s.id === 'collection')).toBe(true);
    expect(WIKI_SECTIONS.some((s) => s.id === 'jewels')).toBe(true);
    expect(WIKI_SECTIONS.some((s) => (s.id as string) === 'online')).toBe(false);
    expect(WIKI_DATA_SNAPSHOT.equipmentList).toHaveLength(306);
    expect(WIKI_DATA_SNAPSHOT.cardList).toHaveLength(119);
    expect(WIKI_DATA_SNAPSHOT.stages).toHaveLength(12);
  });

  it('依既有圖鑑順序列出 19 類武器並沿用原本的翻譯鍵', () => {
    expect(Object.keys(WEAPON_TYPE_LABELS)).toEqual([
      WeaponType.Dagger, WeaponType.Sword, WeaponType.TwoHandSword, WeaponType.Katar,
      WeaponType.Spear, WeaponType.TwoHandSpear, WeaponType.Axe, WeaponType.TwoHandAxe,
      WeaponType.Mace, WeaponType.Knuckle, WeaponType.Staff, WeaponType.Book, WeaponType.Bow,
      WeaponType.Instrument, WeaponType.Whip, WeaponType.Pistol, WeaponType.Rifle, WeaponType.Shotgun,
      WeaponType.Shuriken,
    ]);
    expect(WEAPON_TYPE_LABELS[WeaponType.Staff]).toBe('wiki.weaponType.rods');
    expect(WEAPON_TYPE_LABELS[WeaponType.Shuriken]).toBe('wiki.weaponType.huuma');
  });

  it('支援全形正規化與多關鍵字交集搜尋', () => {
    expect(normalizeWikiQuery('　ＴＩＥＲ 3　')).toBe('tier 3');
    const hits = filterWikiSections('tier 3 寶石');
    expect(hits.map((h) => h.id)).toContain('jewels');
  });

  it('evaluateWikiCalculator 對齊原作 P0/xr/xJ/MJ 公式（含 50 點軟上限與二轉 1.25x 跳階）', () => {
    const r1 = evaluateWikiCalculator({
      str: 20,
      agi: 10,
      vit: 20,
      int: 15,
      dex: 10,
      luk: 10,
      gearAtk: 100,
      gearMatk: 50,
      gearDef: 80,
      jobRank: 1,
    });
    expect(r1.meleeAtk).toBe(160);
    expect(r1.rangedAtk).toBe(150);
    expect(r1.matk).toBe(95);
    expect(r1.maxHpPct).toBe(40);
    expect(r1.maxHp).toBe(140);
    expect(r1.regen).toBe(2);
    expect(r1.critPct).toBe(6);
    expect(r1.fleePct).toBe(3); // 0.002*10 + 0.001*10 = 3%
    expect(r1.drPct).toBe(50); // xJ(80) = 80/(80+80) = 50%
    expect(r1.singleCastSec).toBe(1.8);
    expect(r1.areaCastSec).toBeCloseTo(4.67, 2);

    const r2 = evaluateWikiCalculator({
      str: 80, // 超過 50 觸發 P0 軟上限：50 + 20*(sqrt(4)-1) = 70
      agi: 99,
      vit: 30,
      int: 80,
      dex: 50,
      luk: 50,
      gearAtk: 100,
      gearMatk: 100,
      gearDef: 80,
      jobRank: 2,
    });
    expect(r2.meleeAtk).toBe(310); // 100 + 3*70
    expect(r2.matk).toBe(310);
    expect(r2.powerMelee).toBeGreaterThan(r1.powerMelee * 1.25);
    expect(r2.fleePct).toBe(24.8);
  });
});
