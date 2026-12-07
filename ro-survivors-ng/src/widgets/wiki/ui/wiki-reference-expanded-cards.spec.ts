import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ExpandedContentSetting } from '@features/settings';
import { AssetManifestService } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { describe, expect, it } from 'vitest';
import { WikiDialogComponent } from './wiki-dialog.component';

describe('WikiReferenceComponent 原作卡片擴充異常狀態顯示（E3 方案 A）', () => {
  it('擴充內容開啟時，#4024 浮游生物卡片於原本效果下方顯示帶「擴充」標籤的睡眠行，關閉時隱藏', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AssetManifestService, useValue: { base: () => 'assets/', load: async () => ({ sprites: {} }) } },
      ],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    const expanded = TestBed.inject(ExpandedContentSetting);
    expanded.setEnabled(true);

    const fixture = TestBed.createComponent(WikiDialogComponent);
    fixture.componentRef.setInput('initialSection', 'cards');
    fixture.detectChanges();

    const page: HTMLElement = fixture.nativeElement.querySelector('.wk-detail');
    const plankton = page.querySelector<HTMLElement>('.wk-card[data-card-id="4024"]');
    expect(plankton).toBeTruthy();

    const extra = plankton?.querySelector('.wk-exp-extra');
    expect(extra).toBeTruthy();
    expect(extra?.querySelector('.wk-exp')?.textContent?.trim()).toBe('擴充');
    expect(extra?.textContent).toContain('攻擊時 +5% 機率令目標睡眠');

    // 關閉擴充內容後，該行完全隱藏且保留原本卡片加成
    expanded.setEnabled(false);
    fixture.detectChanges();
    const planktonOff = page.querySelector<HTMLElement>('.wk-card[data-card-id="4024"]');
    expect(planktonOff).toBeTruthy();
    expect(planktonOff?.querySelector('.wk-exp-extra')).toBeNull();
  });
});
