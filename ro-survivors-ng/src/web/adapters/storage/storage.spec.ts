import { createBrowserStorage, patchJsonRecord, readJsonRecord, type StoragePort } from './index';

describe('瀏覽器儲存介面', () => {
  it('列舉、讀寫及移除儲存項目', () => {
    const storage = createBrowserStorage(() => window.sessionStorage);
    const key = 'ro-survivors.storage-spec';
    try {
      storage.write(key, '資料');
      expect(storage.keys()).toContain(key);
      expect(storage.read(key)).toBe('資料');
      storage.remove(key);
      expect(storage.read(key)).toBeNull();
    } finally {
      storage.remove(key);
    }
  });

  it('在實際操作時回報瀏覽器儲存錯誤', () => {
    const error = new DOMException('拒絕存取', 'SecurityError');
    const storage = createBrowserStorage(() => {
      throw error;
    });
    expect(() => storage.keys()).toThrow(error);
    expect(() => storage.read('key')).toThrow(error);
    expect(() => storage.write('key', 'value')).toThrow(error);
    expect(() => storage.remove('key')).toThrow(error);
    expect(() => createBrowserStorage(() => undefined).keys()).toThrow('無法使用');
  });
});

describe('JSON 設定物件', () => {
  const key = 'ro-survivors:settings';
  let entries: Map<string, string>;
  let storage: StoragePort;

  beforeEach(() => {
    entries = new Map();
    storage = {
      keys: () => [...entries.keys()],
      read: (key) => entries.get(key) ?? null,
      write: (key, value) => void entries.set(key, value),
      remove: (key) => void entries.delete(key),
    };
  });

  it('局部更新時保留其他設定', () => {
    storage.write(key, '{"master":0.35,"uiScale":1.15,"lang":"en","custom":{"value":true}}');
    patchJsonRecord(storage, key, { lang: 'ja' });
    expect(readJsonRecord(storage, key)).toEqual({
      master: 0.35,
      uiScale: 1.15,
      lang: 'ja',
      custom: { value: true },
    });
  });

  it.each(['[1,2]', '{半份', 'null', '0', '"en"'])('忽略無效的設定物件 %s', (value) => {
    storage.write(key, value);
    expect(readJsonRecord(storage, key)).toBeNull();
    patchJsonRecord(storage, key, { lang: 'es' });
    expect(readJsonRecord(storage, key)).toEqual({ lang: 'es' });
  });

  it('讀取失敗時不以空物件覆寫既有設定', () => {
    const original = '{"master":0.35}';
    storage.write(key, original);
    const failingStorage = {
      ...storage,
      /** 模擬讀取儲存空間時的例外，確認失敗不會造成覆寫。 */
      read() {
        throw new DOMException('拒絕存取', 'SecurityError');
      },
    };
    expect(() => patchJsonRecord(failingStorage, key, { lang: 'es' })).toThrow('拒絕存取');
    expect(storage.read(key)).toBe(original);
  });
});
