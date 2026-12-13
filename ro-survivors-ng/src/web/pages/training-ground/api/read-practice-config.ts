import { inject } from '@angular/core';
import {
  ACCOUNT_STASH_STORAGE_KEY, isAccountStashV1, migrateLegacyStash, normalizeAccountStash,
  COSMETICS_STORAGE_KEY, parseCosmeticCollection, wornCosmetics, PET_STORAGE_KEY, parsePetCollection,
} from '@game/inventory';
import { CharacterRepository } from '@web/adapters/character';
import { normalizeCharacter } from '@game/characters';
import { SETTINGS_KEY, normalizePreferences } from '@web/adapters/player-settings';
import { readProgressValue } from '@web/adapters/save-game';
import { LOCAL_STORAGE_PORT, readJsonRecord } from '@web/adapters/storage';
import { clonePracticeConfig, type PracticeConfig } from '@game/stages';

/** 在注入環境中讀取訓練配置。全程不觸發角色選取或舊倉庫寫回。 */
export function readPracticeConfig(requestedId: string | null): PracticeConfig | undefined {
  const characters = inject(CharacterRepository);
  const storage = inject(LOCAL_STORAGE_PORT);
  const roster = characters.read();
  const record = requestedId === null
    ? roster.find(({ id }) => id === characters.activeId()) ?? roster[0]
    : roster.find(({ id }) => id === requestedId);
  if (!record) return undefined;

  const saved = readProgressValue(storage, ACCOUNT_STASH_STORAGE_KEY);
  const stash = isAccountStashV1(saved) ? normalizeAccountStash(saved) : migrateLegacyStash(roster);
  const pets = parsePetCollection(readProgressValue(storage, PET_STORAGE_KEY));
  const cosmetics = parseCosmeticCollection(readProgressValue(storage, COSMETICS_STORAGE_KEY));
  const { expandedContent } = normalizePreferences(readJsonRecord(storage, SETTINGS_KEY) ?? {});
  return clonePracticeConfig(normalizeCharacter(record), stash, pets, wornCosmetics(cosmetics, record.id), expandedContent);
}
