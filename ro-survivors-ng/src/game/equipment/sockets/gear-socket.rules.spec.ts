import { describe, expect, it } from 'vitest';

import { canCardFitGearSlot } from '../../cards/card.rules';
import { CARD_CATALOG } from '../../cards/cards.catalog';
import { ForgeSocketKind, forgeSocketLimit } from '../forge-sockets.rules';
import { ForgeQuality } from '../forge.constants';
import { rollForgePilot } from '../forge.rules';
import {
  insertForgeSocket, isJewelSocketableGear, removeForgeSockets, socketOrRemoveJewelOnGear,
} from './gear-socket.rules';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { GearSlotKind } from '../../items/item-identifiers';
import { JobId } from '../../jobs/job.constants';

describe('新制鑲嵌', () => {
  /** 用完成選詞的史詩圓盾覆蓋三類孔。 */
  const gear = rollForgePilot({
    uid: 'shield', itemId: 2104, quality: ForgeQuality.Epic, cards: [null],
    jewels: [null], runes: ['poringGel', null],
  }, () => 0)!;
  const character = { id: 'test', job: JobId.Mage };
  const card = Object.values(CARD_CATALOG).find((entry) => canCardFitGearSlot(entry, GearSlotKind.Shield))!;
  const wrongCard = Object.values(CARD_CATALOG).find((entry) => !canCardFitGearSlot(entry, GearSlotKind.Shield))!;
  const cardHole = { kind: ForgeSocketKind.Card, index: 0 };
  const jewelHole = { kind: ForgeSocketKind.Jewel, index: 0 };
  const ruby = 'r.firebolt.2';
  const stock = normalizeAccountStash({
    inventory: [gear], cards: { [card.id]: 1, [wrongCard.id]: 1 },
    jewels: { [ruby]: 1 }, kafra: 88,
  });

  it('用品質和部位限制孔數', () => {
    expect(forgeSocketLimit(ForgeQuality.Legendary, GearSlotKind.Weapon, ForgeSocketKind.Card)).toBe(4);
    expect(forgeSocketLimit(ForgeQuality.Legendary, GearSlotKind.Shield, ForgeSocketKind.Card)).toBe(2);
    expect(forgeSocketLimit(ForgeQuality.Artifact, GearSlotKind.HeadTop, ForgeSocketKind.Rune)).toBe(0);
    expect(forgeSocketLimit(ForgeQuality.Artifact, GearSlotKind.Garment, ForgeSocketKind.Rune)).toBe(4);
    expect(forgeSocketLimit(ForgeQuality.Uncommon, GearSlotKind.Armor, ForgeSocketKind.Jewel)).toBe(0);
  });

  it('拒絕錯誤部位、職業、未開孔和滿孔', () => {
    expect(insertForgeSocket(stock, gear, cardHole, wrongCard.id, character)).toBeUndefined();
    expect(insertForgeSocket(stock, gear, jewelHole, ruby, { ...character, job: JobId.Archer })).toBeUndefined();
    expect(insertForgeSocket(stock, gear, { ...cardHole, index: 1 }, card.id, character)).toBeUndefined();
    const set = insertForgeSocket(stock, gear, cardHole, card.id, character)!;
    expect(set.cards[card.id]).toBeUndefined();
    expect(set.inventory[0]!.cards).toEqual([card.id]);
    expect(insertForgeSocket(set, set.inventory[0]!, cardHole, card.id, character)).toBeUndefined();
  });

  it('一次扣費並將卡片與符文退回各自的庫存', () => {
    const cardSet = insertForgeSocket(stock, gear, cardHole, card.id, character)!;
    expect(insertForgeSocket(cardSet, cardSet.inventory[0]!, jewelHole, ruby, character)).toBeUndefined();
    const installed = cardSet.inventory[0]!;
    const selection = [
      { ...cardHole, value: card.id },
      { kind: ForgeSocketKind.Rune, index: 0, value: 'poringGel' },
    ];
    expect(removeForgeSockets({ ...cardSet, kafra: 49 }, installed, selection, character.id)).toBeUndefined();
    expect(removeForgeSockets(cardSet, installed, [...selection, selection[0]!], character.id)).toBeUndefined();
    const removed = removeForgeSockets(cardSet, installed, selection, character.id)!;
    expect(removed).toMatchObject({ kafra: 38, cards: { [card.id]: 1 }, jewels: { [ruby]: 1 }, runes: { poringGel: 1 } });
    expect(removed.inventory[0]).toMatchObject({ cards: [null], jewels: [null], runes: [null, null] });
    expect(installed).toMatchObject({ cards: [card.id], jewels: [null], runes: ['poringGel', null] });
  });
});

it('舊裝備也無法開寶石孔或消耗庫存', () => {
  expect(isJewelSocketableGear({ uid: 't2', itemId: 1104, tier: 2, quality: 4, cards: [] })).toBe(false);
  expect(isJewelSocketableGear({ uid: 't3', itemId: 1104, tier: 3, quality: 3, cards: [] })).toBe(false);

  const stash = normalizeAccountStash({
    inventory: [{ uid: 't3', itemId: 1104, tier: 3, quality: 5, cards: [] }],
    jewels: { 'g.str.2': 1, 'r.bash.3': 1 },
  });

  const result = socketOrRemoveJewelOnGear(stash, 't3', 0, 'g.str.2');
  expect(result.ok).toBe(false);
  expect(result.stash).toBe(stash);
});
