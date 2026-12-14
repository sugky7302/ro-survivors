import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../../inventory/account-stash';
import {
  FESTIVAL_BALL_IDS, FESTIVAL_RECIPES, redeemFestivalCosmetic,
  FESTIVAL_FRAGMENT_IDS,
  FESTIVAL_INCENSE_COSTS,
  FESTIVAL_INCENSE_ID,
  consumeFestivalIncense,
  craftFestivalIncense,
  getFestivalBalances,
  isFestivalActive,
} from './festival.rules';

describe('花燈節碎片與香火', () => {
  it('舊球與同色碎片可一起製香，餘額轉成碎片且不能重複兌換', () => {
    const stash = normalizeAccountStash({ materials: { 25761: 3, 22682: 18 } });
    expect(getFestivalBalances(stash).fragments[0]).toBe(21);
    const result = craftFestivalIncense(stash, 0);
    expect(result.stash.materials).toEqual({ 22682: 1, 7555: 1 });
    expect(craftFestivalIncense(result.stash, 0).ok).toBe(false);
    expect(stash.materials[FESTIVAL_BALL_IDS[0]]).toBe(3);
  });

  it('碎片足夠時可合成香火並扣除對應碎片數', () => {
    const stash = normalizeAccountStash({
      materials: { [FESTIVAL_FRAGMENT_IDS[2]]: FESTIVAL_INCENSE_COSTS[2] * 2 + 1 },
    });
    const res = craftFestivalIncense(stash, 2, 2);
    expect(res.ok).toBe(true);
    expect(res.crafted).toBe(2);
    expect(res.stash.materials[FESTIVAL_FRAGMENT_IDS[2]]).toBe(1);
    expect(res.stash.materials[FESTIVAL_INCENSE_ID]).toBe(2);
  });

  it('consumeFestivalIncense 進場消耗 1 支香火，無庫存時回傳 ok=false', () => {
    const empty = normalizeAccountStash({ materials: {} });
    expect(consumeFestivalIncense(empty).ok).toBe(false);

    const one = normalizeAccountStash({ materials: { [FESTIVAL_INCENSE_ID]: 1 } });
    const c1 = consumeFestivalIncense(one);
    expect(c1.ok).toBe(true);
    expect(c1.stash.materials[FESTIVAL_INCENSE_ID]).toBeUndefined();

    const three = normalizeAccountStash({ materials: { [FESTIVAL_INCENSE_ID]: 3 } });
    const c2 = consumeFestivalIncense(three);
    expect(c2.ok).toBe(true);
    expect(c2.stash.materials[FESTIVAL_INCENSE_ID]).toBe(2);
  });

  it('活動期間判定：單機模式永久開放，線上模式依 12/7 截止窗判定', () => {
    expect(isFestivalActive()).toBe(true);
    expect(isFestivalActive({ standalone: true, now: new Date('2027-01-15T00:00:00Z') })).toBe(true);
    expect(isFestivalActive({ standalone: false, now: new Date('2026-12-06T12:00:00Z') })).toBe(true);
    expect(isFestivalActive({ standalone: false, now: new Date('2026-12-08T00:00:01Z') })).toBe(false);
    expect(isFestivalActive({ standalone: false, now: new Date('2026-10-15T00:00:00Z') })).toBe(false);
  });
});

it('三類碎片只能兌換對應造型，成就限定款不能購買，重複點選不扣料', () => {
  const cosmetics = { owned: [], worn: {} };
  const all = FESTIVAL_RECIPES.flatMap(row => row.choices);
  expect(new Set(all).size).toBe(47);
  expect(all).not.toContain(2206);
  expect(all).not.toContain(5312);
  for (const { index, choices, price } of FESTIVAL_RECIPES) {
    const id = choices[0]!;
    const materials = { [FESTIVAL_FRAGMENT_IDS[index]]: price * 2 };
    const stash = normalizeAccountStash({ materials });
    expect(redeemFestivalCosmetic(stash, cosmetics, 5312)).toBeUndefined();
    expect(redeemFestivalCosmetic(stash, cosmetics, FESTIVAL_RECIPES[(index + 1) % 3]!.choices[0]!)).toBeUndefined();
    const result = redeemFestivalCosmetic(stash, cosmetics, id)!;
    expect(result.cosmetics.owned).toEqual([id]);
    expect(getFestivalBalances(result.stash).fragments[index]).toBe(price);
    expect(redeemFestivalCosmetic(result.stash, result.cosmetics, id)).toBeUndefined();
    expect(getFestivalBalances(stash).fragments[index]).toBe(price * 2);
  }
});
