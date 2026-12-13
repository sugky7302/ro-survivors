import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHARACTER_STORAGE_KEY, type CharacterV1 } from '@game/characters';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { MenuAudio } from '@web/adapters/settings';
import { GameLoop } from '@web/adapters/game-session';
import { LOCAL_STORAGE_PORT, createBrowserStorage } from '@web/adapters/storage';
import type { PlazaScene } from '@web/adapters/plaza';
import { TownComponent } from './town.component';

const manifest = {
  sprites: {}, icons: {}, sounds: {}, bgm: {}, maps: {}, characters: { bodies: {} }, items: {},
  cards: {}, equipment: { weapons: {} }, str: {}, fxTextures: {}, carts: [],
};

describe('廣場 FPS 設定', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('迴圈啟動前套用已有設定，並立即接受限速與停用限速的變更', async () => {
    const hero: CharacterV1 = {
      id: 'fps-test', slot: 0, name: 'FPS Test', job: 'swordsman',
      look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 }, record: {},
    };
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: LOCAL_STORAGE_PORT, useValue: storage },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ characterId: hero.id }) } } },
        { provide: MenuAudio, useValue: { playUi: vi.fn() } },
      ],
    });
    const fps = vi.spyOn(GameLoop.prototype, 'setFpsLimit');
    const start = vi.spyOn(GameLoop.prototype, 'start');
    vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(1);
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('manifest.json')
      ? Response.json(manifest)
      : new Response(null, { status: 404 })));
    const preferences = TestBed.inject(PlayerPreferencesRepository);
    preferences.patch({ fpsCap: true, fpsLimit: 30 });
    const fixture = TestBed.createComponent(TownComponent);
    const town = fixture.componentInstance as unknown as { createScene(): PlazaScene };
    const scene = {
      ready: Promise.resolve(),
      resize: vi.fn(),
      render: vi.fn(),
      dispose: vi.fn(),
      setPlayerLook: vi.fn(async () => undefined),
    } as unknown as PlazaScene;
    vi.spyOn(town, 'createScene').mockReturnValue(scene);
    try {
      fixture.detectChanges();
      await vi.waitFor(() => expect(start).toHaveBeenCalledOnce());
      expect(fps).toHaveBeenCalledWith(30);
      expect(fps.mock.invocationCallOrder[0]).toBeLessThan(start.mock.invocationCallOrder[0]);

      preferences.patch({ fpsLimit: 120 });
      TestBed.tick();
      expect(fps).toHaveBeenLastCalledWith(120);
      preferences.patch({ fpsCap: false });
      TestBed.tick();
      expect(fps).toHaveBeenLastCalledWith(0);
    } finally {
      fixture.destroy();
    }
  });
});
