import { describe, expect, it } from 'vitest';
import { WeaponType } from '@game/items';
import { WEAPON_TYPE_LABELS } from './wiki-equipment-labels';

import {
  WIKI_DATA_SNAPSHOT,
  WIKI_SECTIONS,
  evaluateWikiCalculator,
  filterWikiSections,
  normalizeWikiQuery,
} from '../index';

describe('web/ui/wiki 目錄、搜尋與計算機純規則', () => {
  it('包含 19 個單機章節，並引用完整實體目錄', () => {
    expect(WIKI_SECTIONS).toHaveLength(19);
    expect(WIKI_SECTIONS.some((s) => s.id === 'collection')).toBe(true);
    expect(WIKI_SECTIONS.some((s) => String(s.id) === 'jewels')).toBe(false);
    expect(WIKI_SECTIONS.some((s) => (s.id as string) === 'online')).toBe(false);
    expect(WIKI_DATA_SNAPSHOT.equipmentList).toHaveLength(306);
    expect(WIKI_DATA_SNAPSHOT.cardList).toHaveLength(149);
    expect(WIKI_DATA_SNAPSHOT.stages).toHaveLength(16);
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
    expect(hits.map((h) => h.id)).not.toContain('jewels');
  });

  it('evaluateWikiCalculator 依總素質換算攻防、詠唱與二轉威力', () => {
    const r1 = evaluateWikiCalculator({
      str: 20, agi: 10, vit: 20, int: 15, dex: 10, luk: 10,
      gearAtk: 100, gearMatk: 50, gearDef: 80, jobRank: 1,
    });
    expect(r1).toMatchObject({
      meleeAtk: 130, rangedAtk: 115, matk: 76, maxHpPct: 20, maxHp: 120, regen: 0,
      critPct: 6, fleePct: 3, drPct: 47.4, singleCastSec: 1.65, areaCastSec: 4.42,
    });
    const r2 = evaluateWikiCalculator({
      str: 80, agi: 99, vit: 30, int: 80, dex: 50, luk: 50,
      gearAtk: 100, gearMatk: 100, gearDef: 80, jobRank: 2,
    });
    expect(r2).toMatchObject({ meleeAtk: 220, matk: 260, fleePct: 24.8 });
    expect(r2.powerMelee).toBeGreaterThan(r1.powerMelee * 1.25);
  });
});
