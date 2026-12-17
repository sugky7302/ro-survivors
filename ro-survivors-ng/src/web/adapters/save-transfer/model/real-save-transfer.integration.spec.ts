import { describe, expect, it } from 'vitest';
import { getRemainingTalentPoints } from '@game/skills';
import { readAccountStash } from '@web/adapters/account-stash';
import {
  ACHIEVEMENT_STORAGE_KEY, normalizeAchievements, type AchievementProgress, COSMETICS_STORAGE_KEY,
  parseCosmeticCollection, wornCosmetics,
} from '@game/inventory';
import { isCharacterRosterV1, normalizeCharacter } from '@game/characters';
import { SETTINGS_KEY, normalizePreferences } from '@web/adapters/player-settings';
import { createSaveV1, SAVE_CHARACTERS_KEY, serializeSaveV1 } from '@game';
import { readProgressEntries } from '@web/adapters/save-game';
import type { StoragePort } from '@web/adapters/storage';
import angularExport from '../test-data/angular-browser-export.json';
import originalExport from '../test-data/original-browser-export.json';
import { readTransferSave, transferBackup } from '../index';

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
  it('原作存檔匯入時退回已移除天賦的點數，保留裝備、卡片、成就、外觀與戰鬥進度', () => {
    const { characters, stash, achievements, cosmetics } = importExport(originalExport);
    const hero = characters.find((character) => character.name === 'Legacy Marina');
    expect(hero).toMatchObject({
      job: 'swordsman', level: 2, jobLevel: 3,
      look: { gender: 'f', hair: 2, hairColor: 0, cloth: 0 },
      record: { bestTime: 60, totalKills: 36, runs: 1 },
      equipped: { weapon: 'wave32-legacy-sword' },
    });
    expect(hero!.talents).toEqual({});
    expect(getRemainingTalentPoints('swordsman', hero!.jobLevel, hero!.talents)).toBe(3);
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
      equipped: { head_top: 'wave32-angular-gear' },
    });
    expect(hero!.talents).toEqual({});
    expect(getRemainingTalentPoints('mage', hero!.jobLevel, hero!.talents)).toBe(14);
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

  it('設定含 expandedContent 且帳號持有擴充卡片時，匯出存檔仍相容原作 v1 驗證，匯入保留本機設定且舊存檔預設開啟', () => {
    const { parsed, storage } = importExport(originalExport);

    // 寫入含 expandedContent: false 的設定，以及擴充卡片 4071 / 4126 庫存
    storage.write(SETTINGS_KEY, JSON.stringify({ lang: 'zh-TW', expandedContent: false }));
    const account = JSON.parse(storage.read('ro-survivors.account.v1')!) as Record<string, unknown>;
    const nextCards = { ...(account['cards'] as Record<string, number>), 4071: 1, 4126: 2 };
    storage.write('ro-survivors.account.v1', JSON.stringify({ ...account, cards: nextCards }));

    // 匯出為 v1 JSON：不得包含 ro-survivors:settings，且能被 v1 驗證與原作規則接受
    const exportedJson = serializeSaveV1(createSaveV1(readProgressEntries(storage), new Date(parsed.exportedAt)));
    const rawArchive = JSON.parse(exportedJson) as { format: string; version: number; data: Record<string, unknown> };
    expect(rawArchive.format).toBe('ro-survivors-save');
    expect(rawArchive.version).toBe(1);
    expect(rawArchive.data[SETTINGS_KEY]).toBeUndefined();
    const exportedAccount = rawArchive.data['ro-survivors.account.v1'] as { cards: Record<string, number> };
    expect(exportedAccount.cards['4071']).toBe(1);
    expect(exportedAccount.cards['4126']).toBe(2);
    // 原作 save-transfer.js 的 validAccount 檢核：cards 僅要求每項為非負安全整數
    expect(Object.values(exportedAccount.cards).every((n) => Number.isSafeInteger(n) && n >= 0)).toBe(true);

    // 往返匯入回新版不報錯，且保留本機 expandedContent 設定
    const reparsed = readTransferSave(exportedJson);
    transferBackup(storage, reparsed, new Date(reparsed.exportedAt), () => undefined);
    expect(normalizePreferences(JSON.parse(storage.read(SETTINGS_KEY)!)).expandedContent).toBe(false);

    // 舊設定不含 expandedContent 時，匯入原作存檔後仍視為預設開啟
    const legacyStorage = memory();
    legacyStorage.write(SETTINGS_KEY, JSON.stringify({ lang: 'es', master: 0.5 }));
    const legacyParsed = readTransferSave(JSON.stringify(originalExport));
    transferBackup(legacyStorage, legacyParsed, new Date(legacyParsed.exportedAt), () => undefined);
    expect(normalizePreferences(JSON.parse(legacyStorage.read(SETTINGS_KEY)!)).expandedContent).toBe(true);
  });
});
