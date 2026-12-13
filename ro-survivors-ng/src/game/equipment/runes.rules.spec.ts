import { describe, expect, it } from 'vitest';
import { RUNES, RUNE_WORDS } from './runes.catalog';
import { FORGE_QUALITIES } from './forge.catalog';
import { ForgeQuality } from './forge.constants';
import { forgeSocketLimit, ForgeSocketKind } from './forge-sockets.rules';
import { activeRuneWord, collectRuneEffects, matchRuneWord, possibleRuneWords } from './runes.rules';
import { GearSlotKind } from './equipment.types';

/** 建立已完成選詞的測試底材。 */
function gear(uid: string, itemId: number, quality: ForgeQuality, runes: readonly (string | null)[]) {
  return {
    uid, itemId, quality, cards: [], runes,
    forge: { version: 1, startQuality: quality, failures: 0,
      rolls: ['str', 'agi', 'int', 'dex', 'luk'].slice(0, FORGE_QUALITIES[quality].random)
        .map((stat) => ({ stat, tierRoll: 0.5, valueRoll: 0.5 })) },
  };
}

const itemId = {
  [GearSlotKind.Weapon]: 1104, [GearSlotKind.Shield]: 2104, [GearSlotKind.Armor]: 2311,
  [GearSlotKind.Garment]: 2507, [GearSlotKind.Shoes]: 2418,
} as Readonly<Partial<Record<GearSlotKind, number>>>;

describe('符文與符文之語', () => {
  it('依品質與部位驗證每個配方，亂序不啟用', () => {
    expect(Object.keys(RUNES)).toHaveLength(14);
    expect(RUNE_WORDS).toHaveLength(10);
    for (const word of RUNE_WORDS) {
      for (const slot of word.slots) {
        const item = gear(word.id, itemId[slot]!, word.quality, word.runes);
        expect(matchRuneWord(item)?.id).toBe(word.id);
        expect(matchRuneWord({ ...item, runes: [...word.runes].reverse() })).toBeUndefined();
        const limit = forgeSocketLimit(word.quality, slot, ForgeSocketKind.Rune);
        expect(word.runes.length).toBeLessThanOrEqual(limit);
        const under = gear(word.id, itemId[slot]!, (word.quality - 1) as ForgeQuality, word.runes);
        expect(matchRuneWord(under)).toBeUndefined();
      }
    }
    expect(possibleRuneWords(gear('bow', 1104, ForgeQuality.Epic, ['poringGel', 'thiefBugShell']))).toEqual([]);
  });

  it('容許尾端空孔，尾端填物或拆下配方所需符文時停用', () => {
    const base = gear('shield', 2104, ForgeQuality.Legendary, ['poringGel', 'thiefBugShell', null]);
    expect(matchRuneWord(base)?.id).toBe('dawnGuard');
    expect(matchRuneWord({ ...base, runes: ['poringGel', 'thiefBugShell', 'sporeDust'] })).toBeUndefined();
    expect(matchRuneWord({ ...base, runes: ['poringGel', null, null] })).toBeUndefined();
    expect(matchRuneWord(base)?.id).toBe('dawnGuard');
  });

  it('新局的遺物可啟用星瀾。舊局要求曾達原最高品質', () => {
    const runes = RUNE_WORDS.find(({ id }) => id === 'starTide')!.runes;
    const relic = gear('sword', 1104, ForgeQuality.Artifact, runes);
    const oldRun = { legacyStarTide: true };
    expect(matchRuneWord(relic)?.id).toBe('starTide');
    expect(matchRuneWord(relic, oldRun)).toBeUndefined();
    const legacy = {
      ...relic, refine: 4, quality: 6, forge: {
        ...relic.forge,
        rolls: [...relic.forge.rolls, { stat: 'luk', tierRoll: 0.5, valueRoll: 0.5 }],
      },
    };
    expect(matchRuneWord(legacy, oldRun)?.id).toBe('starTide');
  });

  it('配裝只啟用一件，按欄位順序預設，並對跨裝備的單枚效果去重', () => {
    const sword = gear('sword', 1104, ForgeQuality.Epic, ['flameHeart', 'starCrumb']);
    const shield = gear('shield', 2104, ForgeQuality.Epic, ['poringGel', 'thiefBugShell']);
    const armor = gear('armor', 2311, ForgeQuality.Epic, ['poringGel', 'thiefBugShell']);
    const inv = [armor, shield, sword];
    const equipped = { armor: 'armor', shield: 'shield', weapon: 'sword' };
    expect(activeRuneWord(equipped, inv)?.uid).toBe('sword');
    expect(activeRuneWord(equipped, inv, { uid: null })).toBeUndefined();
    expect(activeRuneWord(equipped, inv, { uid: 'missing' })).toBeUndefined();
    const active = activeRuneWord(equipped, inv, { uid: shield.uid });
    expect(collectRuneEffects(inv, active?.word)).toMatchObject({ hp: 0.06, armor: 0.5 });
  });

  it('同一配方只加入已指派的疾風翎技能', () => {
    const weapon = gear('bow', 1104, ForgeQuality.Legendary, ['roughWind', 'archerFeather', 'lunaticFur']);
    const word = matchRuneWord(weapon);
    expect(word?.id).toBe('windFeather');
    for (const skill of ['arrow_repel', 'shuriken'] as const) {
      expect(collectRuneEffects([weapon], word, skill).skills).toContainEqual({ stat: 'skillProjectile', skill, value: 1 });
    }
    expect(collectRuneEffects([weapon], word).skills.some((effect) => effect.stat === 'skillProjectile')).toBe(false);
  });
});
