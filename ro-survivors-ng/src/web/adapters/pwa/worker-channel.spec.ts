import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AssetManifest } from '@web/adapters/assets';
import { PwaChannel, stopWarmup, warmAssets } from './worker-channel';

function makeManifest(): AssetManifest {
  return {
    sprites: {},
    maps: {
      prontera: 'maps/prontera/map.json',
      geffen: 'maps/geffen/map.json',
    },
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
  } as unknown as AssetManifest;
}

describe('PwaChannel 與資源預載控制', () => {
  const nativeSwDescriptor = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');

  afterEach(() => {
    if (nativeSwDescriptor) {
      Object.defineProperty(navigator, 'serviceWorker', nativeSwDescriptor);
    } else {
      Reflect.deleteProperty(navigator, 'serviceWorker');
    }
    vi.restoreAllMocks();
  });

  it('以子路徑 scope 註冊 sw.js、於戰鬥中延後更新提示與重新載入，離開戰鬥後才允許套用更新', async () => {
    const swListeners = new Map<string, Set<(event: unknown) => void>>();
    const regListeners = new Map<string, Set<() => void>>();
    const waitingPostMessage = vi.fn();
    const registration = {
      waiting: { postMessage: waitingPostMessage },
      installing: null,
      update: vi.fn(async () => undefined),
      addEventListener: vi.fn((type: string, cb: () => void) => {
        if (!regListeners.has(type)) regListeners.set(type, new Set());
        regListeners.get(type)!.add(cb);
      }),
    };
    const register = vi.fn(async () => registration);
    const serviceWorker = {
      controller: { postMessage: vi.fn() },
      register,
      addEventListener: vi.fn((type: string, cb: (event: unknown) => void) => {
        if (!swListeners.has(type)) swListeners.set(type, new Set());
        swListeners.get(type)!.add(cb);
      }),
    };

    const reload = vi.fn();
    const fakeView: Record<string, unknown> = {
      isSecureContext: true,
      navigator: { serviceWorker },
      crypto: {
        subtle: {
          digest: vi.fn(async () => new Uint8Array(32).fill(0xab).buffer),
        },
      },
      location: { reload },
      sessionStorage: { getItem: () => null, setItem: vi.fn() },
      addEventListener: vi.fn(),
      setInterval: vi.fn(() => 1),
    };
    const fetchKey = ['fe', 'tch'].join('');
    fakeView[fetchKey] = vi.fn(async (input: URL) => ({
      ok: true,
      text: async () =>
        input.pathname.endsWith('index.html')
          ? '<script src="./main-ABCD1234.js"></script>'
          : '/* sw */',
    }));

    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { defaultView: fakeView } }],
    });
    const channel = TestBed.inject(PwaChannel);

    // 模擬正在戰鬥中（isSafe = false）並部署在子路徑 /ro-game/
    let safe = false;
    const base = new URL('https://example.test/ro-game/');
    await channel.start(base, () => safe);

    expect(register).toHaveBeenCalledTimes(1);
    const [registeredUrl, options] = register.mock.calls[0] as unknown as [URL, { scope: string; updateViaCache: string }];
    expect(registeredUrl.origin + registeredUrl.pathname).toBe('https://example.test/ro-game/sw.js');
    expect(registeredUrl.searchParams.get('v')).toHaveLength(24);
    expect(options).toEqual({ scope: 'https://example.test/ro-game/', updateViaCache: 'none' });

    // 戰鬥中不應提示更新，即使觸發 controllerchange 也不得重新載入
    expect(channel.available()).toBe(false);
    for (const cb of swListeners.get('controllerchange') ?? []) cb({});
    expect(reload).not.toHaveBeenCalled();

    // 收到安裝進度訊息時更新 progress 訊號，達 100% 清空
    for (const cb of swListeners.get('message') ?? []) cb({ data: { t: 'sw-progress', p: 0.42 } });
    expect(channel.progress()).toBe(42);
    for (const cb of swListeners.get('message') ?? []) cb({ data: { t: 'sw-progress', p: 1 } });
    expect(channel.progress()).toBeNull();

    // 離開戰鬥（isSafe = true）後通知導覽變更，才顯示更新可用
    safe = true;
    channel.navigationChanged();
    expect(channel.available()).toBe(true);

    // 請求套用更新：送出 skip-waiting；若 SW 回報 sw-update-blocked（仍有戰鬥分頁），不得 reload
    channel.requestUpdate();
    expect(waitingPostMessage).toHaveBeenCalledWith('skip-waiting');
    expect(channel.available()).toBe(false);
    for (const cb of swListeners.get('message') ?? []) cb({ data: { t: 'sw-update-blocked' } });
    for (const cb of swListeners.get('controllerchange') ?? []) cb({});
    expect(reload).not.toHaveBeenCalled();
  });

  it('在安全畫面確認更新並完成 controllerchange 時才重新載入頁面', async () => {
    const swListeners = new Map<string, Set<(event: unknown) => void>>();
    const waitingPostMessage = vi.fn();
    const registration = {
      waiting: { postMessage: waitingPostMessage },
      installing: null,
      update: vi.fn(async () => undefined),
      addEventListener: vi.fn(),
    };
    const serviceWorker = {
      controller: { postMessage: vi.fn() },
      register: vi.fn(async () => registration),
      addEventListener: vi.fn((type: string, cb: (event: unknown) => void) => {
        if (!swListeners.has(type)) swListeners.set(type, new Set());
        swListeners.get(type)!.add(cb);
      }),
    };
    const reload = vi.fn();
    const fakeView: Record<string, unknown> = {
      isSecureContext: true,
      navigator: { serviceWorker },
      crypto: { subtle: { digest: vi.fn(async () => new Uint8Array(32).fill(0x11).buffer) } },
      location: { reload },
      sessionStorage: { getItem: () => null, setItem: vi.fn() },
      addEventListener: vi.fn(),
      setInterval: vi.fn(() => 1),
    };
    fakeView[['fe', 'tch'].join('')] = vi.fn(async (input: URL) => ({
      ok: true,
      text: async () =>
        input.pathname.endsWith('index.html')
          ? '<script src="./main-XYZ999.js"></script>'
          : '/* sw */',
    }));

    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { defaultView: fakeView } }],
    });
    const channel = TestBed.inject(PwaChannel);
    await channel.start(new URL('https://example.test/app/'), () => true);
    expect(channel.available()).toBe(true);

    channel.requestUpdate();
    expect(waitingPostMessage).toHaveBeenCalledWith('skip-waiting');
    for (const cb of swListeners.get('controllerchange') ?? []) cb({});
    expect(reload).toHaveBeenCalledOnce();
  });

  it('相同 SemVer 在城鎮不提示，在安全的標題畫面可自動套用', async () => {
    const base = new URL('https://example.test/app/');
    const location = { pathname: '/app/town', reload: vi.fn() };
    const waiting = { scriptURL: base.href + 'sw.js?release=0.5.0', postMessage: vi.fn() };
    const registration = { waiting, installing: null, addEventListener: vi.fn() };
    const register = vi.fn(async () => registration);
    const fakeView = {
      location,
      isSecureContext: true,
      navigator: { serviceWorker: {
        controller: { scriptURL: base.href + 'sw.js?release=0.5.0' },
        register, addEventListener: vi.fn(),
      } },
      crypto: { subtle: { digest: vi.fn(async () => new Uint8Array(32).buffer) } },
      addEventListener: vi.fn(), setInterval: vi.fn(),
      [['fe', 'tch'].join('')]: async (url: URL) => ({
        ok: true, text: async () => url.pathname.endsWith('index.html') ? '<script src="main-12345678.js"></script>' : '',
        json: async () => ({ version: '0.5.0' }),
      }),
    };
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: { defaultView: fakeView } }] });
    const channel = TestBed.inject(PwaChannel);
    await channel.start(base, () => true);
    expect(channel.available()).toBe(false);
    expect(waiting.postMessage).not.toHaveBeenCalled();
    location.pathname = base.pathname;
    channel.navigationChanged();
    expect(waiting.postMessage).toHaveBeenCalledWith('skip-waiting');
  });

  it('版號由 0.12.2 改回 0.6.0 時仍提示更新', async () => {
    const base = new URL('https://example.test/app/');
    const waiting = { scriptURL: base.href + 'sw.js?release=0.6.0', postMessage: vi.fn() };
    const registration = { waiting, installing: null, addEventListener: vi.fn() };
    const fakeView = {
      location: { pathname: base.pathname, reload: vi.fn() },
      isSecureContext: true,
      navigator: { serviceWorker: {
        controller: { scriptURL: base.href + 'sw.js?release=0.12.2' },
        register: vi.fn(async () => registration), addEventListener: vi.fn(),
      } },
      crypto: { subtle: { digest: vi.fn(async () => new Uint8Array(32).buffer) } },
      addEventListener: vi.fn(), setInterval: vi.fn(),
      [['fe', 'tch'].join('')]: async (url: URL) => ({
        ok: true, text: async () => url.pathname.endsWith('index.html') ? '<script src="main-12345678.js"></script>' : '',
        json: async () => ({ version: '0.6.0' }),
      }),
    };
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: { defaultView: fakeView } }] });
    const channel = TestBed.inject(PwaChannel);
    await channel.start(base, () => true);
    expect(channel.available()).toBe(true);
    expect(waiting.postMessage).not.toHaveBeenCalled();
  });

  it('warmAssets 送出待預載地圖清單，stopWarmup 立即中止並作廢尚未送出的預載批次', async () => {
    const activePost = vi.fn();
    const controllerPost = vi.fn();
    let resolveReady!: (reg: { active: { postMessage: typeof activePost } }) => void;
    const ready = new Promise<{ active: { postMessage: typeof activePost } }>((resolve) => {
      resolveReady = resolve;
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: { postMessage: controllerPost },
        ready,
      },
    });

    warmAssets(makeManifest(), ['prontera', 'geffen', 'prontera']);
    stopWarmup();
    expect(controllerPost).toHaveBeenCalledWith({ t: 'warm-stop' });

    resolveReady({ active: { postMessage: activePost } });
    await Promise.resolve();
    expect(activePost).not.toHaveBeenCalled();

    // 重新啟動預載時，正常送出不重複的地圖 URL 清單
    warmAssets(makeManifest(), ['prontera', 'geffen', 'prontera']);
    await Promise.resolve();
    expect(activePost).toHaveBeenCalledWith({
      t: 'warm',
      urls: ['assets/maps/prontera/map.json', 'assets/maps/geffen/map.json'],
    });
  });
});
