import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHARACTER_STORAGE_KEY, type CharacterV1 } from '@game/characters';
import { MenuAudio } from '@web/adapters/settings';
import { GameLoop } from '@web/adapters/game-session';
import { InputRouter } from '@web/adapters/input';
import { LOCAL_STORAGE_PORT, createBrowserStorage } from '@web/adapters/storage';
import type { PlazaScene } from '@web/adapters/plaza';
import { TownComponent } from './town.component';

const manifest = {
  sprites: {}, icons: {}, sounds: {}, bgm: {}, maps: {}, characters: { bodies: {} }, items: {},
  cards: {}, equipment: { weapons: {} }, str: {}, fxTextures: {}, carts: [],
};

describe('TownComponent 觸控輸入綁定', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('以畫布建立 InputRouter：觸控 pointerdown 能產生意圖', async () => {
    const hero: CharacterV1 = {
      id: 'touch-canvas', slot: 0, name: 'Touch Canvas', job: 'swordsman',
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
    vi.spyOn(GameLoop.prototype, 'start').mockImplementation(() => undefined);
    vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(1);
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('manifest.json')
      ? Response.json(manifest)
      : new Response(null, { status: 404 })));
    const fixture = TestBed.createComponent(TownComponent);
    const town = fixture.componentInstance as unknown as {
      createScene(): PlazaScene;
      input: InputRouter | null;
      canvasRef: { nativeElement: HTMLElement };
    };
    let finishLoading!: () => void;
    const ready = new Promise<void>((resolve) => { finishLoading = resolve; });
    const firstRender = vi.fn();
    vi.spyOn(town, 'createScene').mockReturnValue({
      ready,
      resize: vi.fn(),
      render: firstRender,
      dispose: vi.fn(),
      setPlayerLook: vi.fn(async () => undefined),
      terrainWalkable: vi.fn(() => true),
    } as unknown as PlazaScene);
    try {
      fixture.detectChanges();
      const canvas = town.canvasRef.nativeElement;
      expect(canvas.style.visibility).toBe('hidden');
      expect(firstRender).not.toHaveBeenCalled();
      finishLoading();
      await vi.waitFor(() => expect(town.input).toBeTruthy());
      fixture.detectChanges();
      expect(firstRender).toHaveBeenCalledOnce();
      expect(canvas.style.visibility).toBe('');
      canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 100, bubbles: true }));
      canvas.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch', pointerId: 1, clientX: 156, clientY: 100, bubbles: true }));
      const intent = town.input!.readIntent();
      expect(intent.move.x).toBeCloseTo(1);
    } finally {
      fixture.destroy();
    }
  });
});
