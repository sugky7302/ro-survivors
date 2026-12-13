export { ProgressReplacementError, readProgressEntries, replaceProgressEntries } from '@web/adapters/save-game';
export { isProgressKey } from './model/progress-keys';
export type { ProgressEntries, ProgressKey } from './model/progress-keys';
export { progressRevision } from '@web/adapters/save-game';
export {
  MAX_SAVE_BYTES, SAVE_CHARACTERS_KEY, createSaveV1, isSaveRecord, parseSaveV1, saveV1Entries, saveV1Filename,
  serializeSaveV1,
} from './model/save-v1';
export type { SaveV1, SaveValidators } from './model/save-v1';
export { patchProgressValues, readProgressValue } from '@web/adapters/save-game';
export { createStandaloneSave, parseStandaloneSave } from './model/save-standalone';
export type { GameSave, StandaloneSave } from './model/save-standalone';
