import { describe, expect, it } from 'vitest';
import { ForgeQuality } from './forge.constants';
import { confirmForgeConversion, previewForgeConversion } from './forge-conversion.rules';
import { readForgeState, selectForgeAffix } from './forge.rules';

const buckler = { uid: 'old', itemId: 2104, quality: ForgeQuality.Common, cards: [] };

describe('裝備轉換', () => {
  it.each([0, 4, 7, 10, 15])('保留舊精煉 +%i 與現有品質', (level) => {
    const quality = ForgeQuality.Common;
    const old = { ...buckler, refine: level, affixes: [{ stat: 'str', value: 1 }] };
    const preview = previewForgeConversion(old, 0)!;
    expect(preview.quality).toBe(quality);
    expect(preview.level).toBe(level);
    expect(old).toEqual({ ...buckler, refine: level, affixes: [{ stat: 'str', value: 1 }] });
    let converted = confirmForgeConversion(old, preview, new Set([0]), () => 0.2)!;
    expect(converted).toMatchObject({ uid: old.uid, refine: level, quality });
    let state = readForgeState(converted);
    expect(state?.legacy).toEqual({ quality: old.quality, refine: level, cards: [], jewels: undefined, affixes: old.affixes });
    while (state?.pending) {
      const next = selectForgeAffix(converted, level, 0, state.rolls.length, () => 0.2);
      expect(next).toBeDefined();
      converted = next!;
      state = readForgeState(converted);
    }
    expect(state?.rolls).toHaveLength(preview.keepLimit);
    expect(previewForgeConversion(converted, 0)).toBeUndefined();
  });

  it('保留孔序與空孔，並逐一返還超出上限的孔位', () => {
    const old = {
      ...buckler, quality: ForgeQuality.Rare, cards: [null, 4001, 4002], jewels: [null, 'red-1', 'blue-1'],
      affixes: [{ stat: 'str', value: 1 }, { stat: 'agi', value: 1 }, { stat: 'dex', value: 1 }],
    };
    const preview = previewForgeConversion(old, 3)!;
    expect(preview).toMatchObject({ cards: [null], jewels: [null], returnedCards: [4001, 4002], returnedJewels: ['red-1','blue-1'] });
    expect(confirmForgeConversion(old, preview, new Set([0, 1, 2]), () => 0)).toBeUndefined();
    const converted = confirmForgeConversion(old, preview, new Set([0, 2]), () => 0)!;
    expect(converted).toMatchObject({ cards: [null], jewels: [null] });
    expect(readForgeState(converted)?.rolls.map((roll) => roll.stat)).toEqual(['str', 'dex']);
    expect(old.cards).toEqual([null, 4001, 4002]);
    expect(old.jewels).toEqual([null, 'red-1', 'blue-1']);
  });
});
