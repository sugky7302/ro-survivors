import { expect, it, vi } from 'vitest';
import { normalizeAccountStash, type AccountStash } from '../../inventory/account-stash';
import { craftWithFp, fpOffers, type FpOffer } from './fp-craft';

const item = { uid: 'test', itemId: 1604, quality: 3, baseProgress: { tier: 1, fp: 6 }, cards: [null] } as const;
const stock = normalizeAccountStash({ inventory: [item], affixShards: { str: 6, 'skillLevel.firebolt': 5 } });

/** 將指定操作套用到唯一測試裝備，固定使用各階上界。 */
function craft(stash: AccountStash, action: FpOffer['action'], shard = 'str'): AccountStash {
  const gear = stash.inventory[0]!;
  const offer = fpOffers(stash, gear).find(q => q.action === action && q.shard === shard)!;
  return craftWithFp(stash, gear, offer, 'hero', [], () => 0.999)!;
}

it('新增、升級、洗煉各扣一點與指定碎片，不能越過 T5', () => {
  const initial = craft(stock, 'add');
  expect(initial.inventory[0]).toMatchObject({ affixes: [{ stat: 'str', tier: 1, value: 2 }], baseProgress: { fp: 5 } });
  const upgraded = craft(initial, 'upgrade');
  const base = upgraded.inventory[0]!;
  const reroll = fpOffers(upgraded, base).find(q => q.action === 'reroll')!;
  let result = craftWithFp(upgraded, base, reroll, 'hero', [], () => 0)!;
  expect(result.inventory[0]).toMatchObject({ affixes: [{ stat: 'str', tier: 2, value: 3 }], baseProgress: { fp: 3 } });
  for (let i = 0; i < 3; i++) result = craft(result, 'upgrade');
  const gear = result.inventory[0]!;
  expect(gear).toMatchObject({ affixes: [{ tier: 5, value: 12 }], baseProgress: { fp: 0 }, cards: [null] });
  expect(result.affixShards).toEqual({ 'skillLevel.firebolt': 5 });
  expect(fpOffers(result, gear).some(q => q.action === 'upgrade' || q.affix.tier > 5)).toBe(false);
  expect(stock.inventory[0]).toEqual(item);
});

it('碎片或 FP 不足、他人穿戴、過期與偽造操作都不能付款或耗用亂數', () => {
  const gear = stock.inventory[0]!;
  const offer = fpOffers(stock, gear).find(q => q.shard === 'str')!;
  const rng = vi.fn(() => 0);
  const zero = { ...item, baseProgress: { ...item.baseProgress, fp: 0 } };
  expect(craftWithFp({ ...stock, inventory: [zero] }, zero, offer, 'hero', [], rng)).toBeUndefined();
  expect(craftWithFp({ ...stock, affixShards: { int: 1 } }, gear, offer, 'hero', [], rng)).toBeUndefined();
  expect(craftWithFp(stock, gear, offer, 'hero', [{ id: 'b', equipped: { weapon: 'test' } }], rng)).toBeUndefined();
  expect(craftWithFp(stock, gear, { ...offer, shard: 'onHit' }, 'hero', [], rng)).toBeUndefined();
  expect(craftWithFp(craft(stock, 'add'), gear, offer, 'hero', [], rng)).toBeUndefined();
  expect(rng).not.toHaveBeenCalled();
});

it('「+技能等級」詞綴已停用：不再提供新增，舊裝備上的詞綴讀取倉庫時移除', () => {
  expect(fpOffers(stock, stock.inventory[0]!).some(q => q.affix.stat === 'skillLevel')).toBe(false);
  const old = normalizeAccountStash({ inventory: [{ ...item, affixes: [
    { stat: 'skillLevel', tier: 5, value: 2, skill: 'firebolt' }, { stat: 'str', tier: 1, value: 2 }] }] });
  expect(old.inventory[0]!.affixes).toEqual([{ stat: 'str', tier: 1, value: 2 }]);
});

it.each(['attackRate', 'echoRate', 'damage_fire', 'resist_dark', 'shape_melee', 'skillHealing', 'skillSummon'])(
  '新詞綴 %s 可使用同名碎片新增、升級與洗煉', shard => {
    const stash = { ...stock, affixShards: { [shard]: 3 } };
    const result = craft(craft(craft(stash, 'add', shard), 'upgrade', shard), 'reroll', shard);
    expect(result.inventory[0]).toMatchObject({ affixes: [{ stat: shard, tier: 2 }], baseProgress: { fp: 3 } });
    expect(result.affixShards).toEqual({});
  });
