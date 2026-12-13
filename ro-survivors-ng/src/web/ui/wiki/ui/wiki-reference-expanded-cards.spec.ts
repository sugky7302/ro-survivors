import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { AssetManifestService } from '@web/adapters/assets';
import { WIKI_TRANSLATION_DOMAINS } from '../model/wiki-translations';
import { TranslateService } from '@web/adapters/locale';
import { describe, expect, it } from 'vitest';
import { WikiDialogComponent } from './wiki-dialog.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

describe('WikiReferenceComponent 原作卡片擴充異常狀態顯示（E3 方案 A）', () => {
  it('擴充內容開啟時，#4024 浮游生物卡片於原本效果下方顯示睡眠行（不標「擴充」），關閉時隱藏', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AssetManifestService, useValue: { manifest: () => null, base: () => 'assets/', load: async () => ({ sprites: {} }) } },
      ],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(WIKI_TRANSLATION_DOMAINS);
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
    expect(extra?.querySelector('.wk-exp')).toBeNull();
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
        { provide: AssetManifestService, useValue: { manifest: () => null, base: () => 'assets/', load: async () => ({ sprites: {} }) } },
      ],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(WIKI_TRANSLATION_DOMAINS);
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

    // 武器分頁：冰暴騎士卡片（4318）不帶「擴充」標籤、RO 原效果文字且列出玩具工廠 冰暴騎士掉落來源
    page.querySelector<HTMLElement>('[data-card-slot="weapon"]')!.click();
    fixture.detectChanges();
    const stormyCard = page.querySelector<HTMLElement>('.wk-card[data-card-id="4318"]');
    expect(stormyCard).toBeTruthy();
    expect(stormyCard?.querySelector('.wk-exp')).toBeNull();
    expect(stormyCard?.querySelector('img')?.getAttribute('src')).toBe('expansion/cards/4318.png');
    expect(stormyCard?.textContent).toContain('冰暴騎士卡片');
    expect(stormyCard?.textContent).toContain('攻擊時 +20% 機率令目標冰凍');
    expect(stormyCard?.textContent).toContain('玩具工廠');
    expect(stormyCard?.textContent).toContain('冰暴騎士');

    // 鎧甲分頁：卡崙卡片（4324）不帶「擴充」標籤、RO 原效果文字且列出玩具工廠 卡崙掉落來源
    page.querySelector<HTMLElement>('[data-card-slot="armor"]')!.click();
    fixture.detectChanges();
    const garmCard = page.querySelector<HTMLElement>('.wk-card[data-card-id="4324"]');
    expect(garmCard).toBeTruthy();
    expect(garmCard?.querySelector('.wk-exp')).toBeNull();
    expect(garmCard?.querySelector('img')?.getAttribute('src')).toBe('expansion/cards/4324.png');
    expect(garmCard?.textContent).toContain('卡崙卡片');
    expect(garmCard?.textContent).toContain('受到近戰攻擊時 +50% 機率令攻擊者冰凍');
    expect(garmCard?.textContent).toContain('玩具工廠');
    expect(garmCard?.textContent).toContain('卡崙');

    // 關閉擴充後，4143、4147、4318 與 4324 均不再列入百科索引
    expanded.setEnabled(false);
    fixture.detectChanges();
    expect(page.querySelector('.wk-card[data-card-id="4324"]')).toBeNull();
    page.querySelector<HTMLElement>('[data-card-slot="headgear"]')!.click();
    fixture.detectChanges();
    expect(page.querySelector('.wk-card[data-card-id="4143"]')).toBeNull();
    page.querySelector<HTMLElement>('[data-card-slot="weapon"]')!.click();
    fixture.detectChanges();
    expect(page.querySelector('.wk-card[data-card-id="4147"]')).toBeNull();
    expect(page.querySelector('.wk-card[data-card-id="4318"]')).toBeNull();
  });
});
