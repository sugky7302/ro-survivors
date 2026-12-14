import type { StoragePort } from '@web/adapters/storage';
import { isProgressKey, type ProgressKey } from '@game';
import {
  ProgressReplacementError, progressRevision, readProgressEntries, replaceProgressEntries,
} from '@web/adapters/save-game';

const characters = 'ro-survivors.characters.v1';
const pets = 'ro-survivors.pets.v1';
const achievements = 'ro-survivors.achievements.v1';
const cosmetics = 'ro-survivors.cosmetics.v1';
const run = 'ro-survivors.run.v1.character-1';
const settings = 'ro-survivors:settings';

/** 以傳入的資料表模擬儲存區，讓測試直接驗證回滾後的內容。 */
function memoryStorage(entries: Map<string, string>): StoragePort {
  return {
    keys: () => [...entries.keys()],
    read: (key) => entries.get(key) ?? null,
    write: (key, value) => void entries.set(key, value),
    remove: (key) => void entries.delete(key),
  };
}

describe('進度鍵白名單', () => {
  it('接受原作固定鍵，以及 1 至 40 個字元的角色尾碼', () => {
    const valid = [
      characters,
      'ro-survivors.account.v1',
      achievements,
      pets,
      cosmetics,
      'ro-survivors.run.v1.a',
      `ro-survivors.stages-seen.v1.${'z'.repeat(40)}`,
      'ro-survivors.run.v1.A_Z-9',
    ];
    expect(valid.every(isProgressKey)).toBe(true);
  });

  it('排除偏好、帳號、診斷及格式錯誤的進度鍵', () => {
    const invalid = [
      settings,
      'ro-survivors.profile.v1',
      'ro-survivors.incidents',
      'ro-survivors.acct.123.characters.v1',
      'ro-survivors.dev.characters.v1',
      'ro-survivors-session',
      'ro-survivors.run.v1.',
      `ro-survivors.run.v1.${'z'.repeat(41)}`,
      'ro-survivors.run.v1.a.b',
      'ro-survivors.run.v1.中文',
      'ro-survivors.run.v1.a\n',
    ];
    expect(invalid.some(isProgressKey)).toBe(false);
  });
});

describe('本機進度替換', () => {
  it('只讀取白名單內的項目', () => {
    const storage = memoryStorage(new Map([[characters, '[]'], [run, '{"v":1}'], [settings, '{}']]));
    expect([...readProgressEntries(storage)]).toEqual([[characters, '[]'], [run, '{"v":1}']]);
  });

  it('成功後通知一次，事件接收時已經看得到最新資料', () => {
    const entries = new Map([[characters, '[]'], [pets, '{}'], [run, '{}'], [settings, '{"lang":"ja"}']]);
    const storage = memoryStorage(entries);
    const baseline = progressRevision();
    const listener = vi.fn(() => [...readProgressEntries(storage)]);
    window.addEventListener('ro-save-replaced', listener);

    try {
      const incoming = new Map<ProgressKey, string>([
        [characters, '[{"id":"a"}]'],
        [cosmetics, '{"owned":[]}'],
      ]);
      expect(replaceProgressEntries(incoming, storage)).toBe(true);
      expect(progressRevision()).toBe(baseline + 1);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener.mock.results[0].value).toEqual([...incoming]);
      expect(entries.get(settings)).toBe('{"lang":"ja"}');
      expect(entries.has(pets)).toBe(false);
      expect(entries.has(run)).toBe(false);

      expect(replaceProgressEntries(incoming, storage)).toBe(false);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(progressRevision()).toBe(baseline + 1);
    } finally {
      window.removeEventListener('ro-save-replaced', listener);
    }
  });

  it('拒絕非進度鍵並保留現有資料', () => {
    const storage = memoryStorage(new Map([[characters, '[]'], [settings, '{"lang":"ja"}']]));
    const incoming = new Map([[settings as ProgressKey, '{"lang":"en"}']]);
    expect(() => replaceProgressEntries(incoming, storage)).toThrow(TypeError);
    expect(storage.read(characters)).toBe('[]');
    expect(storage.read(settings)).toBe('{"lang":"ja"}');
  });

  it('寫入中途失敗時重建舊值並清理新增資料', () => {
    const original = new Map([[characters, '[]'], [pets, '{}'], [settings, '{"master":0.3}']]);
    const entries = new Map(original);
    const memory = memoryStorage(entries);
    const failure = new DOMException('儲存容量不足', 'QuotaExceededError');
    const storage = {
      ...memory,
      /** 只在寫入單局時模擬空間不足，讓其他資料可以回滾。 */
      write(key: string, value: string) {
        if (key === run) throw failure;
        memory.write(key, value);
      },
    };
    const baseline = progressRevision();

    expect(() => replaceProgressEntries(new Map([
      [characters, '[{"id":"a"}]'], [cosmetics, '{}'], [run, '{}'],
    ]), storage)).toThrow(expect.objectContaining({ cause: failure, rollbackErrors: [] }));

    expect(entries).toEqual(original);
    expect(progressRevision()).toBe(baseline);
  });

  it('回滾部分失敗時保留原始錯誤，並繼續還原其他項目', () => {
    const entries = new Map([[characters, '[]'], [pets, '{}'], [achievements, '{}']]);
    const memory = memoryStorage(entries);
    const failure = new Error('寫入失敗');
    const rollbackFailure = new Error('角色資料還原失敗');
    const storage = {
      ...memory,
      /** 分別模擬單局寫入和角色還原失敗，以檢查兩種錯誤都被保留。 */
      write(key: string, value: string) {
        if (key === run) throw failure;
        if (key === characters && value === '[]') throw rollbackFailure;
        memory.write(key, value);
      },
    };
    const baseline = progressRevision();
    let rejected: unknown;
    try {
      replaceProgressEntries(new Map([[pets, '{"pets":{}}'], [run, '{}']]), storage);
    } catch (error) {
      rejected = error;
    }

    expect(rejected).toBeInstanceOf(ProgressReplacementError);
    expect(rejected).toMatchObject({ cause: failure, rollbackErrors: [rollbackFailure] });
    expect(storage.read(pets)).toBe('{}');
    expect(storage.read(achievements)).toBe('{}');
    expect(progressRevision()).toBe(baseline);
  });
});
