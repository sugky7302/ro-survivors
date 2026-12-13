import { describe, expect, it } from 'vitest';
import { mergeUpgradeHistory } from './progression/upgrade-text';

describe('mergeUpgradeHistory', () => {
  it('同一種加成加總成一筆，依第一次出現的順序排列', () => {
    const merged = mergeUpgradeHistory([
      { aspect: 'dmg', rarity: 1, amount: 0.2 },
      { aspect: 'targets', rarity: 0, amount: 1 },
      { aspect: 'cd', rarity: 0, amount: 8 },
      { aspect: 'targets', rarity: 0, amount: 1 },
      { aspect: 'targets', rarity: 1, amount: 2 },
      { aspect: 'cd', rarity: 0, amount: 6 },
      { aspect: 'cd', rarity: 0, amount: 6 },
      { aspect: 'dmg', rarity: 0, amount: 0.1 },
    ]);
    expect(merged.map(({ aspect, amount }) => [aspect, Number(amount.toFixed(4))])).toEqual([
      ['dmg', 0.3], ['targets', 4], ['cd', 20],
    ]);
  });

  it('特殊效果類強化不加總，只去除相同文字', () => {
    const merged = mergeUpgradeHistory([
      { aspect: 'effect', amount: 0, effect: 'Congela' },
      { aspect: 'effect', amount: 0, effect: 'Congela' },
      { aspect: 'effect', amount: 0, effect: 'Quema' },
    ]);
    expect(merged.map((entry) => entry.effect)).toEqual(['Congela', 'Quema']);
  });
});
