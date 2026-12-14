import { describe, expect, it } from 'vitest';

import { scoreCardSlots } from '../../cards/card.rules';
import { CARD_CATALOG } from '../../cards/cards.catalog';
import { initialStats } from '../../characters/character-growth.rules';
import { createCharacter } from '../../characters/character.rules';
import { EQUIPMENT_CATALOG } from '../equipment.catalog';
import { isTwoHandedWeapon } from '../equipment.rules';
import { scoreItemIntrinsic } from '../gearscore.rules';
import {
  clearNewEquipmentFlags, computeDerivedCombatStats, equipGearItem, hasNewEquipmentForCharacter,
  sellGearItem, stripAllEquippedGear, unequipGearSlot, characterForgePreview, convertCharacterGear,
} from './character-gear.rules';
import { canJobEquipItem } from './job-equipment';
import { computeCharacterGearScore } from '../stats/gear-score';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { WeaponType } from '../../items/item-identifiers';
import { scoreJewelSlots } from '../../jewels/jewel.rules';
import { JEWEL_TWO_HANDED_MULTIPLIER } from '../../jewels/jewels.catalog';
import { evaluateStageUnlockById, getStageById } from '../../stages/stage.rules';

/** 建立固定角色資料，讓測試只改變本案關心的欄位。 */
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
  it('C4 Gearscore 雙手武器以 1.6 倍補償本體和卡片，忽略寶石分數', () => {
    const job = 'swordsman';
    const weapon = Object.values(EQUIPMENT_CATALOG).find((def) => isTwoHandedWeapon(def) && canJobEquipItem(job, def.id))!;
    const card = Object.values(CARD_CATALOG).find(({ id, compound }) => compound === 'weapon' && scoreCardSlots([id], job) > 0)!;
    const gear = { uid: 'two-handed', itemId: weapon.id, tier: 3, quality: 4, cards: [card.id], jewels: ['g.str.4'] } as const;
    const stash = normalizeAccountStash({ inventory: [gear] });
    const base = scoreItemIntrinsic(gear, job);
    const cards = scoreCardSlots(gear.cards, job);
    const jewels = scoreJewelSlots(gear.jewels, job, JEWEL_TWO_HANDED_MULTIPLIER);
    expect(cards).toBeGreaterThan(0);
    expect(jewels).toBeGreaterThan(0);
    expect(computeCharacterGearScore({ ...makeChar(), equipped: { weapon: gear.uid } }, stash)).toBe(Math.round((base + cards) * 1.6));
  });
  it('角色面板將一般減傷與物理防禦分開乘算', () => {
    const char = { ...makeChar(), equipped: { armor: 'dr-test' } };
    const stash = normalizeAccountStash({ inventory: [{ uid: 'dr-test', itemId: 2357, cards: [],
      affixes: [{ stat: 'damageReduction', value: 0.1 }] }] });
    const { def, damageReductionPct } = computeDerivedCombatStats(char, stash);
    expect(def).toBeGreaterThan(0);
    expect(damageReductionPct).toBe(Math.round((1 - 0.9 * 100 / (100 + def)) * 1000) / 10);
  });

  it('C7 衍生屬性的一般減傷最高 60%、Flee 最高 50%、MaxHP 最低 30', () => {
    const char = { ...makeChar(), equipped: { armor: 'cap-test' } };
    const stash = normalizeAccountStash({ inventory: [{ uid: 'cap-test', itemId: 2357, cards: [], affixes: [
      { stat: 'damageReduction', value: 1 }, { stat: 'flee', value: 1 }, { stat: 'hp', value: -1000 },
    ] }] });
    expect(computeDerivedCombatStats(char, stash)).toMatchObject({
      generalReductionPct: 60, fleePct: 50, maxHp: 30,
    });
  });

  it('C12 狀態分頁與戰鬥一致：Legacy Marina 依新素質換算舊存檔裝備', () => {
    const char = {
      ...createCharacter(
        { name: 'Legacy Marina', slot: 0, job: 'swordsman', look: { gender: 'f', hair: 1, hairColor: 0, cloth: 0 }, stats: initialStats() },
        { id: 'x07gn100mxawa510', createdAt: 1000, characters: [] },
      ),
      equipped: { weapon: 'wave32-legacy-sword', armor: 'm9owhnt6mxawa511', shield: 'fdlnmkhsmxawa511' },
      talents: { 'swordsman.0.tempered': 2 },
    };
    const stash = normalizeAccountStash({ inventory: [
      { uid: 'wave32-legacy-sword', itemId: 1104, quality: 2, tier: 1, refine: 3, cards: [null, null], affixes: [{ stat: 'str', value: 3 }] },
      { uid: 'm9owhnt6mxawa511', itemId: 2301, cards: [] },
      { uid: 'fdlnmkhsmxawa511', itemId: 2101, cards: [] },
    ] });
    const derived = computeDerivedCombatStats(char, stash);
    expect(derived.maxHp).toBe(131);
    expect(derived.atk).toBe(44);
    expect(derived.powerMelee).toBeCloseTo(1.36, 2);
    expect(computeCharacterGearScore(char, stash, true)).toBe(63);
    expect(computeCharacterGearScore(char, stash)).toBe(25);
  });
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
    expect(derived.generalReductionPct).toBeLessThanOrEqual(60);
    expect(derived.fleePct).toBeLessThanOrEqual(50);
  });

  it('穿戴雙手武器自動卸除盾牌，並封鎖他角已裝備道具', () => {
    const twoHand = Object.values(EQUIPMENT_CATALOG).find(
      (d) => d.wtype === WeaponType.TwoHandSword && canJobEquipItem('swordsman', d.id),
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

    // 持有雙手武器時裝備盾牌會卸除雙手武器（對齊原作 X5），不可同時共存
    const wearShield = equipGearItem(eq.character, stash, 'sh1', 'shield');
    expect(wearShield.ok).toBe(true);
    expect(wearShield.character.equipped['shield']).toBe('sh1');
    expect(wearShield.character.equipped['weapon']).toBeUndefined();

    // 飾品雙格（acc1 / acc2）不可重複裝備同一 uid（移至目標格並清除原格）
    const accDef = Object.values(EQUIPMENT_CATALOG).find(
      (d) => d.slot === 'acc' && canJobEquipItem('swordsman', d.id),
    )!;
    const accStash = normalizeAccountStash({
      inventory: [
        { uid: 'acc-a', itemId: accDef.id, quality: 1, cards: [] },
        { uid: 'acc-b', itemId: accDef.id, quality: 1, cards: [] },
      ],
    });
    const r1 = equipGearItem(makeChar(), accStash, 'acc-a', 'acc1');
    expect(r1.character.equipped).toEqual({ acc1: 'acc-a' });
    const r2 = equipGearItem(r1.character, accStash, 'acc-a', 'acc2');
    expect(r2.character.equipped).toEqual({ acc2: 'acc-a' });
    expect(Object.values(r2.character.equipped).filter((u) => u === 'acc-a')).toHaveLength(1);
    const r3 = equipGearItem(r2.character, accStash, 'acc-b', 'acc1');
    expect(r3.character.equipped).toEqual({ acc1: 'acc-b', acc2: 'acc-a' });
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

it('舊裝備轉換取消或預覽過期時保留庫存，確認才更新分數和入場門檻', () => {
  const gear = {
    uid: 'legacy-shield', itemId: 2104, refine: 10, quality: 2, tier: 3, cards: [null, 4001], jewels: ['red-1'],
    affixes: [{stat: 'str', value: 3}, {stat: 'dex', value: 3}],
  };
  const character = { ...makeChar(), equipped: { shield: gear.uid } };
  const stash = normalizeAccountStash({ inventory: [gear] });
  const before = computeCharacterGearScore(character, stash);
  expect(characterForgePreview(gear)?.quality).toBe(2);
  expect(computeCharacterGearScore(character, stash)).toBe(before);
  expect(convertCharacterGear(character, stash, { ...gear, refine: 9 }, new Set([0, 1]))).toBeUndefined();
  const converted = convertCharacterGear(character, stash, gear, new Set([0, 1]), () => 0.5)!;
  expect(converted.stash.inventory[0]).toMatchObject({ uid: gear.uid, refine: 10, quality: 2 });
  expect(computeCharacterGearScore(converted.character, converted.stash)).not.toBe(before);
  expect(converted.character.forgeStageEligibility?.length).toBeGreaterThan(0);
  expect(stash.inventory).toEqual([gear]);
});

it('轉換降低實際裝備分數時，保留原先達成的分數門檻與頭目前置', () => {
  const gear = {
    uid: 'legacy-buckler', itemId: 2104, tier: 3, quality: 0, refine: 0, cards: [],
    affixes: [{ stat: 'str', value: 12 }, { stat: 'dex', value: 12 }],
  };
  const weapon = { uid: 'weapon', itemId: 1104, tier: 2, quality: 1, cards: [] };
  const character = {
    ...makeChar(), equipped: { shield: gear.uid, weapon: weapon.uid }, mvpsDefeated: [getStageById('sewer')!.mvp.id],
  };
  const stash = normalizeAccountStash({ inventory: [gear, weapon] });
  const before = computeCharacterGearScore(character, stash);
  expect(before).toBe(55);
  expect(evaluateStageUnlockById({ ...character, gearScore: before }, 'sunken')?.unlocked).toBe(true);

  const converted = convertCharacterGear(character, stash, gear, new Set([0]), () => 0.5)!;
  const after = computeCharacterGearScore(converted.character, converted.stash);
  expect(after).toBe(53);
  const progress = { ...converted.character, gearScore: after };
  expect(evaluateStageUnlockById(progress, 'sunken')).toMatchObject({ gsOk: true, unlocked: true });
  expect(evaluateStageUnlockById({ ...progress, mvpsDefeated: [] }, 'sunken')).toMatchObject({
    gsOk: true, mvpOk: false, unlocked: false,
  });
  expect(evaluateStageUnlockById(progress, 'byalan')?.gsOk).toBe(false);
});
