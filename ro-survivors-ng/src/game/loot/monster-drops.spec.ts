import { describe, expect, it } from 'vitest';
import { CARD_CATALOG } from '../cards/cards.catalog';
import original from '../monsters/data/monster-cards.data.json';
import { MONSTER_CARD_DROPS, MONSTER_GEAR_DROPS, STANDALONE_WEAPON_DROPS, getMonsterGearDrops } from './index';

describe('怪物掉落來源與版本', () => {
  it('原版怪物卡片的來源、部位與階級符合實戰掉落及卡片目錄', () => {
    for (const { monsterId, cardId, slot, tier } of original.cards) {
      expect(MONSTER_CARD_DROPS[monsterId], monsterId).toBe(cardId);
      expect(CARD_CATALOG[cardId], monsterId).toMatchObject({ monster: monsterId, compound: slot, tier });
    }
  });

  it('掉落別名沿用來源怪物的整份裝備表、順序及專屬卡片', () => {
    for (const [alias, original] of Object.entries({
      moss_lantern: 'spore',
      tide_sentry: 'king_dramoh', tide_spirit: 'strouf', deep_tide_lord: 'kraken',
    })) {
      expect(MONSTER_GEAR_DROPS[original]?.length).toBeGreaterThan(0);
      expect(getMonsterGearDrops(alias)).toBe(MONSTER_GEAR_DROPS[original]);
      expect(MONSTER_CARD_DROPS[original]).toBeDefined();
      expect(MONSTER_CARD_DROPS[alias]).toBe(MONSTER_CARD_DROPS[original]);
    }
  });

  it('舊局略過追加裝備，新局依序附加且不改寫原始掉落表', () => {
    for (const [id, extra] of Object.entries(STANDALONE_WEAPON_DROPS)) {
      const original = [...(MONSTER_GEAR_DROPS[id] ?? [])];
      expect(getMonsterGearDrops(id, true)).toEqual([...original, ...extra!]);
      expect(getMonsterGearDrops(id)).toEqual(original);
    }
    expect(getMonsterGearDrops('unknown', true, true)).toEqual([]);
  });
});
