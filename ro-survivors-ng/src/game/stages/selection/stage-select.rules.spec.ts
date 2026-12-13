import { describe, expect, it } from 'vitest';

import { initialStats } from '../../characters/character-growth.rules';
import { createCharacter } from '../../characters/character.rules';
import { applySkipStageStory, canSkipStageStory } from './stage-select.rules';

/** 建立固定角色資料，讓測試只改變本案關心的欄位。 */
function makeChar(id: string, name: string, stagesCleared: readonly string[] = []) {
  const c = createCharacter(
    {
      name,
      slot: id === 'c1' ? 0 : 1,
      job: 'swordsman',
      look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
      stats: initialStats(),
    },
    { id, createdAt: 1000, characters: [] },
  );
  return { ...c, stagesCleared };
}

describe('widgets/stage-select 故事跳過純規則', () => {
  it('當同帳號其他角色已完成故事時允許跳過，執行後寫入 stagesCleared', () => {
    const c1 = makeChar('c1', 'NoviceA', []);
    const c2 = makeChar('c2', 'VetB', ['sunken_story']);

    expect(canSkipStageStory('sunken_story', c1, [c2])).toBe(true);
    expect(canSkipStageStory('sunken_story', c1, [])).toBe(false);

    const updated = applySkipStageStory(c1, 'sunken_story');
    expect(updated.stagesCleared).toContain('sunken_story');
    expect(canSkipStageStory('sunken_story', updated, [c2])).toBe(false);
  });
});
