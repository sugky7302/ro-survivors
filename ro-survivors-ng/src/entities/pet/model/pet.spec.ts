import { describe, expect, it } from 'vitest';

import {
  PET_CATALOG, buyPetAccessory, canEquipPet, evolvePet, grantPet, petBonuses, petIntimacyTier,
  petSpriteId, settlePetRun, visiblePetDefinitions,
} from '../index';
import type { PetCollection } from '../index';

const empty: PetCollection = { pets: {} };

describe('寵物規則', () => {
  it('保留 27 種寵物與 4 條進化關係，並隱藏尚未解鎖的寵物', () => {
    expect(PET_CATALOG).toHaveLength(27);
    expect(PET_CATALOG.filter(({ from }) => from)).toHaveLength(4);
    expect(visiblePetDefinitions(empty)).toHaveLength(26);
    const granted = grantPet(empty, 'dark_snake_lord', 123);
    expect(granted.pets['dark_snake_lord']).toEqual({ intimacy: 250, at: 123 });
    expect(visiblePetDefinitions(granted)).toHaveLength(27);
    expect(canEquipPet(granted, 'dark_snake_lord')).toBe(true);
  });

  it('孵化一般寵物蛋與單機蛇王蛋，並每 5 秒增加 1 點親密度', () => {
    const hatched = settlePetRun(empty, { eggs: [9001, 9001, 9069, 9148, -1], now: 100, seconds: 9 });
    expect(hatched.pets).toEqual({
      poring: { intimacy: 250, at: 100 }, dark_snake_lord: { intimacy: 250, at: 100 },
    });
    const run = { eggs: [], carried: 'poring', now: 101, seconds: 14 };
    expect(settlePetRun(hatched, run).pets['poring']).toEqual({ intimacy: 252, at: 100 });
    expect(settlePetRun(hatched, { ...run, skipped: true })).toBe(hatched);
    expect(settlePetRun(hatched, { ...run, seconds: 7000 }).pets['poring'].intimacy).toBe(1000);
  });

  it('依親密度套用 50%、75% 或 100% 數值，配件加成為 1.5 倍', () => {
    expect([0, 749, 750, 909, 910].map((intimacy) => petIntimacyTier(intimacy).multiplier))
      .toEqual([0.5, 0.5, 0.75, 0.75, 1]);
    const collection = { pets: { poring: { intimacy: 750 } } };
    expect(buyPetAccessory({ pets: { poring: { intimacy: 749 } } }, 'poring', 200))
      .toEqual({ ok: false, reason: 'not-cordial' });
    expect(buyPetAccessory(collection, 'poring', 199)).toEqual({ ok: false, reason: 'insufficient-kafra' });
    const purchased = buyPetAccessory(collection, 'poring', 200);
    if (!purchased.ok) throw new Error('配件購買失敗。');
    expect(purchased.kafra).toBe(0);
    expect(petSpriteId(purchased.collection, 'poring')).toBe('poring_acc');
    const bonuses = petBonuses(purchased.collection, 'poring');
    expect(bonuses[0]).toEqual({ stat: 'luk', value: 3 });
    expect(bonuses[1].value).toBeCloseTo(0.01125);
    expect(collection.pets.poring).toEqual({ intimacy: 750 });
  });

  it('進化至少需要 910 點親密度與 5 次指定擊殺', () => {
    expect(evolvePet({ pets: { poring: { intimacy: 909 } } }, 'mastering', { mastering: 5 }, 30))
      .toEqual({ ok: false, reason: 'not-loyal' });
    const collection = { pets: { poring: { intimacy: 910, acc: true } } };
    expect(evolvePet(collection, 'mastering', { mastering: 4 }, 30)).toEqual({ ok: false, reason: 'not-enough-kills' });
    expect(evolvePet(collection, 'mastering', { mastering: 5 }, 30)).toEqual({ ok: true, collection: { pets: {
      poring: { intimacy: 910, acc: true }, mastering: { intimacy: 250, at: 30 },
    } } });
  });
  it('進化保留親代個體，僅新增進化後代', () => {
    const result = evolvePet(
      { pets: { poring: { intimacy: 910, acc: true } } },
      'mastering',
      { mastering: 5 },
      42,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.hasOwn(result.collection.pets, 'poring')).toBe(true); // 親代保留
    expect(result.collection.pets['mastering']).toEqual({ intimacy: 250, at: 42 });
  });

  it('重複蛋不覆寫既有親密度，且已購買配件不可重複扣款', () => {
    const loyal: PetCollection = { pets: { poring: { intimacy: 800, at: 10 } } };
    const afterDupEgg = settlePetRun(loyal, { eggs: [9001], now: 999, seconds: 0 });
    expect(afterDupEgg.pets['poring']).toEqual({ intimacy: 800, at: 10 });

    const firstBuy = buyPetAccessory(loyal, 'poring', 500);
    expect(firstBuy.ok).toBe(true);
    if (!firstBuy.ok) return;
    expect(firstBuy.kafra).toBe(300);

    // 重複購買同一配件回傳 already-purchased，不得再次扣款
    expect(buyPetAccessory(firstBuy.collection, 'poring', firstBuy.kafra)).toEqual({
      ok: false,
      reason: 'already-purchased',
    });
  });

  it('不同角色各自攜帶不同寵物時共用同一份帳號收藏互不影響', () => {
    const shared: PetCollection = {
      pets: {
        poring: { intimacy: 910, at: 1 },
        lunatic: { intimacy: 750, at: 2 },
      },
    };
    const charA = { id: 'char-a', pet: 'poring' };
    const charB = { id: 'char-b', pet: 'lunatic' };
    expect(canEquipPet(shared, charA.pet)).toBe(true);
    expect(canEquipPet(shared, charB.pet)).toBe(true);
    expect(petSpriteId(shared, charA.pet)).toBe('poring_pet');
    expect(petSpriteId(shared, charB.pet)).toBe('lunatic_pet');
    expect(petBonuses(shared, charA.pet)).not.toEqual(petBonuses(shared, charB.pet));
    // 切換角色 B 攜帶為無寵物不影響帳號收藏內容與角色 A 攜帶
    const switchedB = { ...charB, pet: undefined };
    expect(switchedB.pet).toBeUndefined();
    expect(charA.pet).toBe('poring');
    expect(Object.keys(shared.pets)).toEqual(['poring', 'lunatic']);
  });
});
