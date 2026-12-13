import { describe, expect, it } from 'vitest';

import { getEquipmentById } from '../equipment/equipment.rules';
import { computeCardSellPrice, computeItemSellPrice } from '../equipment/sell-price';
import { normalizeAccountStash, type GearInstance } from '../inventory/account-stash';
import { buyShopOre, quoteSale, sellSelection } from './shop';

describe('礦物商店原作計價及交易', () => {
  it('依品質、階級、詞綴、卡槽、精煉倍率與礦石折半計算售價', () => {
    const gear: GearInstance = {
      uid: 'sale',
      itemId: 1104,
      quality: 3,
      tier: 2,
      refine: 8,
      cards: [null],
      affixes: [{}],
    };
    const item = getEquipmentById(gear.itemId);
    if (!item) throw new Error('缺少原作裝備。');
    const base = (20 + item.bonuses.length * 10) * (item.rare ? 3 : 1);
    expect(computeItemSellPrice(gear)).toBe(
      Math.round((base * 8 + 15 + 10) * 1.35 * 1.44) + 7 * 4 + 20 * 3 + 175,
    );
    expect(computeItemSellPrice({ ...gear, itemId: 1101 })).toBe(0);
    expect(computeCardSellPrice(1)).toBe(150);
    expect(computeCardSellPrice(2, 'mini')).toBe(4590);
    expect(computeCardSellPrice(3, 'mvp')).toBe(16403);
  });

  it('售出時排除受保護、穿戴中及特殊卡片，退回已鑲嵌卡片', () => {
    const gear: GearInstance = {
      uid: 'sale',
      itemId: 1104,
      quality: 4,
      cards: [4001],
      jewels: ['jewel'],
    };
    const stash = normalizeAccountStash({
      inventory: [gear, { ...gear, uid: 'worn' }, { ...gear, uid: 'safe', safe: true }],
      cards: { 4001: 2, 94147: 1, 94148: 1 },
      kafra: 10,
    });
    const roster = [{ id: 'other', equipped: { weapon: 'worn' } }];
    const selection = {
      gear: new Set(['sale', 'worn', 'safe']),
      cards: new Map([
        [4001, 1],
        [94147, 1],
        [94148, 1],
      ]),
    };
    const quote = quoteSale(stash, 'hero', roster, selection);
    expect(quote).toMatchObject({
      count: 2,
      gear: ['sale'],
      cards: [[4001, 1]],
      highRarity: 1,
      withJewels: 1,
    });
    const sold = sellSelection(stash, 'hero', roster, selection, quote);
    if (sold.status !== 'ok') throw new Error('預期交易成功。');
    expect(sold.stash.inventory.map(({ uid }) => uid)).toEqual(['worn', 'safe']);
    expect(sold.stash.cards).toEqual({ 4001: 2, 94147: 1, 94148: 1 });
    expect(sold.stash.kafra).toBe(quote.total + 10);
    expect(
      sellSelection(
        stash,
        'hero',
        [...roster, { id: 'hero', equipped: { weapon: 'sale' } }],
        selection,
        quote,
      ).status,
    ).toBe('changed');
  });

  it('取消交易不保留部分交易（重驗證或失敗時原庫存不變）', () => {
    const gear: GearInstance = { uid: 'sale', itemId: 1104, quality: 4, cards: [4001] };
    const stash = normalizeAccountStash({ inventory: [gear], cards: { 4001: 1 }, kafra: 0 });
    const roster = [{ id: 'hero', equipped: {} }];
    const selection = { gear: new Set(['sale']), cards: new Map([[4001, 1]]) };
    const quote = quoteSale(stash, 'hero', roster, selection);
    // 交易過程角色改為穿戴該裝備 -> 重驗證回傳 changed，不套用部分交易
    const changed = sellSelection(stash, 'hero', [{ id: 'hero', equipped: { weapon: 'sale' } }], selection, quote);
    expect(changed.status).toBe('changed');
    expect(stash.inventory.map(({ uid }) => uid)).toEqual(['sale']);
    expect(stash.cards).toEqual({ 4001: 1 });
  });

  it('依一顆或十顆計價，餘額不足時保持原狀', () => {
    for (const [id, price] of [
      [1010, 15],
      [1011, 40],
      [984, 350],
      [985, 250],
    ] as const) {
      const stash = normalizeAccountStash({ kafra: price * 10, materials: { [id]: 3 } });
      expect(buyShopOre(stash, id, 10)).toMatchObject({ kafra: 0, materials: { [id]: 13 } });
      expect(buyShopOre(stash, id, 1)).toMatchObject({ kafra: price * 9, materials: { [id]: 4 } });
      expect(buyShopOre({ ...stash, kafra: price - 1 }, id, 1)).toBeNull();
      expect(stash.materials[id]).toBe(3);
    }
  });
});
