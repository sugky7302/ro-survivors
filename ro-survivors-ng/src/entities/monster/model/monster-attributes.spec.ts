import { describe, expect, it } from 'vitest';
import { monsters as MONSTERS } from '../data/monsters.data.json';
import {
  ELEMENT_LABEL_KEYS,
  ELEMENT_LEVELS,
  MONSTER_ELEMENTS,
  MONSTER_RACES,
  MONSTER_SIZES,
  RACE_LABEL_KEYS,
  SIZE_LABEL_KEYS,
  getOriginalElementResistance,
  getOriginalElementWeaknesses,
} from './monster-attributes';
import { getMonsterAttributes, getOriginalMonsterAttributes, MONSTER_ATTRIBUTES } from './monster-rules';

describe('怪物屬性、種族與體型資料完整性（擴充內容 E1）', () => {
  it('monsters.data.json 的全部怪物皆具備合法的屬性、等級（1–4）、種族、體型與來源說明', () => {
    const validElements = new Set<string>(MONSTER_ELEMENTS);
    const validLevels = new Set<number>(ELEMENT_LEVELS);
    const validRaces = new Set<string>(MONSTER_RACES);
    const validSizes = new Set<string>(MONSTER_SIZES);

    expect(MONSTERS.length).toBe(141);
    const missing: string[] = [];

    for (const monster of MONSTERS) {
      const attrs = getMonsterAttributes(monster.id);
      if (!attrs) {
        missing.push(monster.id);
        continue;
      }
      expect(validElements.has(attrs.element), `${monster.id} element=${attrs.element}`).toBe(true);
      expect(validLevels.has(attrs.elementLevel), `${monster.id} level=${attrs.elementLevel}`).toBe(true);
      expect(validRaces.has(attrs.race), `${monster.id} race=${attrs.race}`).toBe(true);
      expect(validSizes.has(attrs.size), `${monster.id} size=${attrs.size}`).toBe(true);
      expect(attrs.source.trim().length, `${monster.id} 缺少來源說明`).toBeGreaterThan(0);
    }

    expect(missing).toEqual([]);
  });

  it('MONSTER_ATTRIBUTES 不包含 monsters.data.json 以外的孤立鍵值', () => {
    const monsterIds = new Set(MONSTERS.map((m) => m.id));
    const orphans = Object.keys(MONSTER_ATTRIBUTES).filter((id) => !monsterIds.has(id));
    expect(orphans).toEqual([]);
  });

  it('代表性公式怪與原作自創變體之屬性、等級、種族與體型符合核對結果', () => {
    expect(getMonsterAttributes('poring')).toMatchObject({
      element: 'water', elementLevel: 1, race: 'plant', size: 'medium',
    });
    expect(getMonsterAttributes('ghostring')).toMatchObject({
      element: 'ghost', elementLevel: 4, race: 'demon', size: 'medium',
    });
    expect(getMonsterAttributes('angeling')).toMatchObject({
      element: 'holy', elementLevel: 4, race: 'angel', size: 'medium',
    });
    expect(getMonsterAttributes('osiris')).toMatchObject({
      element: 'undead', elementLevel: 4, race: 'undead', size: 'medium',
    });
    expect(getMonsterAttributes('kraken')).toMatchObject({
      element: 'water', elementLevel: 4, race: 'fish', size: 'large',
    });
    expect(getMonsterAttributes('baphomet')).toMatchObject({
      element: 'shadow', elementLevel: 3, race: 'demon', size: 'large',
    });
    expect(getMonsterAttributes('dark_snake_lord')).toMatchObject({
      element: 'ghost', elementLevel: 3, race: 'brute', size: 'large',
    });
    // 原作自創變體標記 custom: true 並附推導說明
    expect(getMonsterAttributes('tarou_bite')).toMatchObject({
      element: 'shadow', elementLevel: 1, race: 'brute', size: 'small', custom: true,
    });
    expect(getMonsterAttributes('ink_snake')).toMatchObject({
      element: 'ghost', elementLevel: 1, race: 'brute', size: 'small', custom: true,
    });
    expect(getMonsterAttributes('goblin_king')).toMatchObject({
      element: 'wind', elementLevel: 2, race: 'demihuman', size: 'medium', custom: true,
    });
  });

  it('10 種屬性、10 種種族與 3 種體型皆對應原作既有的西班牙文語系鍵', () => {
    expect(Object.keys(ELEMENT_LABEL_KEYS)).toEqual([...MONSTER_ELEMENTS]);
    expect(Object.keys(RACE_LABEL_KEYS)).toEqual([...MONSTER_RACES]);
    expect(Object.keys(SIZE_LABEL_KEYS)).toEqual([...MONSTER_SIZES]);
    expect(ELEMENT_LABEL_KEYS.neutral).toBe('monster.attribute.element.neutral');
    expect(ELEMENT_LABEL_KEYS.ghost).toBe('monster.attribute.element.ghost');
    expect(RACE_LABEL_KEYS.demihuman).toBe('monster.attribute.race.demihuman');
    expect(SIZE_LABEL_KEYS.large).toBe('monster.attribute.size.large');
  });

  it('非擴充模式 getOriginalMonsterAttributes 忽略原作 jr 未收錄的 ink_snake／ink_serpent 並支援 _t 後綴繼承', () => {
    expect(getMonsterAttributes('ink_snake')).toMatchObject({ element: 'ghost', inOriginalJr: false });
    expect(getMonsterAttributes('ink_serpent')).toMatchObject({ element: 'ghost', inOriginalJr: false });
    expect(getOriginalMonsterAttributes('ink_snake')).toBeUndefined();
    expect(getOriginalMonsterAttributes('ink_serpent')).toBeUndefined();
    expect(getOriginalMonsterAttributes('ink_snake_t')).toBeUndefined();

    // wooden_golem 原作 jr 為 neutral
    expect(getOriginalMonsterAttributes('wooden_golem')).toMatchObject({
      element: 'neutral', race: 'plant', size: 'large',
    });

    // 原作 _t 後綴繼承規則（例如 goblin_1_t -> goblin_1）
    expect(getOriginalMonsterAttributes('goblin_1_t')).toEqual(getOriginalMonsterAttributes('goblin_1'));
    expect(getOriginalMonsterAttributes('goblin_archer_t')).toEqual(getOriginalMonsterAttributes('goblin_archer'));
    expect(getOriginalMonsterAttributes('poring_t')).toEqual(getOriginalMonsterAttributes('poring'));
    expect(getOriginalMonsterAttributes('unknown_monster_t')).toBeUndefined();
  });

  it('原作簡化弱點（n8）與同屬性抗性（o8）查詢符合原作規則', () => {
    expect(getOriginalElementWeaknesses('fire')).toEqual(['water']);
    expect(getOriginalElementWeaknesses('earth')).toEqual(['fire']);
    expect(getOriginalElementWeaknesses('wind')).toEqual(['earth']);
    expect(getOriginalElementWeaknesses('water')).toEqual(['wind']);
    expect(getOriginalElementWeaknesses('shadow')).toEqual(['holy']);
    expect(getOriginalElementWeaknesses('undead')).toEqual(['holy']);
    expect(getOriginalElementWeaknesses('ghost')).toEqual(['ghost']);
    expect(getOriginalElementWeaknesses('neutral')).toEqual([]);
    expect(getOriginalElementWeaknesses('poison')).toEqual([]);
    expect(getOriginalElementWeaknesses('holy')).toEqual([]);

    expect(getOriginalElementResistance('water')).toBe('water');
    expect(getOriginalElementResistance('fire')).toBe('fire');
    expect(getOriginalElementResistance('earth')).toBe('earth');
    expect(getOriginalElementResistance('wind')).toBe('wind');
    expect(getOriginalElementResistance('holy')).toBe('holy');
    expect(getOriginalElementResistance('neutral')).toBeNull();
    expect(getOriginalElementResistance('poison')).toBeNull();
    expect(getOriginalElementResistance('shadow')).toBeNull();
    expect(getOriginalElementResistance('ghost')).toBeNull();
    expect(getOriginalElementResistance('undead')).toBeNull();
  });
});
