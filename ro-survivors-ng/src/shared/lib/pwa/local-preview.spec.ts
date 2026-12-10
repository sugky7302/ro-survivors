import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { clearLocalPreviewWorker, isLocalPreviewHost, previewBuildChanged } from './local-preview';
import { PwaChannel } from './worker-channel';

describe('本機試玩版更新', () => {
  it('只對指定的 loopback 主機啟用', () => {
    for (const host of ['localhost', '127.0.0.1', '::1', new URL('http://[::1]:4300').hostname]) {
      expect(isLocalPreviewHost(host)).toBe(true);
    }
    for (const host of ['localhost.example.org', '127.0.0.2', 'ro-survivors.com', '192.168.0.1']) {
      expect(isLocalPreviewHost(host)).toBe(false);
    }
  });

  it('比對 Git SHA，並略過無法判讀的版本資訊', () => {
    expect(previewBuildChanged('003320cf', { commit: '003320CF' })).toBe(false);
    expect(previewBuildChanged('003320cf', { commit: 'ab12cd34' })).toBe(true);
    expect(previewBuildChanged('003320cf', { commit: 'dev' })).toBeNull();
    expect(previewBuildChanged('003320cf', 'ab12cd34')).toBeNull();
    expect(previewBuildChanged('dev', { commit: 'ab12cd34' })).toBeNull();
  });

  it('只清除目前遊戲範圍的 worker 與快取', async () => {
    const base = new URL('http://localhost:4300/app/');
    const unregister = vi.fn(async () => true);
    const registration = {
      scope: base.href,
      active: { scriptURL: new URL('sw.js?v=old', base).href },
      unregister,
    };
    const removeCache = vi.fn(async () => true);
    const view = {
      navigator: { serviceWorker: { getRegistration: vi.fn(async () => registration) } },
      caches: {
        keys: async () => ['ro-%2Fapp%2F-shell-old', 'ro-%2Fapp%2F-assets-old', 'ro-%2Fapp%2F-fonts',
          'ro-%2Fapp%2Fother%2F-shell-old', 'ro-%2F-shell-root', 'other-app'],
        delete: removeCache,
      },
    } as unknown as Window;
    expect(await clearLocalPreviewWorker(view, base)).toBe(true);
    expect(unregister).toHaveBeenCalledOnce();
    expect(removeCache.mock.calls).toEqual([
      ['ro-%2Fapp%2F-shell-old'], ['ro-%2Fapp%2F-assets-old'], ['ro-%2Fapp%2F-fonts'],
    ]);

    registration.scope = new URL('/', base).href;
    expect(await clearLocalPreviewWorker(view, base)).toBe(false);
    expect(unregister).toHaveBeenCalledOnce();
  });

  it('在戰鬥中提示更新，離開後只重整一次', async () => {
    let safe = false;
    let commit = '003320cf';
    const register = vi.fn();
    const reload = vi.fn();
    const setInterval = vi.fn((_check: () => Promise<void>, _ms: number) => 1);
    const fetchVersion = vi.fn(async () => ({ ok: true, json: async () => ({ commit }) }));
    const view = {
      navigator: { serviceWorker: { register, getRegistration: async () => undefined } },
      [['fe', 'tch'].join('')]: fetchVersion,
      location: { reload },
      setInterval,
    };
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { defaultView: view } }],
    });
    const pwa = TestBed.inject(PwaChannel);
    const base = new URL('http://127.0.0.1:4300/');
    await pwa.start(base, () => safe, commit);
    expect(register).not.toHaveBeenCalled();
    expect(fetchVersion).toHaveBeenLastCalledWith(new URL('build-info.json', base), { cache: 'no-store' });
    expect(pwa.previewUpdatePending()).toBe(false);
    const [[check, interval]] = setInterval.mock.calls;
    expect(interval).toBe(15_000);
    commit = 'ab12cd34';
    await check();
    expect(pwa.previewUpdatePending()).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    commit = 'dev';
    await check();
    expect(pwa.previewUpdatePending()).toBe(true);
    safe = true;
    pwa.navigationChanged();
    pwa.navigationChanged();
    await check();
    expect(reload).toHaveBeenCalledOnce();
  });
});
