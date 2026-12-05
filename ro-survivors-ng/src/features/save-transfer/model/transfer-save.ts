import { isAccountStashV1 } from '@entities/account-stash';
import { isCharacterRosterV1 } from '@entities/character';
import { isRunSnapshotV1 } from '@entities/run-session';
import {
  createSaveV1,
  parseSaveV1,
  readProgressEntries,
  saveV1Entries,
  replaceProgressEntries,
} from '@entities/save-game';
import type { SaveV1, SaveValidators } from '@entities/save-game';
import type { StoragePort } from '@shared/lib/storage';

export const gameSaveValidators: SaveValidators = {
  characters: isCharacterRosterV1,
  account: isAccountStashV1,
  run: isRunSnapshotV1,
};

export function readTransferSave(raw: string): SaveV1 {
  return parseSaveV1(raw, gameSaveValidators);
}

export function transferBackup(
  storage: StoragePort,
  save: SaveV1,
  now: Date,
  downloadBackup: (backup: SaveV1) => void,
): void {
  const backup = createSaveV1(readProgressEntries(storage), now);
  downloadBackup(backup);
  replaceProgressEntries(saveV1Entries(save), storage);
}
