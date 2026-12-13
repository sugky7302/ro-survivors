import { ElementRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuAudio } from '@web/adapters/settings';
import type { AssetManifest } from '@web/adapters/assets';
import { InputRouter } from '@web/adapters/input';
import { warmAssets } from '@web/adapters/pwa';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { TownEngine } from '@game/stages';
import { TownComponent } from './town.component';

function createTown() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      { provide: LOCAL_STORAGE_PORT, useValue: createBrowserStorage(() => sessionStorage) },
      { provide: MenuAudio, useValue: { playUi: vi.fn() } },
    ],
  });
  return TestBed.createComponent(TownComponent);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

afterEach(() => vi.unstubAllGlobals());

describe('TownComponent 離開廣場', () => {
  it('B7 離開廣場後停止場景與輸入，關閉對話框並取消已啟動和待啟動的預載', async () => {
    // main Ws 關閉視窗與場景後呼叫 w3，w3 發出 {t:"warm-stop"}。
    const fixture = createTown();
    const town = fixture.componentInstance;
    const input = new InputRouter(window, { gamepadEnabled: false });
    const dispose = vi.fn();
    const stop = vi.fn();
    const dialog = document.createElement('dialog');
    const close = vi.fn(() => { dialog.open = false; });
    dialog.close = close;
    dialog.open = true;
    town['input'] = input;
    town['scene'] = { dispose } as unknown as NonNullable<TownComponent['scene']>;
    town['loop'] = { stop } as unknown as NonNullable<TownComponent['loop']>;
    town['dialogRef'] = new ElementRef(dialog);
    town['activeWindow'].set('character');

    const postMessage = vi.fn();
    const registration = { active: { postMessage } };
    const pendingWorker = deferred<typeof registration>();
    const serviceWorker = { ready: Promise.resolve(registration), controller: { postMessage } };
    const oldWorker = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });
    try {
      const manifest = { maps: { prontera_plaza: 'maps/prontera_plaza/map.json' } } as unknown as AssetManifest;
      warmAssets(manifest, ['prontera_plaza']);
      await serviceWorker.ready;
      expect(postMessage).toHaveBeenCalledWith({ t: 'warm', urls: ['assets/maps/prontera_plaza/map.json'] });
      serviceWorker.ready = pendingWorker.promise;
      warmAssets(manifest, ['prontera_plaza']);

      input.attach();
      const key = () => new KeyboardEvent('keydown', { code: 'KeyD', cancelable: true });
      expect(window.dispatchEvent(key())).toBe(false);
      expect(input.readIntent().move.x).toBe(1);
      fixture.destroy();
      pendingWorker.resolve(registration);
      await pendingWorker.promise;

      expect(window.dispatchEvent(key())).toBe(true);
      expect(input.readIntent().move.x).toBe(0);
      expect(stop).toHaveBeenCalledOnce();
      expect(dispose).toHaveBeenCalledOnce();
      expect(close).toHaveBeenCalledOnce();
      expect(dialog.open).toBe(false);
      expect(town['activeWindow']()).toBeNull();
      expect(postMessage.mock.calls).toEqual([
        [{ t: 'warm', urls: ['assets/maps/prontera_plaza/map.json'] }],
        [{ t: 'warm-stop' }],
      ]);
    } finally {
      input.detach();
      if (oldWorker) Object.defineProperty(navigator, 'serviceWorker', oldWorker);
      else Reflect.deleteProperty(navigator, 'serviceWorker');
    }
  });

  it('B7 離開時中止行走網格請求，丟棄遲到的結果', async () => {
    const fixture = createTown();
    const town = fixture.componentInstance;
    const engine = new TownEngine(4096, 4096, [], () => true);
    const snap = vi.spyOn(engine, 'snapToWalkable');
    town['engine'] = engine;
    const body = deferred<ArrayBuffer>();
    const fetchAsset = vi.fn<typeof fetch>()
      .mockResolvedValue({ ok: true, arrayBuffer: () => body.promise } as Response);
    vi.stubGlobal('fetch', fetchAsset);

    const loaded = town['snapWalkGrid']();
    const signal = fetchAsset.mock.calls[0]?.[1]?.signal;
    expect(signal?.aborted).toBe(false);
    await Promise.resolve();
    fixture.destroy();
    expect(signal?.aborted).toBe(true);

    body.resolve(new ArrayBuffer(128 * 128));
    await loaded;
    expect(snap).not.toHaveBeenCalled();
  });
});
