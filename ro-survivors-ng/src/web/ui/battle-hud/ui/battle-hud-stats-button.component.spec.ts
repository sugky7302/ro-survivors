import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@web/adapters/locale';
import { BattleHudStatsButtonComponent } from './battle-hud-stats-button.component';
import { describe, expect, it, vi } from 'vitest';

/** 建立指定開關狀態的角色資訊按鈕。 */
async function open(open = false) {
  await TestBed.configureTestingModule({ imports: [BattleHudStatsButtonComponent] }).compileComponents();
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  const fixture = TestBed.createComponent(BattleHudStatsButtonComponent);
  fixture.componentRef.setInput('open', open);
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

describe('戰鬥 HUD 角色資訊按鈕', () => {
  it('顯示角色資訊字樣與 C 鍵提示，aria-expanded 反映視窗狀態', async () => {
    const { fixture, root } = await open(true);
    const button = root.querySelector<HTMLButtonElement>('[data-testid="hud-stats-button"]')!;
    expect(button.getAttribute('aria-label')).toBe(TestBed.inject(TranslateService).t('battle.stats.button'));
    expect(button.getAttribute('aria-keyshortcuts')).toBe('C');
    expect(button.id).toBe('hud-stats-btn');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.querySelector('kbd')?.textContent?.trim()).toBe('C');

    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('點擊時送出 toggle，host 不產生額外盒子（維持原本排版）', async () => {
    const { fixture, root } = await open();
    const toggle = vi.fn();
    fixture.componentInstance.toggle.subscribe(toggle);
    root.querySelector<HTMLButtonElement>('[data-testid="hud-stats-button"]')!.click();
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(getComputedStyle(root).display).toBe('contents');
  });
});
