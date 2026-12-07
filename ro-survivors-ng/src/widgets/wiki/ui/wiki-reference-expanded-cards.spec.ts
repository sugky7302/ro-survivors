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

  it('擴充開啟時百科卡片頁列出巴風特卡片（4147）與獸人英雄卡片（4143）掉落來源，關閉時移除', async () => {
    TestBed.resetTestingModule();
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
    // 武器分頁：巴風特卡片（4147）來自普隆德拉迷宮 巴風特
    const baphometCard = page.querySelector<HTMLElement>('.wk-card[data-card-id="4147"]');
    expect(baphometCard).toBeTruthy();
    expect(baphometCard?.textContent).toContain('普隆德拉迷宮');
    expect(baphometCard?.textContent).toContain('巴風特');

    // 頭飾分頁：獸人英雄卡片（4143）來自獸人村 獸人英雄
    page.querySelector<HTMLElement>('[data-card-slot="headgear"]')!.click();
    fixture.detectChanges();
    const orcHeroCard = page.querySelector<HTMLElement>('.wk-card[data-card-id="4143"]');
    expect(orcHeroCard).toBeTruthy();
    expect(orcHeroCard?.textContent).toContain('獸人村');
    expect(orcHeroCard?.textContent).toContain('獸人英雄');

    // 關閉擴充後，4143 與 4147 不再列入原作掉落索引
    expanded.setEnabled(false);
    fixture.detectChanges();
    expect(page.querySelector('.wk-card[data-card-id="4143"]')).toBeNull();
    page.querySelector<HTMLElement>('[data-card-slot="weapon"]')!.click();
    fixture.detectChanges();
    expect(page.querySelector('.wk-card[data-card-id="4147"]')).toBeNull();
  });
});
