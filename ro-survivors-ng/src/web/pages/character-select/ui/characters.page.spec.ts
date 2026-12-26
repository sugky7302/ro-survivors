import { SaveHistory } from '@web/adapters/save-transfer';
import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { CharacterRepository } from '@web/adapters/character';
import { readAccountStash } from '@web/adapters/account-stash';
import { CHARACTER_STORAGE_KEY } from '@game/characters';
import { MenuAudio } from '@web/adapters/settings';
import { SaveTransferComponent } from '@web/ui/save-transfer';
import {
  AssetManifestService, sharedSpriteLoader, type SpriteAsset, type AssetManifest, measurePaperdollBounds,
} from '@web/adapters/assets';
import { TranslateService } from '@web/adapters/locale';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { CharactersComponent } from './characters.page';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

const uuidV4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

const manifest: AssetManifest = {
  sprites: {},
  maps: {},
  icons: {},
  bgm: {},
  sounds: {},
  items: {},
  cards: {},
  carts: [],
  str: {},
  fxTextures: {},
  equipment: { headgear: {}, weapons: {}, shields: {}, dual: {} },
  characters: { bodies: {}, heads: { m: {}, f: {} } },
};

/** 以原生按鈕觸發選角操作選單中的指定項目。 */
function chooseRoleAction(fixture: ComponentFixture<CharactersComponent>, action: string): void {
  const host = fixture.nativeElement as HTMLElement;
  host.querySelector<HTMLButtonElement>('#role-more-trigger')!.click();
  fixture.detectChanges();
  host.querySelector<HTMLButtonElement>(`#role-more [data-role-${action}]`)!.click();
  fixture.detectChanges();
}

/** 以持久的格位編號尋找按鈕。一般名單會省略未使用格位。 */
function findSlot(host: HTMLElement, slot: number): HTMLButtonElement | null {
  return host.querySelector<HTMLButtonElement>(`#slots [data-slot="${slot}"]`);
}

it('B2/B4 由選角匯入與再匯出 v1，刷新欄位與摘要，重開後保留頭像與偏好', async () => {
  const character = (id: string, name: string, slot: number) => ({ id, name, slot, job: 'swordsman',
    look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 }, record: {} });
  const account = 'ro-survivors.account.v1';
  const portrait = 'ro-survivors.profile.v1';
  const settings = 'ro-survivors:settings';
  const values = new Map([
    [CHARACTER_STORAGE_KEY, JSON.stringify([character('old', 'Old Hero', 4)])],
    [account, '{"kafra":40}'], [portrait, '{"portrait":"drops"}'], [settings, '{"lang":"zh-TW","music":0.25}'],
  ]);
  TestBed.configureTestingModule({ providers: [provideRouter([]),
    { provide: SaveHistory, useValue: { recent: vi.fn().mockResolvedValue([]) } },
    { provide: LOCAL_STORAGE_PORT, useValue: { keys: () => [...values.keys()], read: (key: string) => values.get(key) ?? null,
      write: (key: string, value: string) => values.set(key, value), remove: (key: string) => values.delete(key) } },
    { provide: AssetManifestService, useValue: { manifest: signal(manifest), loading: signal(false), load: async () => manifest, base: () => 'assets/' } },
  ] });
  const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const dialog = HTMLDialogElement.prototype;
  const nativeShow = Object.getOwnPropertyDescriptor(dialog, 'showModal');
  const nativeClose = Object.getOwnPropertyDescriptor(dialog, 'close');
  Object.defineProperty(dialog, 'showModal', { configurable: true, value() { this.open = true; } });
  Object.defineProperty(dialog, 'close', { configurable: true, value() { this.open = false; } });
  vi.stubGlobal('URL', class extends URL {
    static override createObjectURL() { return 'blob:fixture-save'; }
    static override revokeObjectURL() {}
  });
  const downloads: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
  try {
    await TestBed.inject(TranslateService).preloadDomains(['character', 'job', 'equipment']);
    const fixture = TestBed.createComponent(CharactersComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(findSlot(root, 4)?.textContent).toContain('Old Hero');
    chooseRoleAction(fixture, 'move');
    expect(findSlot(root, 4)?.classList.contains('moving')).toBe(true);
    root.querySelector<HTMLButtonElement>('#open-save-manager')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('#save-manager[open] #save-transfer-actions button')).toHaveLength(7);
    const imported = vi.fn();
    const transfer: SaveTransferComponent = fixture.debugElement.query(By.directive(SaveTransferComponent)).componentInstance;
    transfer.imported.subscribe(imported);
    const file = JSON.stringify({ format: 'ro-survivors-save', version: 1, exportedAt: '2026-12-01T00:00:00Z', data: {
      [CHARACTER_STORAGE_KEY]: [character('late', 'Later Hero', 10), character('first', 'First Hero', 1)],
      [account]: { kafra: 585 },
    } });
    const input = root.querySelector<HTMLInputElement>('app-save-transfer input[type="file"]')!;
    Object.defineProperty(input, 'files', { configurable: true, value: [{ size: file.length, text: async () => file }] });
    const preview = async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(root.querySelector('app-save-transfer .save-preview[open]')?.textContent).toMatch(/First Hero[\s\S]*Later Hero/);
      });
    };
    await preview();
    expect(values.get(account)).toBe('{"kafra":40}');
    root.querySelector<HTMLButtonElement>('app-save-transfer .save-preview[open] [roWindowFooter] button:first-child')!.click();
    fixture.detectChanges();
    expect(downloads).toHaveLength(0);
    expect(values.get(account)).toBe('{"kafra":40}');
    await preview();
    root.querySelector<HTMLButtonElement>('app-save-transfer .save-preview[open] button.primary')!.click();
    await vi.waitFor(() => expect(imported).toHaveBeenCalledOnce());
    fixture.detectChanges();
    expect(downloads[0]).toMatch(/^ro-survivors-backup-/);
    expect(findSlot(root, 4)).toBeNull();
    expect(findSlot(root, 1)?.classList.contains('selected')).toBe(true);
    expect(root.querySelector('#slot-info')?.textContent).toContain('First Hero');
    expect(root.querySelector('.roster-count')?.textContent).toContain('2/15');
    expect(root.querySelector('#pb-kafra')?.textContent).toContain('585');
    expect(values.get(settings)).toBe('{"lang":"zh-TW","music":0.25}');
    expect(values.get(portrait)).toBe('{"portrait":"drops"}');

    root.querySelector<HTMLButtonElement>('.save-preview[open] [roWindowFooter] button:first-child')!.click();
    root.querySelector<HTMLButtonElement>('[data-export-compatible]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('app-save-transfer .save-preview[open] summary')?.textContent).toContain('First Hero');
    root.querySelector<HTMLButtonElement>('app-save-transfer .save-preview[open] button.primary')!.click();
    expect(downloads[1]).toMatch(/^ro-survivors-save-/);
    fixture.destroy();
    const reopened = TestBed.createComponent(CharactersComponent);
    reopened.detectChanges();
    const monster = reopened.debugElement.query(By.css('#profile-bar .portrait app-monster-portrait'));
    expect(monster.componentInstance.monster()).toBe('drops');
  } finally {
    for (const [key, descriptor] of [['showModal', nativeShow], ['close', nativeClose]] as const) {
      if (descriptor) Object.defineProperty(dialog, key, descriptor);
      else Reflect.deleteProperty(dialog, key);
    }
    context.mockRestore();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

describe('本機角色選擇頁', () => {
  it('空名單以建立角色為主，移動時才顯示 15 格，並保留刪除確認', async () => {
    const values = new Map<string, string>();
    const port = {
      keys: () => [...values.keys()],
      read: (key: string) => values.get(key) ?? null,
      write: (key: string, value: string) => {
        values.set(key, value);
      },
      remove: (key: string) => {
        values.delete(key);
      },
    };
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const proto = HTMLDialogElement.prototype;
    const originalShow = Object.getOwnPropertyDescriptor(proto, 'showModal');
    const originalClose = Object.getOwnPropertyDescriptor(proto, 'close');
    Object.defineProperty(proto, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    });
    Object.defineProperty(proto, 'close', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    });
    try {
      vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
      await TestBed.configureTestingModule({
        imports: [CharactersComponent],
        providers: [
          provideRouter([]),
          { provide: LOCAL_STORAGE_PORT, useValue: port },
          { provide: MenuAudio, useValue: { stop: vi.fn() } },
          {
            provide: AssetManifestService,
            useValue: {
              manifest: signal(manifest),
              loading: signal(false),
              load: async () => manifest,
              base: () => 'assets/',
            },
          },
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(CharactersComponent);
      const host = fixture.nativeElement as HTMLElement;
      const characters = TestBed.inject(CharacterRepository);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(host.querySelectorAll('#slots .slot')).toHaveLength(0);
      expect(host.querySelector('#btn-play')).toBeNull();
      host.querySelector<HTMLButtonElement>('#btn-create')!.click();
      fixture.detectChanges();
      const form = host.querySelector<HTMLFormElement>('#character-create-form');
      const input = form?.querySelector('input');
      expect(input).not.toBeNull();
      if (!input || !form) throw new Error('缺少角色建立表單。');
      input.value = '諾亞';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
      expect(characters.read()).toHaveLength(1);
      const [created] = characters.read();
      expect(created).toMatchObject({ id: expect.stringMatching(uuidV4), name: '諾亞', slot: 0, starterGiven: true });
      const { inventory } = readAccountStash(port);
      expect(inventory.length).toBeGreaterThan(0);
      expect(inventory.every(({ owner, uid }) => owner === created.id && uuidV4.test(uid))).toBe(true);
      expect(new Set([created.id, ...inventory.map(({ uid }) => uid)]).size).toBe(inventory.length + 1);

      chooseRoleAction(fixture, 'move');
      expect(host.querySelectorAll('#slots [data-slot]')).toHaveLength(15);
      expect(host.querySelector('#btn-play')).toBeNull();
      expect(host.querySelector('#cancel-move')).not.toBeNull();
      findSlot(host, 14)!.click();
      fixture.detectChanges();
      expect(characters.read()[0].slot).toBe(14);

      chooseRoleAction(fixture, 'delete');
      const dialog = [...host.querySelectorAll<HTMLDialogElement>('dialog')].find(
        (entry) => entry.open,
      );
      const confirm = dialog?.querySelector<HTMLButtonElement>('.ro-btn.danger');
      if (!confirm) throw new Error('缺少刪除確認按鈕。');
      confirm.click();
      fixture.detectChanges();
      expect(values.get(CHARACTER_STORAGE_KEY)).toBe('[]');
      fixture.destroy();

      values.set(CHARACTER_STORAGE_KEY, '{');
      const unreadable = TestBed.createComponent(CharactersComponent);
      unreadable.detectChanges();
      await unreadable.whenStable();
      unreadable.detectChanges();
      const unreadableHost = unreadable.nativeElement as HTMLElement;
      expect(unreadableHost.querySelector('.roster-error[role="alert"]')).not.toBeNull();
      expect(unreadableHost.querySelector('#btn-create, #btn-play')).toBeNull();
      expect(unreadableHost.querySelector('#open-save-manager')).not.toBeNull();
      unreadable.destroy();
    } finally {
      vi.unstubAllGlobals();
      context.mockRestore();
      for (const [key, previous] of [
        ['showModal', originalShow],
        ['close', originalClose],
      ] as const) {
        if (previous) Object.defineProperty(proto, key, previous);
        else Reflect.deleteProperty(proto, key);
      }
    }
  });

  it('缺少 randomUUID 時為舊角色補發新手裝備並進入城鎮', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    const hero = {
      id: 'legacy-hero', name: '諾亞', slot: 0, job: 'swordsman',
      look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 }, record: {},
    };
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    try {
      vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
      await TestBed.configureTestingModule({
        imports: [CharactersComponent],
        providers: [
          provideRouter([]),
          { provide: LOCAL_STORAGE_PORT, useValue: storage },
          { provide: MenuAudio, useValue: { stop: vi.fn() } },
          {
            provide: AssetManifestService,
            useValue: { manifest: signal(manifest), load: async () => manifest, base: () => 'assets/' },
          },
        ],
      }).compileComponents();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(CharactersComponent);
      const host = fixture.nativeElement as HTMLElement;
      fixture.detectChanges();
      await fixture.whenStable();
      host.querySelector<HTMLButtonElement>('#btn-play')!.click();
      await fixture.whenStable();

      expect(navigate).toHaveBeenCalledWith(['/town'], { queryParams: { characterId: hero.id } });
      expect(TestBed.inject(CharacterRepository).read()[0]).toMatchObject({ id: hero.id, starterGiven: true });
      expect(readAccountStash(storage).inventory).toContainEqual(expect.objectContaining({
        owner: hero.id, uid: expect.stringMatching(uuidV4),
      }));
    } finally {
      vi.unstubAllGlobals();
      context.mockRestore();
      sessionStorage.clear();
    }
  });

  it('照原作預設選取編號最小欄位、顯示雙欄統計與空欄位文案、渲染個人資訊列與裝備紙娃娃預覽', async () => {
    const heroA = {
      id: 'hero-a',
      name: 'Alpha',
      slot: 1,
      job: 'swordsman',
      level: 12,
      jobLevel: 15,
      look: { gender: 'f', hair: 2, hairColor: 1, cloth: 0 },
      equipped: { head_top: 'h1', weapon: 'w1', shield: 's1' },
      record: { runs: 5, wins: 3, bestLevel: 24, totalKills: 1850, totalTime: 4500 },
    };
    const heroB = {
      id: 'hero-b',
      name: 'Beta',
      slot: 6,
      job: 'mage',
      level: 3,
      jobLevel: 4,
      look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
      equipped: {},
      record: { runs: 1, wins: 0, bestLevel: 6, totalKills: 42, totalTime: 180 },
    };
    const values = new Map<string, string>([
      [CHARACTER_STORAGE_KEY, JSON.stringify([heroB, heroA])],
      ['ro-survivors.active-character.v1', 'hero-b'],
      [
        'ro-survivors.cosmetics.v1',
        JSON.stringify({
          owned: [2220],
          worn: { 'hero-a': { head_top: 2220 } },
        }),
      ],
      [
        'ro-survivors.account.v1',
        JSON.stringify({
          kafra: 256,
          inventory: [
            { uid: 'h1', itemId: 2211, cards: [] },
            { uid: 'w1', itemId: 1104, cards: [null, null] },
            { uid: 's1', itemId: 2101, cards: [null] },
          ],
        }),
      ],
      ['ro-survivors:settings', JSON.stringify({ lang: 'zh-TW' })],
    ]);
    const port = {
      keys: () => [...values.keys()],
      read: (key: string) => values.get(key) ?? null,
      write: (key: string, value: string) => values.set(key, value),
      remove: (key: string) => values.delete(key),
    };

    const makeSprite = (height: number, oy: number): SpriteAsset => ({
      image: document.createElement('canvas'),
      data: {
        frames: [[0, 0, 28, height, 14, oy]],
        actions: {
          idle: { delay: 100, dirs: Array.from({ length: 8 }, () => [[0, 0, 0]]) },
          ready: { delay: 110, dirs: Array.from({ length: 8 }, () => [[0, 0, 0]]) },
          walk: { delay: 110, dirs: Array.from({ length: 8 }, () => [[0, 0, 0]]) },
        },
      },
    });
    const bodySprite = makeSprite(80, 72);
    const headgearSprite = makeSprite(26, 22);
    const weaponSprite = makeSprite(50, 40);
    const shieldSprite = makeSprite(34, 24);
    const loadedUrls: string[] = [];
    const spriteSpy = vi.spyOn(sharedSpriteLoader, 'load').mockImplementation(async (url: string) => {
      loadedUrls.push(url);
      if (url.includes('headgear')) return headgearSprite;
      if (url.includes('weapon')) return weaponSprite;
      if (url.includes('shield')) return shieldSprite;
      return bodySprite;
    });
    const drawImageSpy = vi.fn();
    const contextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: drawImageSpy,
      clearRect: vi.fn(),
      setTransform: vi.fn(),
      imageSmoothingEnabled: true,
    } as unknown as CanvasRenderingContext2D);
    const richManifest: AssetManifest = {
      ...manifest,
      characters: {
        bodies: {
          swordsman: {
            m: { json: 'body_sw_m.json', palettes: 1 },
            f: { json: 'body_sw_f.json', palettes: 1 },
          },
          mage: {
            m: { json: 'body_mg_m.json', palettes: 1 },
            f: { json: 'body_mg_f.json', palettes: 1 },
          },
        },
        heads: { m: {}, f: {} },
      },
      equipment: {
        headgear: {
          '2211': { m: 'headgear_2211_m.json', f: 'headgear_2211_f.json' },
          '2220': { m: 'headgear_2220_m.json', f: 'headgear_2220_f.json' },
        },
        weapons: { swordsman: { m: {}, f: { '1104': 'weapon_1104.json' } } },
        shields: { swordsman: { m: {}, f: { '2101': 'shield_2101.json' } } },
        dual: {},
      },
    };

    try {
      await TestBed.configureTestingModule({
        imports: [CharactersComponent],
        providers: [
          provideRouter([]),
          { provide: LOCAL_STORAGE_PORT, useValue: port },
          { provide: MenuAudio, useValue: { stop: vi.fn() } },
          {
            provide: AssetManifestService,
            useValue: {
              manifest: signal(richManifest),
              loading: signal(false),
              load: async () => richManifest,
              base: () => 'assets/',
            },
          },
        ],
      }).compileComponents();
      await TestBed.inject(TranslateService).preloadDomains(['character', 'job']);
      const fixture = TestBed.createComponent(CharactersComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      // 進入角色列表仍選取最小的已用格位。未使用格位合併為一個創角入口。
      expect(findSlot(host, 1)?.classList.contains('selected')).toBe(true);
      expect(findSlot(host, 6)?.classList.contains('selected')).toBe(false);
      expect(findSlot(host, 0)).toBeNull();
      expect(host.querySelectorAll('#btn-create')).toHaveLength(1);

      const slotInfo = host.querySelector<HTMLElement>('#slot-info')!;
      expect(slotInfo.querySelectorAll('.character-record > div')).toHaveLength(4);
      expect(slotInfo.textContent).toContain('Alpha');
      expect(slotInfo.textContent).toContain('劍士');
      expect(slotInfo.textContent).toContain('5');
      expect(slotInfo.textContent).toContain('3 勝');
      expect(slotInfo.textContent).toContain('24');
      expect(slotInfo.textContent).toContain('1,850');
      expect(slotInfo.textContent).toContain('1 小時 15 分');

      expect(host.querySelector('#pb-portrait')?.getAttribute('aria-label')).toContain('更換頭像');
      expect(host.querySelector('#pb-name')?.textContent).toContain('訪客');
      expect(host.querySelector('.roster-count')?.textContent).toContain('2/15');
      expect(host.querySelector('#pb-kafra')?.textContent).toContain('256');

      // 角色欄位預覽載入外觀頭飾（優先覆蓋裝備頭飾）、武器與盾牌並繪製多圖層，且依包圍盒留白不裁切頭頂（dy >= 4）。
      await vi.waitFor(() => expect(drawImageSpy.mock.calls.length).toBeGreaterThanOrEqual(4));
      expect(loadedUrls.some((url) => url.includes('headgear_2220_f.json'))).toBe(true);
      expect(loadedUrls.some((url) => url.includes('headgear_2211_f.json'))).toBe(false);
      const drawnYs = drawImageSpy.mock.calls.filter(call => call.length === 9).map((call) => Number(call[6]));
      expect(drawnYs.every((dy) => dy >= 4)).toBe(true);

      // 切換已用格位時，已選角色面板隨之更新。
      findSlot(host, 6)!.click();
      fixture.detectChanges();
      expect(slotInfo.textContent).not.toContain('Alpha');

      // 包圍盒計算函式涵蓋高頭飾與武器不溢出。
      const bounds = measurePaperdollBounds(bodySprite, undefined, { weapon: weaponSprite, shield: shieldSprite, headgear: [] }, ['idle', 'ready'], 0);
      expect(bounds.y0).toBe(-72);
      expect(bounds.y1).toBe(10);

      fixture.destroy();
    } finally {
      spriteSpy.mockRestore();
      contextSpy.mockRestore();
    }
  });

  it('移至已用欄位交換角色且保留原裝備、排序追蹤所選角色、取消刪除不寫入', async () => {
    const heroA = {
      id: 'swap-a',
      name: 'Alpha',
      slot: 2,
      job: 'swordsman',
      level: 5,
      jobLevel: 5,
      look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
      equipped: { weapon: 'w-a' },
      record: {},
    };
    const heroB = {
      id: 'swap-b',
      name: 'Beta',
      slot: 8,
      job: 'mage',
      level: 25,
      jobLevel: 20,
      look: { gender: 'f', hair: 2, hairColor: 1, cloth: 0 },
      equipped: { weapon: 'w-b' },
      record: {},
    };
    const values = new Map<string, string>([
      [CHARACTER_STORAGE_KEY, JSON.stringify([heroA, heroB])],
      [
        'ro-survivors.account.v1',
        JSON.stringify({
          kafra: 100,
          inventory: [
            { uid: 'w-a', itemId: 1104, cards: [] },
            { uid: 'w-b', itemId: 1601, cards: [] },
          ],
        }),
      ],
    ]);
    const write = vi.fn((key: string, value: string) => values.set(key, value));
    const remove = vi.fn((key: string) => values.delete(key));
    const port = {
      keys: () => [...values.keys()],
      read: (key: string) => values.get(key) ?? null,
      write,
      remove,
    };
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const proto = HTMLDialogElement.prototype;
    const originalShow = Object.getOwnPropertyDescriptor(proto, 'showModal');
    const originalClose = Object.getOwnPropertyDescriptor(proto, 'close');
    Object.defineProperty(proto, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    });
    Object.defineProperty(proto, 'close', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    });

    try {
      await TestBed.configureTestingModule({
        imports: [CharactersComponent],
        providers: [
          provideRouter([]),
          { provide: LOCAL_STORAGE_PORT, useValue: port },
          { provide: MenuAudio, useValue: { stop: vi.fn() } },
          {
            provide: AssetManifestService,
            useValue: {
              manifest: signal(manifest),
              loading: signal(false),
              load: async () => manifest,
              base: () => 'assets/',
            },
          },
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(CharactersComponent);
      const host = fixture.nativeElement as HTMLElement;
      const repo = TestBed.inject(CharacterRepository);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      // 預設選中欄位 2（Alpha）；點擊移動再點擊已佔用的欄位 8（Beta）→ 兩者交換且各自裝備歸原角色
      expect(findSlot(host, 2)?.classList.contains('selected')).toBe(true);
      chooseRoleAction(fixture, 'move');
      findSlot(host, 8)!.click();
      fixture.detectChanges();

      const afterSwap = repo.read();
      const swappedA = afterSwap.find((c) => c.id === 'swap-a')!;
      const swappedB = afterSwap.find((c) => c.id === 'swap-b')!;
      expect(swappedA.slot).toBe(8);
      expect(swappedB.slot).toBe(2);
      expect(swappedA.equipped).toEqual({ weapon: 'w-a' });
      expect(swappedB.equipped).toEqual({ weapon: 'w-b' });
      expect(findSlot(host, 8)?.classList.contains('selected')).toBe(true);

      // 目前選中 Alpha（劍士，位在 slot 8）；按下「排序」後依職業與等級重編為 slot 0（劍士 Alpha）、slot 1（法師 Beta），且選中焦點持續追蹤 Alpha
      chooseRoleAction(fixture, 'sort');
      const afterSort = repo.read();
      const sortedA = afterSort.find((c) => c.id === 'swap-a')!;
      const sortedB = afterSort.find((c) => c.id === 'swap-b')!;
      expect([sortedA.slot, sortedB.slot]).toEqual([0, 1]);
      expect(findSlot(host, sortedA.slot)?.classList.contains('selected')).toBe(true);
      expect(host.querySelector('#slot-info')?.textContent).toContain('Alpha');

      // 開啟刪除對話框後按「取消」不得寫入或刪除任何鍵
      write.mockClear();
      remove.mockClear();
      chooseRoleAction(fixture, 'delete');
      const openDialog = [...host.querySelectorAll<HTMLDialogElement>('dialog')].find((d) => d.open);
      const cancelBtn = [...(openDialog?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
        (btn) => !btn.classList.contains('danger'),
      );
      expect(cancelBtn).toBeTruthy();
      cancelBtn!.click();
      fixture.detectChanges();
      expect(write).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
      expect(repo.read()).toHaveLength(2);

      fixture.destroy();
    } finally {
      context.mockRestore();
      for (const [key, previous] of [
        ['showModal', originalShow],
        ['close', originalClose],
      ] as const) {
        if (previous) Object.defineProperty(proto, key, previous);
        else Reflect.deleteProperty(proto, key);
      }
    }
  });
});
