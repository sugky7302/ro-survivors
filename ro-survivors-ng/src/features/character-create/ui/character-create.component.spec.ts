import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AssetManifestService, sharedSpriteLoader, type SpriteAsset } from '@shared/lib/assets';
import { expect, it, vi } from 'vitest';
import { CharacterCreateComponent } from './character-create.component';

it('B3 建立角色的預覽可繪製八方向與六種動作，取消不建立角色', async () => {
  const actions = ['idle', 'walk', 'ready', 'attack', 'cast', 'sit'];
  const art: SpriteAsset = {
    image: document.createElement('canvas'),
    data: {
      frames: Array.from({ length: 48 }, (_, index) => [index, 0, 2, 4]),
      actions: Object.fromEntries(actions.map((action, actionIndex) => [
        action, { delay: 100, dirs: Array.from({ length: 8 }, (_, direction) => [actionIndex * 8 + direction]) },
      ])),
    },
  };
  const load = vi.spyOn(sharedSpriteLoader, 'load').mockResolvedValue(art);
  const manifest = { characters: { bodies: { swordsman: { m: { json: 'body.json', palettes: 1 } } }, heads: { m: {}, f: {} } } };
  TestBed.configureTestingModule({ providers: [{
    provide: AssetManifestService, useValue: { load: async () => manifest, manifest: () => manifest, base: () => 'assets/', loading: signal(false) },
  }] });
  const drawImage = vi.fn();
  const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage, clearRect: vi.fn(), imageSmoothingEnabled: true,
  } as unknown as CanvasRenderingContext2D);
  const originalShow = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.open = false; } });
  try {
    const fixture = TestBed.createComponent(CharacterCreateComponent);
    fixture.componentRef.setInput('slot', 2);
    fixture.componentRef.setInput('characters', []);
    const created = vi.fn();
    const cancelled = vi.fn();
    fixture.componentInstance.created.subscribe(created);
    fixture.componentInstance.cancelled.subscribe(cancelled);
    fixture.detectChanges();
    await vi.waitFor(() => expect(drawImage).toHaveBeenCalled());
    const root: HTMLElement = fixture.nativeElement;
    const [left, pose, right] = root.querySelectorAll<HTMLButtonElement>('.preview-col button');
    const assertFrame = (index: number) => expect(drawImage.mock.calls.at(-1)?.[1]).toBe(index);
    assertFrame(0);
    for (let direction = 1; direction <= 8; direction++) {
      left.click();
      fixture.detectChanges();
      assertFrame(direction % 8);
    }
    right.click();
    fixture.detectChanges();
    assertFrame(7);
    for (let action = 1; action <= actions.length; action++) {
      pose.click();
      fixture.detectChanges();
      assertFrame((action % actions.length) * 8 + 7);
    }
    root.querySelectorAll<HTMLButtonElement>('[roWindowFooter] button')[1].click();
    expect(cancelled).toHaveBeenCalledOnce();
    expect(created).not.toHaveBeenCalled();
    fixture.destroy();
  } finally {
    load.mockRestore();
    context.mockRestore();
    for (const [key, descriptor] of [['showModal', originalShow], ['close', originalClose]] as const) {
      if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, key, descriptor);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
    }
  }
});
