import { describe, expect, it } from 'vitest';
import { CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { ACCOUNT_STASH_STORAGE_KEY, normalizeAccountStash } from '@game/inventory';
import { assignStarterGear } from '@web/adapters/account-stash';
import { createTrialStorage } from '@web/adapters/storage';
import { careerChoices, noviceOutfit, saveCareer } from './novice';

describe('初心者建角', () => {
  for (const gender of ['m', 'f'] as const) {
    it(gender + ' 的九職裝備、外觀和未配點素質與正常建角一致，重複確認不覆寫', () => {
      const novice = noviceOutfit(gender);
      const choices = careerChoices(novice.character);
      expect(new Set(choices.map(choice => choice.job)).size).toBe(9);
      for (const choice of choices) {
        const storage = createTrialStorage();
        const { id, createdAt, name } = novice.character;
        const normal = createCharacter({
          job: choice.job, name, slot: 0, stats: initialStats(), look: { ...DEFAULT_CHARACTER_LOOK, gender },
        }, { characters: [], id, createdAt: createdAt! });
        const ids = choice.stash.inventory.map(item => item.uid);
        const expected = assignStarterGear(normal, normalizeAccountStash({ expeditionVersion: 2 }), () => ids.shift()!);
        expect(choice.character).toEqual(expected.character);
        expect(choice.stash).toEqual(expected.stash);
        saveCareer(storage, choice);
        expect(() => saveCareer(storage, choice)).toThrow();
        expect(JSON.parse(storage.read(CHARACTER_STORAGE_KEY)!)).toEqual([expected.character]);
        expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!)).toEqual(expected.stash);
      }
    });
  }
});
