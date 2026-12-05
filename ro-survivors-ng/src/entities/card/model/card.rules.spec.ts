import { describe, expect, it } from 'vitest';

import {
  CARD_CATALOG,
  CARD_FILTER_SLOTS,
  canCardFitGearSlot,
  getCardById,
  listCardsByFilter,
  normalizeCardSlot,
  scoreCard,
  scoreCardSlots,
  socketCard,
  stripAllCards,
  transferCards,
  unsocketCard,
} from '../index';

describe('entities/card 靜態資料完整性', () => {
  it('包含完整 119 張卡片與 8 個篩選頁籤', () => {
    expect(Object.keys(CARD_CATALOG)).toHaveLength(119);
    expect(CARD_FILTER_SLOTS).toHaveLength(8);
    expect(listCardsByFilter('all')).toHaveLength(119);
  });

  it('每張卡片皆具合法部位，且一般卡片具數值加成（僅巴風特卡 94148 為特殊戰鬥效果）', () => {
    const validSlots = new Set([
      'weapon',
      'headgear',
      'armor',
      'shield',
      'garment',
      'shoes',
      'accessory',
    ]);
    for (const card of Object.values(CARD_CATALOG)) {
      expect(validSlots.has(card.compound)).toBe(true);
      if (card.id !== 94148) {
        expect(card.bonuses.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('entities/card 部位正規化與評分', () => {
  it('normalizeCardSlot 正確映射 head* -> headgear 與 acc* -> accessory', () => {
    expect(normalizeCardSlot('head_top')).toBe('headgear');
    expect(normalizeCardSlot('head_mid')).toBe('headgear');
    expect(normalizeCardSlot('head_low')).toBe('headgear');
    expect(normalizeCardSlot('acc')).toBe('accessory');
    expect(normalizeCardSlot('acc1')).toBe('accessory');
    expect(normalizeCardSlot('acc2')).toBe('accessory');
    expect(normalizeCardSlot('weapon')).toBe('weapon');
  });

  it('canCardFitGearSlot 驗證部位匹配', () => {
    // 4001 Poring Card -> armor
    expect(getCardById(4001)?.compound).toBe('armor');
    expect(canCardFitGearSlot(4001, 'armor')).toBe(true);
    expect(canCardFitGearSlot(4001, 'weapon')).toBe(false);
  });

  it('scoreCard 與 scoreCardSlots 依職業權重計分（Wl）', () => {
    // 4001: +3% flee (220 * 0.03 = 6.6) + 2% critChance (180 * 0.02 = 3.6) = 10.2 -> 10
    expect(scoreCard(4001, 'swordsman')).toBe(10);
    expect(scoreCardSlots([4001, null, 4001], 'swordsman')).toBe(20);
  });
});

describe('entities/card 免費插拔與轉移規則', () => {
  it('socketCard 扣減庫存並退回被替換的舊卡', () => {
    const res1 = socketCard([null, null], { 4001: 1, 4002: 1 }, 0, 4001, 'armor');
    expect(res1.changed).toBe(true);
    expect(res1.slots).toEqual([4001, null]);
    expect(res1.stock[4001]).toBeUndefined();

    // 替換槽位 0：4001 退回庫存，4002 鑲入
    const res2 = socketCard(res1.slots, res1.stock, 0, 4002, 'armor');
    expect(res2.changed).toBe(true);
    expect(res2.removedCardId).toBe(4001);
    expect(res2.slots).toEqual([4002, null]);
    expect(res2.stock[4001]).toBe(1);
    expect(res2.stock[4002]).toBeUndefined();
  });

  it('部位不符或庫存不足時不更動狀態', () => {
    const wrongSlot = socketCard([null], { 4001: 1 }, 0, 4001, 'weapon');
    expect(wrongSlot.changed).toBe(false);

    const noStock = socketCard([null], {}, 0, 4001, 'armor');
    expect(noStock.changed).toBe(false);
  });

  it('unsocketCard 與 stripAllCards 全額免費退回庫存', () => {
    const one = unsocketCard([4001, 4002], {}, 0);
    expect(one.changed).toBe(true);
    expect(one.slots).toEqual([null, 4002]);
    expect(one.stock[4001]).toBe(1);

    const all = stripAllCards([4001, 4002], { 4001: 2 });
    expect(all.removedCount).toBe(2);
    expect(all.slots).toEqual([null, null]);
    expect(all.stock[4001]).toBe(3);
    expect(all.stock[4002]).toBe(1);
  });

  it('transferCards 轉移相容卡片並將溢出卡片退回庫存', () => {
    const res = transferCards([4001, 4002], [null], {}, 'armor');
    expect(res.movedCount).toBe(1);
    expect(res.returnedToStockCount).toBe(1);
    expect(res.fromSlots).toEqual([null, null]);
    expect(res.toSlots).toEqual([4001]);
    expect(res.stock[4002]).toBe(1);
  });
});
