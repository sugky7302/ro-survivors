import { describe, expect, it } from 'vitest';
import {
  createSaveV1,
  SAVE_CHARACTERS_KEY,
  saveV1Filename,
  serializeSaveV1,
} from '@entities/save-game';
import type { ProgressKey } from '@entities/save-game';
import type { StoragePort } from '@shared/lib/storage';
import { createFullTransferSave, createTransferSave, previewTransferSave, readTransferSave, transferBackup } from './transfer-save';

const now = new Date('2026-12-01T06:02:03Z');
const legacyCharacter = {
  id: 'base',
  name: '諾亞',
  job: 'novice',
  slot: 4,
  look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
  record: {},
  inventory: [{ uid: 'sword', itemId: 1101, cards: [null] }],
};
const old = createSaveV1(new Map([[SAVE_CHARACTERS_KEY, JSON.stringify([legacyCharacter])]]), now);
const empty = createSaveV1(new Map(), now);

function memory(entries: Map<string, string>): StoragePort {
  return {
    keys: () => [...entries.keys()],
    read: (key) => entries.get(key) ?? null,
    write: (key, value) => {
      entries.set(key, value);
    },
    remove: (key) => {
      entries.delete(key);
    },
  };
}

describe('v1 存檔傳輸', () => {
  it('指定技能有效等級保留於單機備份，相容副本省略並列出差異', () => {
    const ordinary = { stat: 'int', value: 2 };
    const skillLevel = { stat: 'skillLevel', skill: 'lightning', value: 1 };
    const gear = { uid: 'staff', itemId: 1604, quality: 3, cards: [null], affixPoolRules: 1, affixes: [ordinary, skillLevel] };
    const accountKey = 'ro-survivors.account.v1';
    const storage = memory(new Map([[accountKey, JSON.stringify({ inventory: [gear] })]]));
    const full = createFullTransferSave(storage, now);
    expect(readTransferSave(JSON.stringify(full)).data[accountKey]).toMatchObject({ inventory: [gear] });
    const compatible = previewTransferSave(storage, now);
    expect(compatible.save.data[accountKey]).toMatchObject({ inventory: [{ ...gear, affixes: [ordinary] }] });
    expect(compatible.differences).toMatchObject([{ uid: 'staff', omittedSkillLevel: true, affixes: 1 }]);
    expect(JSON.parse(storage.read(accountKey)!)).toMatchObject({ inventory: [gear] });
  });

  it('完整備份保留試煉標記。原作 v1 省略標記並保留二轉職業', () => {
    const hero = { ...legacyCharacter, job: 'knight', promotion: 'knight', promotionTrialClaimed: true };
    const source = memory(new Map([[SAVE_CHARACTERS_KEY, JSON.stringify([hero])]]));
    const full = readTransferSave(JSON.stringify(createFullTransferSave(source, now)));
    const compatible = createTransferSave(source, now);
    expect(full.version).toBe(2);
    expect(full.data[SAVE_CHARACTERS_KEY]).toMatchObject([{ promotionTrialClaimed: true }]);
    expect(compatible.data[SAVE_CHARACTERS_KEY]).toMatchObject([{ job: 'knight', promotion: 'knight' }]);
    expect(JSON.stringify(compatible)).not.toContain('promotionTrialClaimed');

    const target = memory(new Map());
    transferBackup(target, full, now, () => undefined);
    expect(JSON.parse(target.read(SAVE_CHARACTERS_KEY)!)[0].promotionTrialClaimed).toBe(true);
    transferBackup(target, old, now, (backup) => expect(backup.version).toBe(2));
    expect(JSON.parse(target.read(SAVE_CHARACTERS_KEY)!)[0]).toMatchObject({
      id: legacyCharacter.id, job: 'novice', promotionTrialClaimed: true,
    });
  });

  it('匯入匯出會用原作名稱保存染色，並依角色擊殺補登 Shadow', () => {
    const achievementKey = 'ro-survivors.achievements.v1';
    const entries = new Map<string, string>([
      [SAVE_CHARACTERS_KEY, JSON.stringify([{
        ...legacyCharacter, mvpsDefeated: ['dark_snake_lord'], endless: { best: 60, reached: 61 },
      }])],
      [achievementKey, JSON.stringify({ dyes: [32], wins: 5 })],
      ['ro-survivors.stages-seen.v1.base', JSON.stringify(['pyramid'])],
    ]);
    const storage = memory(entries);
    const exported = readTransferSave(serializeSaveV1(createTransferSave(storage, now)));
    expect(exported.data[achievementKey]).toEqual({
      dyes: ['Blood Savage', 'Shadow', 'Bronze Sentry', 'Black Guard'], wins: 5,
    });
    expect(exported.data['ro-survivors.stages-seen.v1.base']).toEqual(['pyramid']);
    const target = memory(new Map());
    transferBackup(target, exported, now, () => undefined);
    expect(createTransferSave(target, now)).toEqual(exported);
  });

  it('舊二轉存檔往返時保留一轉經驗、二轉配點與未完成關卡', () => {
    const hero = {
      ...legacyCharacter, job: 'swordsman', promotion: 'knight',
      level: 65, exp: 430, jobLevel: 38, jobExp: 183, levelRules: 5,
      talents: { 'swordsman.0.tempered': 2, 'knight.0.s1': 1, 'knight.0.p0': 1 },
      spec: 0, equipped: { weapon: 'sword' }, stagesCleared: ['prt_castle'],
      record: { runs: 12, wins: 3, totalKills: 450 }, pet: 'poring',
    };
    const runKey = 'ro-survivors.run.v1.base';
    const snapshot = {
      v: 1, stage: 'geffen', time: 41, player: { x: 11, y: 18 }, charExp: { base: 15, job: 9 },
      slots: [], weapons: [], passives: [], passiveRank: [], runItems: [],
      runLoot: [], runCards: [], bosses: [], pickups: [],
    };
    const source = memory(new Map([
      [SAVE_CHARACTERS_KEY, JSON.stringify([hero])],
      [runKey, JSON.stringify(snapshot)],
    ]));
    const expected = {
      ...hero, job: 'knight', jobLevel: 2, jobExp: 0,
      standalonePromotion: { version: 1, baseJob: 'swordsman', baseJobLevel: 38, baseJobExp: 183 },
    };
    const exported = createTransferSave(source, now);
    expect(exported.data[SAVE_CHARACTERS_KEY]).toEqual([expected]);
    const fromOld = readTransferSave(serializeSaveV1(createSaveV1(new Map([
      [SAVE_CHARACTERS_KEY, JSON.stringify([hero])],
      [runKey, JSON.stringify(snapshot)],
    ]), now)));
    expect(fromOld).toEqual(exported);

    const target = memory(new Map());
    transferBackup(target, readTransferSave(serializeSaveV1(exported)), now, () => undefined);
    expect(createTransferSave(target, now)).toEqual(exported);
    expect(target.read(runKey)).toBe(JSON.stringify(snapshot));

    const played = { ...expected, jobLevel: 8, jobExp: 12 };
    target.write(SAVE_CHARACTERS_KEY, JSON.stringify([played]));
    expect(readTransferSave(serializeSaveV1(createTransferSave(target, now))).data[SAVE_CHARACTERS_KEY]).toEqual([played]);
  });

  it('接受 BOM 和舊 novice 存檔，輸出原作的空存檔與備份檔名', () => {
    expect(readTransferSave('\uFEFF' + serializeSaveV1(old))).toEqual(old);
    expect(readTransferSave(serializeSaveV1(empty)).data).toEqual({ [SAVE_CHARACTERS_KEY]: [] });
    expect(saveV1Filename(empty, 'backup')).toBe(
      'ro-survivors-backup-2026-12-01T06-02-03-000Z.json',
    );
  });

  it('拒絕重複角色、欄位、偏好鍵、保留鍵和超額檔案', () => {
    const situations = [
      [legacyCharacter, legacyCharacter],
      [legacyCharacter, { ...legacyCharacter, id: 'other' }],
      [legacyCharacter, { ...legacyCharacter, id: 'other', slot: 15 }],
    ];
    for (const list of situations) {
      const archive = { ...old, data: { [SAVE_CHARACTERS_KEY]: list } };
      expect(() => readTransferSave(JSON.stringify(archive))).toThrow();
    }
    expect(() =>
      readTransferSave(
        JSON.stringify({ ...old, data: { ...old.data, 'ro-survivors:settings': {} } }),
      ),
    ).toThrow();
    expect(() =>
      readTransferSave(
        serializeSaveV1(old).replace('"record": {}', '"record": {"constructor": true}'),
      ),
    ).toThrow();
    expect(() => readTransferSave(' '.repeat(16 * 1024 * 1024 + 1))).toThrow();
  });

  it('接受原作允許的已瀏覽關卡與游離角色鍵，但拒絕 endless 快照', () => {
    const run = {
      v: 1,
      stage: 'prontera',
      time: 100,
      player: { x: 0, y: 0 },
      charExp: {},
      slots: [],
      weapons: [],
      passives: [],
      passiveRank: [],
      runItems: [],
      runLoot: [],
      runCards: [],
      bosses: [],
      pickups: [],
    };
    const seenKey = 'ro-survivors.stages-seen.v1.unlisted';
    const runKey = 'ro-survivors.run.v1.unlisted';
    const archive = { ...empty, data: { ...empty.data, [runKey]: run, [seenKey]: ['prontera'] } };
    expect(readTransferSave(JSON.stringify(archive))).toEqual(archive);
    expect(() =>
      readTransferSave(
        JSON.stringify({
          ...archive,
          data: {
            ...archive.data,
            [runKey]: { ...run, stage: 'endless' },
          },
        }),
      ),
    ).toThrow();
  });

  it('下載備份後才開始替換，保留使用者偏好', () => {
    const settings = 'ro-survivors:settings';
    const values = new Map([
      [SAVE_CHARACTERS_KEY, JSON.stringify([legacyCharacter])],
      [settings, '{"lang":"ja"}'],
    ]);
    const storage = memory(values);
    transferBackup(storage, empty, now, (backup) => {
      expect(backup).toEqual(old);
      expect(JSON.parse(storage.read(SAVE_CHARACTERS_KEY) ?? '')).toEqual([legacyCharacter]);
    });
    expect(storage.read(SAVE_CHARACTERS_KEY)).toBe('[]');
    expect(storage.read(settings)).toBe('{"lang":"ja"}');
  });

  it('備份動作失敗時保留進度，替換中斷時還原舊內容', () => {
    const pets: ProgressKey = 'ro-survivors.pets.v1';
    const values = new Map<string, string>([
      [SAVE_CHARACTERS_KEY, '[]'],
      [pets, '{"pets":{}}'],
    ]);
    const storage = memory(values);
    expect(() =>
      transferBackup(storage, old, now, () => {
        throw new Error('備份失敗');
      }),
    ).toThrow('備份失敗');
    expect(values.size).toBe(2);

    const previous = new Map(values);
    const originalWrite = storage.write;
    storage.write = (key, value) => {
      if (key === SAVE_CHARACTERS_KEY && value !== '[]') throw new Error('空間不足');
      originalWrite(key, value);
    };
    expect(() => transferBackup(storage, old, now, () => undefined)).toThrow();
    expect(values).toEqual(previous);
  });
  it('帳號 Zeny 和寵物技能可匯出、匯入與備份，並可重新匯入舊版存檔', () => {
    const account: ProgressKey = 'ro-survivors.account.v1';
    const pets: ProgressKey = 'ro-survivors.pets.v1';
    const values = {
      [account]: { zeny: 740, kafra: 35 },
      [pets]: { pets: { poring: { intimacy: 250 } }, training: {
        shared: { gather: 1, paws: 2, instinct: 1 }, signatures: { poring: 1 },
      } },
    };
    const source = memory(new Map(Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)])));
    const archive = readTransferSave(serializeSaveV1(createTransferSave(source, now)));
    expect(archive.data).toMatchObject(values);
    const imported = memory(new Map());
    transferBackup(imported, archive, now, () => undefined);
    expect(createTransferSave(imported, now)).toEqual(archive);
    transferBackup(imported, old, now, (backup) => expect(backup).toEqual(archive));
    expect(createTransferSave(imported, now)).toEqual(old);
  });
});

describe('Ms008 特殊副本獎品的存檔往返', () => {
  const accountKey = 'ro-survivors.account.v1';

  it('相容匯出與完整備份都保留帳號解鎖，重新匯入後不能重領', () => {
    const entries = new Map<string, string>([
      [SAVE_CHARACTERS_KEY, JSON.stringify([legacyCharacter])],
      [accountKey, JSON.stringify({ cards: { 4001: 2 }, unlocks: ['ms008-prize'] })],
    ]);
    const source = memory(entries);
    for (const save of [createTransferSave(source, now), createFullTransferSave(source, now)]) {
      const imported = readTransferSave(JSON.stringify(save));
      const account = imported.data[accountKey] as { unlocks?: readonly string[]; cards?: Record<string, number> };
      expect(account.unlocks).toContain('ms008-prize');
      expect(account.cards?.['94147']).toBeUndefined();

      // 匯入同一份存檔後，領取狀態仍在，因此再次通關不會重發獎品。
      const target = memory(new Map());
      transferBackup(target, imported, now, () => undefined);
      const stored = JSON.parse(target.read(accountKey)!) as { unlocks?: readonly string[] };
      expect(stored.unlocks).toContain('ms008-prize');
    }
  });
});
