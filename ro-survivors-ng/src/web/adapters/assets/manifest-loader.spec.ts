import { WeaponType } from '@game/items';
import { TestBed } from '@angular/core/testing';
import {
  AssetManifestService,
  fetchAssetManifest,
  fetchPersonalCosmeticCatalog,
  isAssetManifest,
  isPersonalCosmeticCatalog,
  resolveEquipmentSpritePaths,
  resolveStartupConcurrency,
  runStartupPreload,
  type AssetManifest,
  type FetchLike,
  type PersonalCosmeticCatalog,
} from './index';

const VALID_MANIFEST: AssetManifest = {
  sprites: { poring: 'sprites/poring.json' },
  icons: { job_knight: 'icons/job_knight.png' },
  sounds: { poring_move: 'sounds/poring_move.wav' },
  bgm: { title: 'bgm/title.mp3' },
  maps: { prontera_plaza: 'maps/prontera_plaza/map.json' },
  characters: { bodies: {}, heads: { m: {}, f: {} }, dyes: [] },
  items: {},
  cards: {},
  equipment: { headgear: {}, weapons: {}, shields: {}, dual: {} },
  carts: [],
  str: {},
  fxTextures: {},
};

const PERSONAL_CATALOG: PersonalCosmeticCatalog = {
  outfit: [
    {
      id: 'beach',
      name: 'Beach',
      parts: { m: { json: 'personal-cosmetics/outfit/outfit_beach.json', palettes: 1 } },
    },
  ],
  hair: [],
  headwear: [],
  robe: [],
};

describe('assets/manifest-loader', () => {
  it('驗證 manifest.json 必要結構', () => {
    expect(isAssetManifest(VALID_MANIFEST)).toBe(true);
    expect(isAssetManifest({ sprites: {} })).toBe(false);
    expect(isAssetManifest(null)).toBe(false);
  });

  it('依版本參數抓取 manifest.json，失敗時拋出錯誤', async () => {
    const requested: string[] = [];
    /** 記錄素材請求並模擬缺少個人造型的有效主索引。 */
    const okFetch: FetchLike = async (url) => {
      requested.push(url);
      if (url.includes('personal-cosmetics/catalog.json')) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => VALID_MANIFEST };
    };

    const result = await fetchAssetManifest({ base: 'assets/', version: 'abc123', fetchFn: okFetch });
    expect(result).toEqual(VALID_MANIFEST);
    expect(requested).toEqual(['assets/manifest.json?v=abc123', 'assets/personal-cosmetics/catalog.json']);

    /** 模擬主索引不存在的回應。 */
    const failFetch: FetchLike = async () => ({ ok: false, status: 404, json: async () => ({}) });
    await expect(fetchAssetManifest({ fetchFn: failFetch })).rejects.toThrow('HTTP 404');
  });

  it('載入舊版男女雙持索引時保留路徑，英文鍵優先，雙手順序不改變組合', async () => {
    const legacy = {
      m: { '단검_검': 'old.json', dagger_sword: 'new.json', '검_검': 'swords.json' },
      f: { '단검_단검': 'daggers.json', '단검_검': 'dual.json' },
    };
    const raw = { ...VALID_MANIFEST,
      characters: { ...VALID_MANIFEST.characters, personalCosmetics: PERSONAL_CATALOG },
      equipment: { ...VALID_MANIFEST.equipment, dual: { assassin: legacy, partial: { m: legacy.m } } } };
    const manifest = await fetchAssetManifest({ fetchFn: async () => ({ ok: true, status: 200, json: async () => raw }) });
    expect(manifest.equipment.dual['assassin']).toEqual({
      m: { dagger_sword: 'new.json', sword_sword: 'swords.json' },
      f: { dagger_dagger: 'daggers.json', dagger_sword: 'dual.json' },
    });
    expect(manifest.equipment.dual['partial']).toEqual({
      m: { dagger_sword: 'new.json', sword_sword: 'swords.json' }, f: {},
    });
    expect(legacy.m['단검_검']).toBe('old.json');
    const look = { bodyKey: 'assassin', weaponTypes: { 1101: WeaponType.Sword, 1201: WeaponType.Dagger } };
    expect(resolveEquipmentSpritePaths(manifest, { ...look, gender: 'm', weapon: 1101, offhand: 1201 }).weapon)
      .toBe('new.json');
    expect(resolveEquipmentSpritePaths(manifest, { ...look, gender: 'f', weapon: 1201, offhand: 1101 }).weapon)
      .toBe('dual.json');
  });

  it('驗證個人造型索引四類欄位皆為陣列', () => {
    expect(isPersonalCosmeticCatalog(PERSONAL_CATALOG)).toBe(true);
    expect(isPersonalCosmeticCatalog({ outfit: [], hair: [], headwear: [], robe: 'x' })).toBe(false);
    expect(isPersonalCosmeticCatalog(null)).toBe(false);
  });

  it('載入個人造型索引並掛載到 characters.personalCosmetics', async () => {
    /** 分別提供主索引與可合併的造型目錄。 */
    const fetchFn: FetchLike = async (url) => {
      if (url.includes('personal-cosmetics/catalog.json')) {
        return { ok: true, status: 200, json: async () => PERSONAL_CATALOG };
      }
      return { ok: true, status: 200, json: async () => VALID_MANIFEST };
    };

    const result = await fetchAssetManifest({ base: 'assets/', fetchFn });
    expect(result.characters.personalCosmetics).toEqual(PERSONAL_CATALOG);
  });

  it('個人造型索引 404 時靜默略過', async () => {
    /** 模擬造型檔不存在時仍可使用主索引。 */
    const fetchFn: FetchLike = async (url) => {
      if (url.includes('personal-cosmetics/catalog.json')) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => VALID_MANIFEST };
    };

    const result = await fetchAssetManifest({ base: 'assets/', fetchFn });
    expect(result.characters.personalCosmetics).toBeUndefined();
    expect(result).toEqual(VALID_MANIFEST);
  });

  it('個人造型索引格式錯誤時靜默略過', async () => {
    /** 提供格式錯誤的造型目錄，驗證載入端可略過該目錄。 */
    const fetchFn: FetchLike = async (url) => {
      if (url.includes('personal-cosmetics/catalog.json')) {
        return { ok: true, status: 200, json: async () => ({ outfit: 'not-array', hair: [], headwear: [], robe: [] }) };
      }
      return { ok: true, status: 200, json: async () => VALID_MANIFEST };
    };

    const result = await fetchAssetManifest({ base: 'assets/', fetchFn });
    expect(result.characters.personalCosmetics).toBeUndefined();
  });

  it('個人造型索引網路錯誤時回傳 null', async () => {
    /** 模擬下載中斷，供選用索引的錯誤處理測試。 */
    const fetchFn: FetchLike = async () => {
      throw new Error('network down');
    };
    await expect(fetchPersonalCosmeticCatalog({ base: 'assets/', fetchFn })).resolves.toBeNull();
  });

  it('manifest.json 已帶個人造型欄位時以 manifest 為準', async () => {
    const requested: string[] = [];
    const withCatalog: AssetManifest = {
      ...VALID_MANIFEST,
      characters: { ...VALID_MANIFEST.characters, personalCosmetics: PERSONAL_CATALOG },
    };
    /** 提供已含造型的主索引，確認不會被外部資料覆寫。 */
    const fetchFn: FetchLike = async (url) => {
      requested.push(url);
      return { ok: true, status: 200, json: async () => withCatalog };
    };

    const result = await fetchAssetManifest({ base: 'assets/', fetchFn });
    expect(result.characters.personalCosmetics).toEqual(PERSONAL_CATALOG);
    expect(requested).toEqual(['assets/manifest.json']);
  });

  it('127.0.0.1 啟用 8 併發上限，其他主機不設上限', () => {
    expect(resolveStartupConcurrency('127.0.0.1')).toBe(8);
    expect(resolveStartupConcurrency('localhost')).toBeNull();
  });

  it('啟動預載依完成比例更新進度至 1', async () => {
    const progressLog: number[] = [];
    await runStartupPreload(
      ['a', 'b', 'c', 'd'],
      async () => {
        await Promise.resolve();
      },
      (ratio) => progressLog.push(ratio),
      2,
    );
    expect(progressLog).toEqual([0.25, 0.5, 0.75, 1]);
  });

  it('AssetManifestService 去重併發請求並在失敗後可重試', async () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(AssetManifestService);
    service.reset();

    let callCount = 0;
    /** 先失敗再成功，驗證同時請求共用結果且後續可以重試。 */
    const flakyFetch: FetchLike = async () => {
      callCount++;
      if (callCount === 1) {
        return { ok: false, status: 503, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => VALID_MANIFEST };
    };

    await expect(service.load({ fetchFn: flakyFetch })).rejects.toThrow('HTTP 503');
    expect(service.ready()).toBe(false);
    expect(service.error()).toContain('HTTP 503');

    const [first, second] = await Promise.all([
      service.load({ fetchFn: flakyFetch }),
      service.load({ fetchFn: flakyFetch }),
    ]);
    expect(first).toBe(second);
    expect(callCount).toBe(3);
    expect(service.ready()).toBe(true);
    expect(service.progress()).toBe(1);
    expect(service.resolveUrl('icons/job_knight.png')).toBe('assets/icons/job_knight.png');
  });
});
