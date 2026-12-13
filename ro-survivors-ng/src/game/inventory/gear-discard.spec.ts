import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from './account-stash';
import { checkGearDiscard, discardGear, GearDiscardBlock } from './gear-discard';

const owner = { id: 'hero', equipped: {} as Record<string, string> };

/** 建立只含一件指定裝備的倉庫，供丟棄規則測試。 */
function stashWith(gear: Record<string, unknown>) {
  return normalizeAccountStash({ inventory: [{ uid: 'g1', itemId: 2357, cards: [], ...gear }] });
}

describe('裝備丟棄（使用者 2026-12-08）', () => {
  it('一般裝備可以丟棄，丟棄後從倉庫移除', () => {
    const stash = stashWith({ uid: 'g1', itemId: 2357 });
    const check = checkGearDiscard(stash, 'g1', owner);
    expect(check.canDiscard).toBe(true);
    expect(check.valuable).toBe(false);

    const result = discardGear(stash, 'g1', owner);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.stash.inventory).toHaveLength(0);
  });

  it('穿戴中的裝備不能丟棄，要先卸下', () => {
    const stash = stashWith({ uid: 'g1', itemId: 2357 });
    const equipped = { ...owner, equipped: { armor: 'g1' } };
    const check = checkGearDiscard(stash, 'g1', equipped);
    expect(check.canDiscard).toBe(false);
    expect(check.reason).toBe(GearDiscardBlock.Equipped);
    expect(discardGear(stash, 'g1', equipped)).toEqual({ ok: false, reason: GearDiscardBlock.Equipped });
  });

  it('受保護或別的角色穿戴時不能丟棄', () => {
    const protectedStash = stashWith({ uid: 'g1', itemId: 2357, safe: true });
    expect(checkGearDiscard(protectedStash, 'g1', owner).reason).toBe(GearDiscardBlock.Protected);

    const stash = stashWith({ uid: 'g1', itemId: 2357 });
    const others = [{ id: 'alt', equipped: { armor: 'g1' } }];
    expect(checkGearDiscard(stash, 'g1', owner, others).reason).toBe(GearDiscardBlock.EquippedByOther);
  });

  it('稀有以上、精煉 +1 以上或鑲嵌東西的裝備要兩段確認', () => {
    expect(checkGearDiscard(stashWith({ uid: 'g1', itemId: 2357, quality: 2 }), 'g1', owner).valuable).toBe(true);
    expect(checkGearDiscard(stashWith({ uid: 'g1', itemId: 2357, refine: 1 }), 'g1', owner).valuable).toBe(true);
    const socketed = checkGearDiscard(stashWith({ uid: 'g1', itemId: 2357, cards: [4001] }), 'g1', owner);
    expect(socketed.valuable).toBe(true);
    expect(socketed.cards).toEqual([4001]);
    const jeweled = checkGearDiscard(stashWith({ uid: 'g1', itemId: 2357, jewels: ['bstr'] }), 'g1', owner);
    expect(jeweled.valuable).toBe(true);
    expect(jeweled.jewels).toBe(1);
    // 品質 1（Poco común）且沒有其他內容不算高價值。
    expect(checkGearDiscard(stashWith({ uid: 'g1', itemId: 2357, quality: 1 }), 'g1', owner).valuable).toBe(false);
  });

  it('丟棄後鑲嵌的卡片退回卡片冊，寶石不退回', () => {
    const stash = stashWith({ uid: 'g1', itemId: 2357, cards: [4001, null], jewels: ['bstr'] });
    const result = discardGear(stash, 'g1', owner);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.stash.inventory).toHaveLength(0);
    expect(result.stash.cards[4001]).toBe(1);
    expect(result.stash.jewels ?? {}).toEqual({});
  });

  it('不能販賣的新手裝備（棉襯衫）也可以丟棄', () => {
    const stash = normalizeAccountStash({ inventory: [{ uid: 'cotton', itemId: 2301, cards: [] }] });
    const check = checkGearDiscard(stash, 'cotton', owner);
    expect(check.canDiscard).toBe(true);
    expect(discardGear(stash, 'cotton', owner).ok).toBe(true);
  });

  it('退回的兩張同款卡片會超出上限時，預先回報卡片冊已滿', () => {
    const stash = normalizeAccountStash({
      inventory: [{ uid: 'g1', itemId: 2357, cards: [4001, 4001] }],
      cards: { 4001: Number.MAX_SAFE_INTEGER - 1 },
    });
    expect(checkGearDiscard(stash, 'g1', owner)).toMatchObject({ canDiscard: false, reason: GearDiscardBlock.CardOverflow });
    expect(discardGear(stash, 'g1', owner)).toEqual({ ok: false, reason: GearDiscardBlock.CardOverflow });
    expect(stash.cards[4001]).toBe(Number.MAX_SAFE_INTEGER - 1);
  });

  it('找不到裝備時回報 missing', () => {
    const stash = stashWith({ uid: 'g1', itemId: 2357 });
    expect(checkGearDiscard(stash, 'nope', owner).reason).toBe(GearDiscardBlock.Missing);
  });
});
