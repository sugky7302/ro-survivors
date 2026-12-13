import { expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../../characters/character.rules';
import { initialStats } from '../../characters/character-growth.rules';
import { captureStageGearAccess, mergeStageGearAccess } from './stage-gear-access';
import { normalizeAccountStash } from '../../inventory/account-stash';

it('舊入場資格只遷移一次，合併時優先保留另一分頁的新資料', () => {
  const character = createCharacter({
    name: 'Knight', slot: 0, job: 'swordsman', look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'hero', createdAt: 1, characters: [] });
  const roster = [{ ...character, legacyStageGearAccess: undefined }];
  const stash = normalizeAccountStash();
  const { captured, updated } = captureStageGearAccess(roster, stash);
  expect(captured.has('hero')).toBe(true);
  expect(captureStageGearAccess(updated, stash).updated).toBe(updated);
  const latest = [{ ...character, name: 'Other', legacyStageGearAccess: ['sunken'] }];
  expect(mergeStageGearAccess(latest, captured)).toBe(latest);
  expect(mergeStageGearAccess([{ ...character, name: 'Other', legacyStageGearAccess: undefined }], captured)[0].name).toBe('Other');
});
