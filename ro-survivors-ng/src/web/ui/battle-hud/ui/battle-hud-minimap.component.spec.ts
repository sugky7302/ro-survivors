import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@web/adapters/locale';
import { afterEach, describe, expect, it } from 'vitest';
import type { MinimapView } from '../model/battle-hud.view';
import { BattleHudMinimapComponent, MINIMAP_OPEN_KEY } from './battle-hud-minimap.component';

const VIEW: MinimapView = {
  width: 100, height: 100, playerX: 50, playerY: 50, facingX: 1, facingY: 0,
  imageUrl: '', areaName: '測試', coordX: 1, coordY: 2, dots: [], chests: [],
};

/** 建立小地圖元件。 */
async function create() {
  await TestBed.configureTestingModule({ imports: [BattleHudMinimapComponent] }).compileComponents();
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  const fixture = TestBed.createComponent(BattleHudMinimapComponent);
  fixture.componentRef.setInput('minimap', VIEW);
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

describe('戰鬥小地圖開關', () => {
  afterEach(() => localStorage.removeItem(MINIMAP_OPEN_KEY));

  it('預設開啟；按 × 關閉後只剩地圖圖示，再按圖示重新開啟', async () => {
    const { fixture, root } = await create();
    expect(root.querySelector('[data-testid="hud-minimap"]')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('[data-testid="hud-minimap-close"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="hud-minimap"]')).toBeNull();
    expect(localStorage.getItem(MINIMAP_OPEN_KEY)).toBe('0');
    root.querySelector<HTMLButtonElement>('[data-testid="hud-minimap-open"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="hud-minimap"]')).not.toBeNull();
    expect(localStorage.getItem(MINIMAP_OPEN_KEY)).toBe('1');
  });

  it('記住上次關閉的選擇', async () => {
    localStorage.setItem(MINIMAP_OPEN_KEY, '0');
    const { root } = await create();
    expect(root.querySelector('[data-testid="hud-minimap"]')).toBeNull();
    expect(root.querySelector('[data-testid="hud-minimap-open"]')).not.toBeNull();
  });
});
