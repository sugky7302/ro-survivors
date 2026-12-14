import { insertForgeSocket, removeForgeSockets } from '../equipment/sockets/gear-socket.rules';
import { expeditionGearPreview, previewExpedition } from '../equipment/loadouts/expedition-pool';
import { describe, expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, normalizeCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { applyLoadoutPreset, captureLoadoutPreset } from '../equipment/loadouts/preset.rules';
import { normalizeAccountStash } from '../inventory/account-stash';
import { chainTrigger, equippedRuneKeys, venomModifiers } from './rune-talents';
import {
  allocateTalent, canBuyRuneTalent, deallocateTalent, getRemainingTalentPoints, getTalentPointsBudget,
  refreshRuneTalents, resetJobTalents,
} from './talent.rules';

const gear = ['a', 'b'].map(uid => ({ uid, itemId: 1601, cards: [], runes: ['obsidian_disaster'] }));
const stash = normalizeAccountStash({ inventory: gear });
const mage = createCharacter(
  { name: 'Mage', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
  { id: 'one', createdAt: 1, characters: [] },
);
const wizard = { ...normalizeCharacter({ ...mage, jobLevel: 37, promotion: 'wizard' }), jobLevel: 6,
  spec: 0, equipped: { weapon: 'a' }, talents: { 'wizard.0.s1': 1 } };
const keys = equippedRuneKeys(wizard, stash.inventory);
const bought = allocateTalent('wizard.shadow', 'wizard', 6, wizard.talents, 0, wizard, keys);
const active = { ...wizard, talents: bought.talents };

describe('角色職業預算與符文節點', () => {
  it('每級一點，轉職保留前職實際等級，兩角色及重置互不影響', () => {
    expect(getTalentPointsBudget('mage', 1)).toBe(1);
    expect(getTalentPointsBudget('wizard', 6, 'mage', wizard)).toBe(37);
    expect(getTalentPointsBudget('wizard', 6, 'wizard', wizard)).toBe(6);
    expect(bought.changed).toBe(true);
    expect(getRemainingTalentPoints('wizard', 6, active.talents)).toBe(0);
    const other = { ...wizard, id: 'two' };
    expect(getRemainingTalentPoints('wizard', 6, other.talents)).toBe(5);
    expect(resetJobTalents(active.talents, 'mage')).toEqual(active.talents);
    expect(resetJobTalents(active.talents, 'wizard')).toEqual({});
    expect(other.talents).toEqual({ 'wizard.0.s1': 1 });
  });

  it('只允許職業、前置、預算與鑰匙皆有效時全額支付', () => {
    expect(canBuyRuneTalent('wizard.shadow', 'mage', 50, wizard.talents, keys)).toBe(false);
    expect(canBuyRuneTalent('wizard.shadow', 'wizard', 6, {}, keys)).toBe(false);
    expect(canBuyRuneTalent('wizard.shadow', 'wizard', 5, wizard.talents, keys)).toBe(false);
    expect(canBuyRuneTalent('wizard.shadow', 'wizard', 6, wizard.talents, new Set())).toBe(false);
    expect(deallocateTalent('wizard.0.s1', active.talents).changed).toBe(false);
    expect(deallocateTalent('wizard.shadow', active.talents).talents).toEqual(wizard.talents);
  });

  it('更換整套預設仍具資格，僅最後一枚移除時退五點，讀回不重複退款', () => {
    const other = { ...active, equipped: { weapon: 'b' } };
    const preset = captureLoadoutPreset(other, stash);
    const loaded = applyLoadoutPreset(active, stash, preset).character;
    expect(loaded.equipped['weapon']).toBe('b');
    expect(loaded.talents).toEqual(active.talents);
    expect(refreshRuneTalents(other, gear)).toBe(other);
    const both = { ...active, equipped: { weapon: 'a', armor: 'b' } };
    expect(refreshRuneTalents(both, gear.slice(1))).toBe(both);
    const refunded = refreshRuneTalents({ ...loaded, equipped: {} }, gear);
    expect(getRemainingTalentPoints('wizard', 6, refunded.talents)).toBe(5);
    const restored = normalizeCharacter(refunded);
    expect(refreshRuneTalents(restored, gear)).toBe(restored);
    expect(preset.t['wizard.shadow']).toBe(5);
  });

  it('連攜檢查學習與加級門檻，劇毒只加速藥水期間的中毒', () => {
    const talents = { 'assassin.chain': 4, 'assassin.venom': 5 };
    expect(chainTrigger(talents, 0, 10).chance).toBe(0);
    expect(chainTrigger(talents, 4, 0).chance).toBe(0);
    expect(chainTrigger(talents, 4, 1)).toEqual({ chance: 0.15, critical: false });
    expect(chainTrigger(talents, 8, 2)).toEqual({ chance: 0.3, critical: true });
    expect(venomModifiers(talents, true, true)).toEqual({ criticalEfficiency: 0.75, tickRate: 1.5 });
    expect(venomModifiers(talents, false, true).tickRate).toBe(1);
    expect(venomModifiers(talents, true, false).tickRate).toBe(1);
  });
});

it('新基底的符文僅提供天賦資格，未投點不增戰力，拆卸退回符文與點數', () => {
  const rod = { uid: 'a', itemId: 1604, baseProgress: { tier: 2, fp: 0, branch: 'power' } as const,
    cards: [null], runes: [null] };
  const stock = normalizeAccountStash({ inventory: [rod], kafra: 100, runes: { obsidian_disaster: 1, poringGel: 1 } });
  const hole = { kind: 'rune' as const, index: 0 };
  const target = stock.inventory[0]!;
  expect(insertForgeSocket(stock, target, hole, 'poringGel', wizard)).toBeUndefined();
  const inserted = insertForgeSocket(stock, target, hole, 'obsidian_disaster', wizard)!;
  expect(previewExpedition(wizard, inserted).stats).toEqual(previewExpedition(wizard, stock).stats);
  expect(expeditionGearPreview(wizard, inserted)).toMatchObject({ shadow: 1, dark: 0 });
  expect(expeditionGearPreview(active, inserted)).toMatchObject({ shadow: 1, dark: 1 });
  const removed = removeForgeSockets(inserted, inserted.inventory[0]!,
    [{ ...hole, value: 'obsidian_disaster' }], wizard.id)!;
  expect(removed.runes).toEqual(stock.runes);
  expect(refreshRuneTalents(active, removed.inventory).talents).toEqual(wizard.talents);
  expect(expeditionGearPreview(active, removed)).toMatchObject({ shadow: 0, dark: 0 });
});
