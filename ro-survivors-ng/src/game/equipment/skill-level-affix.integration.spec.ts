import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { rollDroppedGearInstance } from '../loot/loot-system';
import { gearSkillLevelTargets, readGearSkillLevelAffix } from './skill-level-affix.rules';

describe('「+技能等級」詞綴已停用', () => {
  it('任何裝備都沒有可指定的技能，也讀不到加級詞綴', () => {
    expect(gearSkillLevelTargets(1604, 4)).toEqual([]);
    expect(readGearSkillLevelAffix({
      itemId: 1604, quality: 3, affixPoolRules: 1, affixes: [{ stat: 'skillLevel', skill: 'firebolt', value: 1 }],
    })).toBeUndefined();
  });

  it('掉落的裝備不會再出現這條詞綴', () => {
    for (let seed = 0; seed < 200; seed++) {
      let state = seed + 1;
      const rng = () => (state = (state * 48271) % 2147483647) / 2147483647;
      const gear = rollDroppedGearInstance({
        uid: 'test-' + seed, itemId: 1604, quality: 4, tier: 1 as never, itemLevel: 30, affixPoolRules: 2,
        skillLevelAffixRules: 1, rng,
      });
      expect(((gear.affixes ?? []) as readonly { stat: string }[]).some(a => a.stat === 'skillLevel')).toBe(false);
    }
  });

  it('舊存檔裝備上的詞綴讀取倉庫時移除，其餘詞綴保留', () => {
    const stash = normalizeAccountStash({ inventory: [{
      uid: 'wand', itemId: 1604, quality: 3, refine: 0, cards: [], affixPoolRules: 1,
      affixes: [{ stat: 'skillLevel', skill: 'firebolt', value: 1 }, { stat: 'int', tier: 1, value: 2 }],
    }] });
    expect(stash.inventory[0]!.affixes).toEqual([{ stat: 'int', tier: 1, value: 2 }]);
  });
});
