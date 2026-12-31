import { normalizeCharacter } from '@game/characters';
import { DEFAULT_DIFFICULTY } from '@game/stages';
import type { StoragePort } from '@web/adapters/storage';
import { expect, it } from 'vitest';
import { battleConfig } from './battle-entry';

it('正式入口不因網址指定房間樓層而略過關卡門檻或開啟試玩', () => {
  const hero = normalizeCharacter({
    id: 'mage', name: 'Mage', slot: 0, job: 'mage', record: {},
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 },
  });
  const storage: StoragePort = { read: () => null, write: () => {}, remove: () => {}, keys: () => [] };
  const cleared = { ...hero, stagesCleared: ['prontera'] };
  /** 模擬無裝備的低等角色直接指定網址，保留正式進場驗證流程。 */
  const start = (character: typeof hero, stage: string, roomFloor: number) =>
    battleConfig(storage, [character], character, stage, DEFAULT_DIFFICULTY, false, false,
      undefined, undefined, { roomFloor });
  const field = start(hero, 'prontera', 1);
  expect(field).toBeTruthy();
  expect(field?.roomTrial).toBeUndefined();
  expect(field?.roomFloor).toBeUndefined();
  expect(start(hero, 'payon_cave', 1)).toBeNull();
  expect(start(cleared, 'payon_cave', 5)).toBeNull();
});
