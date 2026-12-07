import { describe, expect, it } from 'vitest';
import {
  CARD_CATALOG,
  EXPANDED_CARD_CATALOG,
  EXPANDED_CARD_DROPS,
  canCardFitGearSlot,
  collectExpandedCardModifiers,
  collectExpandedCardStatusInflictors,
  collectExpandedCardStatusOnHitTaken,
  computeCardAttackMultiplier,
  computeCardDefenseMultiplier,
  computeCardDefenseReduction,
  getCardArtworkPath,
  getExpandedCardById,
  getExpandedMonsterCardDrop,
  isExpandedCard,
  listCardsByFilter,
  listExpandedCards,
  listExpandedGenericDropCards,
  scoreCard,
} from '../index';

/** `public/expansion/cards/` 實際收錄的擴充卡片立繪檔名清單（與 EXPANDED_CARD_CATALOG 一對一對應）。 */
const PUBLIC_EXPANSION_CARD_FILES = [
  '4071.png',
  '4116.png',
  '4126.png',
  '4188.png',
  '4318.png',
  '4324.png',
  '4340.png',
  '4375.png',
] as const;

describe('擴充內容 E2 卡片目錄與圖檔完整性', () => {
  it('原作卡片目錄維持 119 張不變，且擴充卡片 ID 不與原作重複', () => {
    expect(Object.keys(CARD_CATALOG)).toHaveLength(119);
    expect(listCardsByFilter('all')).toHaveLength(119);

    for (const card of listExpandedCards()) {
      expect(CARD_CATALOG[card.id]).toBeUndefined();
      expect(card.expanded).toBe(true);
      expect(card.source.trim().length).toBeGreaterThan(0);
    }
  });

  it('每張擴充卡片都有對應的 expansion/cards/<id>.png 圖檔，原作卡片路徑維持不變', () => {
    const cards = listExpandedCards();
    expect(cards).toHaveLength(PUBLIC_EXPANSION_CARD_FILES.length);

    const resolvedFiles = cards.map((card) => {
      const path = getCardArtworkPath(card.id);
      expect(path).toBe(`expansion/cards/${card.id}.png`);
      expect(card.image).toBe(path);
      expect(isExpandedCard(card.id)).toBe(true);
      expect(getExpandedCardById(card.id)).toBe(card);
      return `${card.id}.png`;
    });

    expect(resolvedFiles.sort()).toEqual([...PUBLIC_EXPANSION_CARD_FILES].sort());

    // 原作卡片與別名卡路徑維持不變
    expect(isExpandedCard(4001)).toBe(false);
    expect(getCardArtworkPath(4001)).toBe('cards/4001.png');
    expect(getCardArtworkPath(95061)).toBe('cards/4060.png');
    expect(getCardArtworkPath(94147)).toBe('cards/4147.png');
  });

  it('擴充卡片掉落表獨立於原作，收錄冰暴騎士（4318）與卡崙（4324），泛用頭目卡池維持其餘 6 張', () => {
    expect(EXPANDED_CARD_DROPS).toEqual([
      { monsterId: 'stormy_knight', cardId: 4318, slot: 'weapon', tier: 3, expanded: true },
      { monsterId: 'hatii', cardId: 4324, slot: 'armor', tier: 3, expanded: true },
    ]);
    expect(getExpandedMonsterCardDrop('stormy_knight')).toBe(4318);
    expect(getExpandedMonsterCardDrop('hatii')).toBe(4324);
    expect(getExpandedMonsterCardDrop('baby_hatii')).toBeUndefined();
    expect(listExpandedGenericDropCards().map((c) => c.id).sort((a, b) => a - b)).toEqual([
      4071, 4116, 4126, 4188, 4340, 4375,
    ]);
  });

  it('4318 冰暴騎士卡片與 4324 卡崙卡片僅保留 RO 原效果（攻擊 20% 冰凍／受近戰 50% 反凍）', () => {
    const sk = getExpandedCardById(4318)!;
    expect(sk.compound).toBe('weapon');
    expect(sk.bonuses).toEqual([]);
    expect(sk.attackModifiers).toBeUndefined();
    expect(sk.defenseModifiers).toBeUndefined();
    expect(canCardFitGearSlot(4318, 'weapon')).toBe(true);
    expect(canCardFitGearSlot(4318, 'armor')).toBe(false);
    expect(collectExpandedCardStatusInflictors([4318], EXPANDED_CARD_CATALOG, true)).toEqual([
      expect.objectContaining({ statusId: 'freeze', chance: 0.2, expanded: true }),
    ]);
    expect(collectExpandedCardStatusInflictors([4318], EXPANDED_CARD_CATALOG, false)).toEqual([]);

    const garm = getExpandedCardById(4324)!;
    expect(garm.compound).toBe('armor');
    expect(garm.bonuses).toEqual([]);
    expect(garm.attackModifiers).toBeUndefined();
    expect(garm.defenseModifiers).toBeUndefined();
    expect(canCardFitGearSlot(4324, 'armor')).toBe(true);
    expect(canCardFitGearSlot(4324, 'weapon')).toBe(false);
    expect(collectExpandedCardStatusOnHitTaken([4324], EXPANDED_CARD_CATALOG, true)).toEqual([
      expect.objectContaining({ statusId: 'freeze', chance: 0.5, melee: true, expanded: true }),
    ]);
    expect(collectExpandedCardStatusOnHitTaken([4324], EXPANDED_CARD_CATALOG, false)).toEqual([]);
  });
});

describe('擴充卡片代表值與第 132 批純函式整合計算', () => {
  it('4071 Orc Zombie Card：不死屬性減傷 30%，非不死屬性維持 1x', () => {
    const { defenseModifiers } = collectExpandedCardModifiers([4071], EXPANDED_CARD_CATALOG, true);
    expect(computeCardDefenseMultiplier(defenseModifiers, 'undead')).toBeCloseTo(0.7, 6);
    expect(computeCardDefenseReduction(defenseModifiers, 'undead')).toBeCloseTo(0.3, 6);
    expect(computeCardDefenseMultiplier(defenseModifiers, 'fire')).toBe(1);
  });

  it('4116 Isis Card：暗屬性減傷 30%，聖屬性維持 1x', () => {
    const { defenseModifiers } = collectExpandedCardModifiers([4116], EXPANDED_CARD_CATALOG, true);
    expect(computeCardDefenseMultiplier(defenseModifiers, 'shadow')).toBeCloseTo(0.7, 6);
    expect(computeCardDefenseReduction(defenseModifiers, 'shadow')).toBeCloseTo(0.3, 6);
    expect(computeCardDefenseMultiplier(defenseModifiers, 'holy')).toBe(1);
  });

  it('4126 Minorous Card：對大型目標增傷 15%，雙張同類相加為 1.30x，中型目標維持 1x', () => {
    const single = collectExpandedCardModifiers([4126], EXPANDED_CARD_CATALOG, true);
    expect(computeCardAttackMultiplier(single.attackModifiers, { size: 'large' })).toBeCloseTo(1.15, 6);
    expect(computeCardAttackMultiplier(single.attackModifiers, { size: 'medium' })).toBe(1);

    const doubled = collectExpandedCardModifiers([4126, 4126], EXPANDED_CARD_CATALOG, true);
    expect(computeCardAttackMultiplier(doubled.attackModifiers, { size: 'large' })).toBeCloseTo(1.3, 6);
  });

  it('4188 Leib Olmai Card：火屬性減傷 10%，水屬性維持 1x', () => {
    const { defenseModifiers } = collectExpandedCardModifiers([4188], EXPANDED_CARD_CATALOG, true);
    expect(computeCardDefenseMultiplier(defenseModifiers, 'fire')).toBeCloseTo(0.9, 6);
    expect(computeCardDefenseReduction(defenseModifiers, 'fire')).toBeCloseTo(0.1, 6);
    expect(computeCardDefenseMultiplier(defenseModifiers, 'water')).toBe(1);
  });

  it('4340 Teddy Bear Card：不死種族減傷 30%，與 4071 跨乘區相乘為 0.49x', () => {
    const single = collectExpandedCardModifiers([4340], EXPANDED_CARD_CATALOG, true);
    expect(computeCardDefenseMultiplier(single.defenseModifiers, { race: 'undead' })).toBeCloseTo(0.7, 6);
    expect(computeCardDefenseMultiplier(single.defenseModifiers, { race: 'demon' })).toBe(1);

    // 不死屬性抗性 30%（4071）× 不死種族抗性 30%（4340）= 0.7 × 0.7 = 0.49x
    const combined = collectExpandedCardModifiers([4071, 4340], EXPANDED_CARD_CATALOG, true);
    expect(
      computeCardDefenseMultiplier(combined.defenseModifiers, { element: 'undead', race: 'undead' }),
    ).toBeCloseTo(0.49, 6);
    expect(
      computeCardDefenseReduction(combined.defenseModifiers, { element: 'undead', race: 'undead' }),
    ).toBeCloseTo(0.51, 6);
  });

  it('4375 Orc Baby Card：無屬性減傷 10%，風屬性維持 1x', () => {
    const { defenseModifiers } = collectExpandedCardModifiers([4375], EXPANDED_CARD_CATALOG, true);
    expect(computeCardDefenseMultiplier(defenseModifiers, 'neutral')).toBeCloseTo(0.9, 6);
    expect(computeCardDefenseReduction(defenseModifiers, 'neutral')).toBeCloseTo(0.1, 6);
    expect(computeCardDefenseMultiplier(defenseModifiers, 'wind')).toBe(1);
  });

  it('非擴充模式（expanded = false）收集結果為空且攻防倍率皆維持 1', () => {
    const allIds = listExpandedCards().map((c) => c.id);
    const disabled = collectExpandedCardModifiers(allIds, EXPANDED_CARD_CATALOG, false);
    expect(disabled.attackModifiers).toEqual([]);
    expect(disabled.defenseModifiers).toEqual([]);
    expect(
      computeCardAttackMultiplier(disabled.attackModifiers, { race: 'undead', element: 'fire', size: 'large' }, false),
    ).toBe(1);
    expect(
      computeCardDefenseMultiplier(disabled.defenseModifiers, { race: 'undead', element: 'undead', size: 'large' }, false),
    ).toBe(1);
  });
});
