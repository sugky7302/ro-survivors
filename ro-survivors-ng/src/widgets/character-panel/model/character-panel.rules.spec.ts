import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, initialStats } from '@entities/character';
import { EQUIPMENT_CATALOG } from '@entities/item';
import {
  canJobEquipItem,
  clearNewEquipmentFlags,
  computeCharacterGearScore,
  computeDerivedCombatStats,
  equipGearItem,
  hasNewEquipmentForCharacter,
  sellGearItem,
  stripAllEquippedGear,
  unequipGearSlot,
} from '../index';

function makeChar() {
  const created = createCharacter(
    {
      name: 'Kael',
      slot: 0,
      job: 'swordsman',
      look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
      stats: initialStats(),
    },
    { id: 'c1', createdAt: 1000, characters: [] },
  );
  return {
    ...created,
    level: 25,
    jobLevel: 20,
    stats: { ...initialStats(), str: 10, vit: 5 },
  };
}

describe('widgets/character-panel 純規則', () => {
  it('計算裝備分數與衍生實戰屬性', () => {
    const char = { ...makeChar(), equipped: { weapon: 'w1', armor: 'a1' } };
    const stash = normalizeAccountStash({
      inventory: [
        { uid: 'w1', itemId: 1104, quality: 2, tier: 1, refine: 4, cards: [4001] },
        { uid: 'a1', itemId: 2357, quality: 5, tier: 3, refine: 5, cards: [4001], jewels: ['g.str.4'] },
      ],
      cards: {},
    });

    const gs = computeCharacterGearScore(char, stash);
    expect(gs).toBeGreaterThan(0);

    const derived = computeDerivedCombatStats(char, stash);
    expect(derived.maxHp).toBeGreaterThan(130);
    expect(derived.atk).toBeGreaterThan(30);
    expect(derived.def).toBeGreaterThan(0);
    expect(derived.damageReductionPct).toBeLessThanOrEqual(60);
    expect(derived.fleePct).toBeLessThanOrEqual(50);
  });

  it('穿戴雙手武器自動卸除盾牌，並封鎖他角已裝備道具', () => {
    const twoHand = Object.values(EQUIPMENT_CATALOG).find(
      (d) => d.wtype === '양손검' && canJobEquipItem('swordsman', d.id),
    )!;
    const shield = Object.values(EQUIPMENT_CATALOG).find(
      (d) => d.slot === 'shield' && canJobEquipItem('swordsman', d.id),
    )!;

    const char = { ...makeChar(), equipped: { shield: 'sh1' } };
    const stash = normalizeAccountStash({
      inventory: [
        { uid: 'sh1', itemId: shield.id, quality: 1, cards: [] },
        { uid: 'th1', itemId: twoHand.id, quality: 2, cards: [] },
      ],
    });

    const eq = equipGearItem(char, stash, 'th1', 'weapon');
    expect(eq.ok).toBe(true);
    expect(eq.character.equipped['weapon']).toBe('th1');
    expect(eq.character.equipped['shield']).toBeUndefined();

    // 他角已裝備時拒絕穿戴
    const blocked = equipGearItem(char, stash, 'th1', 'weapon', [
      { id: 'c2', name: 'Other', equipped: { weapon: 'th1' } },
    ]);
    expect(blocked.ok).toBe(false);

    const afterUnequip = unequipGearSlot(eq.character, 'weapon');
    expect(afterUnequip.equipped['weapon']).toBeUndefined();
    expect(stripAllEquippedGear(eq.character).equipped).toEqual({});
  });

  it('販賣裝備安全退回卡片並增加卡普拉點數，且保護中道具不可賣', () => {
    const char = { ...makeChar(), equipped: { armor: 'a1' } };
    const stash = normalizeAccountStash({
      inventory: [
        { uid: 'a1', itemId: 2357, quality: 2, tier: 1, refine: 4, cards: [4001] },
        { uid: 'a2', itemId: 2357, quality: 2, safe: true, cards: [] },
      ],
      kafra: 100,
    });

    const blocked = sellGearItem(char, stash, 'a2');
    expect(blocked.ok).toBe(false);

    const sold = sellGearItem(char, stash, 'a1');
    expect(sold.ok).toBe(true);
    expect(sold.gained).toBeGreaterThan(0);
    expect(sold.stash.kafra).toBe(100 + sold.gained);
    expect(sold.stash.cards[4001]).toBe(1);
    expect(sold.character.equipped['armor']).toBeUndefined();
  });

  it('hasNewEquipmentForCharacter 與 clearNewEquipmentFlags 正常運作', () => {
    const char = makeChar();
    const stash = normalizeAccountStash({
      inventory: [{ uid: 'a1', itemId: 2357, quality: 1, isNew: true, cards: [] }],
    });
    expect(hasNewEquipmentForCharacter(char, stash)).toBe(true);
    const cleaned = clearNewEquipmentFlags(stash, char.id);
    expect(hasNewEquipmentForCharacter(char, cleaned)).toBe(false);
  });
});
