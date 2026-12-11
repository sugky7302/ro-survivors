import { describe, expect, it } from 'vitest';
import { loadPickerHand, migrateUpgradeEntry } from './run-picker-snapshot';

describe('v1 手牌顯示資料', () => {
  it('讀取時轉換原文標籤和西語數字範本，保留快照內容', () => {
    const before = {
      source: 'level',
      choices: [{
        id: 'up:damage', kind: 'upgrade_skill', targetId: 'firebolt', rarity: 2, icon: 'firebolt',
        titleKey: 'Fire Bolt', descriptionKey: '+2,5% de daño',
        amount: 0.025, badgeKey: 'Mejora',
      }],
    };
    const after = loadPickerHand({ level: [], angular: before });
    expect(after?.choices[0]).toMatchObject({
      id: 'up:damage', targetId: 'firebolt', rarity: 2, amount: 0.025,
      titleKey: 'skill.firebolt.name',
      descriptionKey: expect.stringMatching(/^battle\.dataLabel\./),
      descriptionArgs: { 0: 2.5 },
      badgeKey: expect.stringMatching(/^skill\.picker\./),
    });
    expect(before.choices[0].titleKey).toBe('Fire Bolt');
    expect(before.choices[0].descriptionKey).toBe('+2,5% de daño');
    expect(loadPickerHand({ level: [], angular: after })?.choices).toEqual(after?.choices);
  });

  it('原作手牌依既有流程重擲，已知強化文字換成 key', () => {
    expect(loadPickerHand({ chest: ['p_dmg'], cost: 30 })).toBeNull();
    expect(migrateUpgradeEntry({ aspect: 'effect', amount: 0, rarity: 2, effect: 'Efecto más fuerte' })).toMatchObject({
      effect: 'skill.picker.strongerEffect', amount: 0, rarity: 2,
    });
  });
});
