import { describe, expect, it } from 'vitest';
import { readAccountStash } from '@entities/account-stash';
import { ACHIEVEMENT_STORAGE_KEY, normalizeAchievements, type AchievementProgress } from '@entities/achievement';
import { isCharacterRosterV1, normalizeCharacter } from '@entities/character';
import { COSMETICS_STORAGE_KEY, parseCosmeticCollection, wornCosmetics } from '@entities/cosmetics';
import { createSaveV1, readProgressEntries, SAVE_CHARACTERS_KEY, serializeSaveV1 } from '@entities/save-game';
import type { StoragePort } from '@shared/lib/storage';
import angularExport from '../test-data/angular-browser-export.json';
import originalExport from '../test-data/original-browser-export.json';
import { readTransferSave, transferBackup } from './transfer-save';

function memory(): StoragePort {
  const records = new Map<string, string>();
  return {
    keys: () => [...records.keys()],
    read: (key) => records.get(key) ?? null,
    write: (key, value) => { records.set(key, value); },
    remove: (key) => { records.delete(key); },
  };
}

function importExport(archive: unknown) {
  const storage = memory();
  const parsed = readTransferSave(JSON.stringify(archive));
  transferBackup(storage, parsed, new Date(parsed.exportedAt), () => undefined);

  const roster: unknown = JSON.parse(storage.read(SAVE_CHARACTERS_KEY) ?? 'null');
  if (!isCharacterRosterV1(roster)) throw new Error('瀏覽器存檔沒有有效角色');
  const characters = roster.map(normalizeCharacter);
  const stash = readAccountStash(storage, roster);
  const achievements = normalizeAchievements(
    JSON.parse(storage.read(ACHIEVEMENT_STORAGE_KEY) ?? '{}') as Partial<AchievementProgress>,
    characters,
  );
  const cosmetics = parseCosmeticCollection(JSON.parse(storage.read(COSMETICS_STORAGE_KEY) ?? 'null'));
  return { parsed, storage, characters, stash, achievements, cosmetics };
}

describe('瀏覽器實際匯出的 v1 存檔', () => {
  it('原作存檔匯入新版後保留角色、裝備倉庫、卡片、天賦、成就、外觀與實際戰鬥進度', () => {
    const { characters, stash, achievements, cosmetics } = importExport(originalExport);
    const hero = characters.find((character) => character.name === 'Legacy Marina');
    expect(hero).toMatchObject({
      job: 'swordsman', level: 2, jobLevel: 3,
      look: { gender: 'f', hair: 2, hairColor: 0, cloth: 0 },
      record: { bestTime: 60, totalKills: 36, runs: 1 },
      equipped: { weapon: 'wave32-legacy-sword' }, talents: { 'swordsman.0.tempered': 2 },
    });
    expect(stash).toMatchObject({ kafra: 256, materials: { 985: 4 }, cards: { 4001: 2 } });
    expect(stash.inventory).toContainEqual(expect.objectContaining({
      uid: hero!.equipped['weapon'], itemId: 1104, refine: 3, cards: [null, null],
    }));
    expect(achievements).toMatchObject({ totalKills: 36, kills: { poring: 33 } });
    expect(cosmetics.owned).toContain(2220);
    expect(wornCosmetics(cosmetics, hero!.id)).toEqual({ head_top: 2220 });

  });

  it('新版重匯出可重現原作已成功匯入的瀏覽器封包', () => {
    const { parsed, storage, characters, stash, achievements, cosmetics } = importExport(angularExport);
    const hero = characters.find((character) => character.name === 'Nova Cobalt');
    expect(hero).toMatchObject({
      job: 'mage', level: 18, jobLevel: 14,
      look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
      equipped: { head_top: 'wave32-angular-gear' }, talents: { 'mage.0.firebolt_dmg': 1 },
    });
    expect(characters.map(({ name }) => name)).toContain('Legacy Marina');
    expect(stash).toMatchObject({ kafra: 402, materials: { 984: 6, 985: 4 }, cards: { 4001: 2, 4002: 3 } });
    expect(stash.inventory).toContainEqual(expect.objectContaining({
      uid: hero!.equipped['head_top'], itemId: 2220, refine: 2, cards: [null],
    }));
    expect(achievements).toMatchObject({ totalKills: 88, kills: { poring: 33, lunatic: 55 } });
    expect(cosmetics.owned).toContain(2207);
    expect(wornCosmetics(cosmetics, hero!.id)).toEqual({ head_top: 2207 });

    const recreated = createSaveV1(readProgressEntries(storage), new Date(parsed.exportedAt));
    expect(JSON.parse(serializeSaveV1(recreated))).toEqual(angularExport);
  });
});
