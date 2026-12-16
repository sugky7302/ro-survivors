import { expect, it } from 'vitest';
import { isAccountStashV1, normalizeAccountStash, type GearInstance } from '../../inventory/account-stash';
import { blacksmithDismantleDust } from './blacksmith-upgrade.rules';
import { previewImprints, extractImprints, graftChoices, graftImprint, type Workshop } from './mvp-craft';

const baseProgress = { tier: 3, fp: 6, branch: 'speed' } as const;
const source: GearInstance = { uid: 'boss', itemId: 1104, mvpOrigin: 'exalted', quality: 3, baseProgress,
  cards: [4004, null], affixes: [
    { stat: 'str', tier: 6, value: 15 }, { stat: 'int', tier: 7, value: 21 },
  ] };
const target: GearInstance = { uid: 'weapon', itemId: 1104, quality: 2, baseProgress,
  cards: [4142, null], affixes: [{ stat: 'dex', tier: 4, value: 8 }, { stat: 'agi', tier: 2, value: 3 }] };

/** 建立已卸下的來源與正在穿戴的目標。 */
function workshop(item = source, destination = target): Workshop {
  return { stash: normalizeAccountStash({ inventory: [item, destination] }),
    owner: { id: 'hero', equipped: { weapon: destination.uid } }, others: [] };
}

it.each([0, 1])('雙崇高各產一枚，使用第 %i 欄的印記不消耗另一枚，退庫只做一次', index => {
  const ctx = workshop();
  const gear = ctx.stash.inventory[0]!;
  const marks = previewImprints(ctx, gear);
  expect(marks.map(mark => mark.id)).toEqual(['boss:0', 'boss:1']);
  const pick = marks[index]!;
  const extracted = extractImprints(ctx, gear)!;
  expect(extracted).toMatchObject({ cards: { 4004: 1 }, inventory: [target] });
  expect(extracted.imprints).toEqual(marks);
  expect(isAccountStashV1(JSON.parse(JSON.stringify(extracted)))).toBe(true);
  const next = { ...ctx, stash: extracted };
  expect(extractImprints(next, gear)).toBeUndefined();
  const other = marks[1 - index]!;
  const mark = extracted.imprints!.find(entry => entry.id === pick.id)!;
  const item = extracted.inventory[0]!;
  const quote = graftChoices(next, item, mark)[1]!;
  expect(quote.before).toEqual(target.affixes![1]);
  expect(quote.after).toMatchObject(pick.affix);
  expect(graftImprint(next, item, { ...mark }, 1)).toBeUndefined();
  const result = graftImprint(next, item, mark, 1)!;
  expect(result.inventory[0]).toMatchObject({ cards: target.cards,
    baseProgress: { fp: 3 }, affixes: [target.affixes![0], quote.after] });
  expect(result.imprints).toEqual([other]);
  expect(graftImprint({ ...next, stash: result }, result.inventory[0]!, mark, 0)).toBeUndefined();
  expect(ctx.stash.inventory).toEqual([source, target]);
});

it('固定傳奇、保護、穿戴、假冒品質、舊裝備與退庫溢位都不能拆解', () => {
  for (const patch of [{ mvpOrigin: 'fixed' as const }, { safe: true }, { quality: 4 }, { baseProgress: undefined },
    { affixes: [source.affixes![0]!, { stat: 'str', tier: 7, value: 99999 }] }]) {
    const ctx = workshop({ ...source, ...patch });
    const gear = ctx.stash.inventory[0]!;
    expect(previewImprints(ctx, gear)).toEqual([]);
    expect(blacksmithDismantleDust(gear)).toBe(0);
  }
  const ctx = workshop();
  const gear = ctx.stash.inventory[0]!;
  const other = { id: 'other', equipped: { weapon: gear.uid } };
  expect(previewImprints({ ...ctx, others: [other] }, gear)).toEqual([]);
  expect(previewImprints({ ...ctx, owner: other }, gear)).toEqual([]);
  const full = { ...ctx.stash, cards: { 4004: Number.MAX_SAFE_INTEGER } };
  expect(extractImprints({ ...ctx, stash: full }, gear)).toBeUndefined();
  expect(full.inventory).toEqual([source, target]);
});

it('不合格的嫁接不扣資源，固定傳奇可嫁接但不能萃取', () => {
  const ctx = workshop();
  const stash = extractImprints(ctx, ctx.stash.inventory[0]!)!;
  const mark = stash.imprints![0]!;
  for (const patch of [{ safe: true }, { baseProgress: { ...baseProgress, fp: 2 } },
    { baseProgress: { ...baseProgress, tier: 2 as const } }, { owner: 'other' }]) {
    const gear = { ...target, ...patch };
    const next = { ...ctx, stash: { ...stash, inventory: [gear] } };
    expect(graftImprint(next, gear, mark, 0)).toBeUndefined();
    expect(next.stash.imprints).toContainEqual(mark);
  }
  const fixed = { ...target, quality: 4, mvpOrigin: 'fixed' as const };
  const next = { ...ctx, stash: { ...stash, inventory: [fixed] } };
  expect(graftImprint(next, fixed, mark, -1)).toBeUndefined();
  const result = graftImprint(next, fixed, mark, 0)!;
  expect(result.inventory[0]?.mvpOrigin).toBe('fixed');
  expect(blacksmithDismantleDust(result.inventory[0]!)).toBe(0);
});

it('第二枚印記只可重寫原嫁接欄，不能增加第二條', () => {
  const ctx = workshop();
  const stash = extractImprints(ctx, ctx.stash.inventory[0]!)!;
  const first = graftImprint({ ...ctx, stash }, stash.inventory[0]!, stash.imprints![0]!, 0)!;
  const gear = first.inventory[0]!;
  const mark = first.imprints![0]!;
  const current = { ...ctx, stash: first };
  expect(graftImprint(current, gear, mark, 1)).toBeUndefined();
  const result = graftImprint(current, gear, mark, 0)!;
  expect(result.imprints).toEqual([]);
  expect(result.inventory).toMatchObject([{
    baseProgress: { fp: 0 }, affixes: [{ stat: 'int', tier: 7, graft: 'boss:1' }, target.affixes![1]],
  }]);
});

it('單崇高只發一枚，普通詞綴不發印記', () => {
  const ctx = workshop({ ...source, affixes: [target.affixes![0]!, source.affixes![1]!] });
  const gear = ctx.stash.inventory[0]!;
  expect(extractImprints(ctx, gear)?.imprints?.map(mark => mark.id)).toEqual(['boss:1']);
});

it.each([['more_magic', 0.2], ['extraEcho', 1]] as const)('崇高專屬 %s 只接受合法階級，萃取與嫁接保留數值', (stat, value) => {
  const ctx = workshop({ ...source, affixes: [{ stat, value, tier: 7 }] });
  const stash = extractImprints(ctx, ctx.stash.inventory[0])!;
  expect(isAccountStashV1(stash)).toBe(true);
  const result = graftImprint({ ...ctx, stash }, stash.inventory[0], stash.imprints![0], 0)!;
  expect(result.inventory[0].affixes?.[0]).toMatchObject({ stat, value, tier: 7 });
  const invalid = workshop({ ...source, affixes: [{ stat, value, tier: 6 }] });
  expect(previewImprints(invalid, invalid.stash.inventory[0])).toEqual([]);
});
