import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it, vi } from 'vitest';

import { CHARACTER_STORAGE_KEY } from '@game/characters';
import { getJobTalents } from '@game/skills';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { TalentCalculatorPageComponent } from '../index';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

vi.mock('three', () => { throw new Error('天賦模擬器不得載入 Three.js'); });
vi.mock('@renderer', () => { throw new Error('天賦模擬器不得載入世界渲染器'); });

function provideTalentRoute() {
  TestBed.configureTestingModule({ providers: [provideRouter([{
    path: 'talents',
    loadComponent: () => import('../index').then((page) => page.TalentCalculatorPageComponent),
  }])] });
}

describe('TalentCalculatorPageComponent', () => {
  it('C9 /talents#sage 與 /talents?job=sage 都開啟單一天賦池', async () => {
    provideTalentRoute();
    const harness = await RouterTestingHarness.create();
    for (const url of ['/talents#sage', '/talents?job=knight', '/talents?job=sage']) {
      const page = await harness.navigateByUrl(url, TalentCalculatorPageComponent);
      expect(page.store.selectedJobId()).toBe(url.includes('sage') ? 'sage' : 'knight');
      const root = harness.routeNativeElement!;
      expect(root.querySelectorAll('ro-talent-tree-board .pool')).toHaveLength(1);
      const cards = root.querySelectorAll('.pool > .card');
      expect(cards).toHaveLength(getJobTalents(page.store.selectedJobId()).length);
      for (const card of cards) expect(card.querySelector('.tag')?.textContent).toBeTruthy();
    }
  });

  it('C9 載入天賦模擬器頁面時不載入 Three.js 或 3D 世界渲染器', async () => {
    provideTalentRoute();
    const harness = await RouterTestingHarness.create('/talents#sage');
    expect(harness.routeNativeElement?.querySelector('ro-talent-tree-board')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('canvas')).toBeNull();
  });
  it('渲染全部 23 個職業切換鈕並支援 50 點模擬、二轉跨分類配點與重置', () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(TalentCalculatorPageComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const jobButtons = el.querySelectorAll('[data-job]');
    expect(jobButtons.length).toBe(23);

    // 切換至二轉騎士並投資分支 0
    const comp = fixture.componentInstance;
    comp.selectJob('knight');
    fixture.detectChanges();
    expect(comp.store.selectedJobId()).toBe('knight');
    expect(comp.isSecond()).toBe(true);

    const b0Node = getJobTalents('knight').find((n) => n.branch === 0 && n.row === 0 && !n.req)!;
    const b1Node = getJobTalents('knight').find((n) => n.branch === 1 && n.row === 0 && !n.req)!;

    expect(comp.store.allocate(b0Node.id)).toBe(true);
    expect(comp.store.spentPoints()).toBe(1);
    expect(comp.store.allocate(b1Node.id)).toBe(true);
    expect(comp.store.spentPoints()).toBe(2);
    expect(comp.store.deallocate(b0Node.id)).toBe(true);
    expect(comp.store.spentPoints()).toBe(1);
    // 一鍵重置
    comp.store.resetCurrentJob();
    expect(comp.store.spentPoints()).toBe(0);
  });
  it('使用原作插值鍵翻譯二轉說明與重點粗體', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(TalentCalculatorPageComponent);
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['talent', 'job', 'skill']);
    fixture.componentInstance.selectJob('knight');
    fixture.detectChanges();
    const rule = (fixture.nativeElement as HTMLElement).querySelector('.rule');
    expect(rule?.textContent).toContain('轉職');
    expect(rule?.querySelector('b')?.textContent).toBe('跨分類配點');
    expect(rule?.textContent).not.toContain('{base}');
  });

  it('左鍵、減點模式、Shift+點擊與右鍵操作皆不改動角色存檔；切換語系即時更新並寫入設定鍵', async () => {
    const storeMap = new Map<string, string>([
      [CHARACTER_STORAGE_KEY, '[{"id":"c1","name":"Hero"}]'],
    ]);
    const write = vi.fn((key: string, value: string) => storeMap.set(key, value));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: LOCAL_STORAGE_PORT,
          useValue: {
            keys: () => [...storeMap.keys()],
            read: (key: string) => storeMap.get(key) ?? null,
            write,
            remove: (key: string) => storeMap.delete(key),
          },
        },
      ],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('es');
    await i18n.preloadDomains(['talent', 'job', 'skill']);
    const fixture = TestBed.createComponent(TalentCalculatorPageComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const comp = fixture.componentInstance;

    const node = getJobTalents(comp.store.selectedJobId()).find((n) => n.row === 0 && !n.req)!;
    const btn = () => el.querySelector<HTMLButtonElement>(`[data-talent-id="${node.id}"]`)!;

    const rankOf = () => comp.store.allocationsByJob()[comp.store.selectedJobId()]?.[node.id];

    expect(btn().querySelector('.status')?.textContent?.trim()).toBe('✕');
    expect(btn().querySelector('.status')?.getAttribute('aria-label')).toBe('Bloqueado');
    // 左鍵加點
    btn().click();
    fixture.detectChanges();
    expect(rankOf()).toBe(1);

    expect(btn().querySelector('.status')?.textContent?.trim()).toBe('✓');
    expect(btn().querySelector('.status')?.getAttribute('aria-label')).toBe('Desbloqueado');
    // Shift+點擊退點
    btn().dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    fixture.detectChanges();
    expect(rankOf()).toBeUndefined();

    // 左鍵加點後以右鍵退點
    btn().click();
    fixture.detectChanges();
    expect(rankOf()).toBe(1);
    btn().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(rankOf()).toBeUndefined();

    // 切換減點模式後點擊可退點
    btn().click();
    fixture.detectChanges();
    comp.store.mode.set('remove');
    fixture.detectChanges();
    btn().click();
    fixture.detectChanges();
    expect(rankOf()).toBeUndefined();

    // 全程絕不寫入角色真實存檔
    expect(write.mock.calls.some(([key]) => key === CHARACTER_STORAGE_KEY)).toBe(false);
    expect(storeMap.get(CHARACTER_STORAGE_KEY)).toBe('[{"id":"c1","name":"Hero"}]');

    // 切換語言時頁面標題、規則、卡片名稱與說明更新並寫入 ro-survivors:settings
    btn().dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    fixture.detectChanges();
    const titleEs = el.querySelector('h1')?.textContent;
    const tipEs = btn().querySelector('small')?.textContent;

    await i18n.setLocale('zh-TW');
    fixture.detectChanges();
    expect(el.querySelector('h1')?.textContent).not.toBe(titleEs);
    expect(btn().querySelector('.status')?.getAttribute('aria-label')).toBe('未解鎖');
    expect(el.querySelector('[data-talent-id="swordsman.0.tempered"]')).toBeNull();
    expect(el.querySelector('[data-talent-id="swordsman.0.bash_dmg"]')).toBeNull();
    expect(el.querySelector('[data-talent-id="swordsman.0.coup"] .tag')?.textContent).toBe('狂擊');
    expect(el.querySelector('[data-talent-id="swordsman.1.auto_berserk"] .tag')?.textContent).toBe('通用');
    expect(btn().querySelector('small')?.textContent).not.toBe(tipEs);
    comp.selectJob('mage');
    fixture.detectChanges();
    expect(el.querySelector('[data-talent-id="mage.0.combustion"] .tag')?.textContent).toBe('火');
    expect(el.querySelector('[data-talent-id="mage.0.firebolt_bolts"] .tag')?.textContent).toBe('火箭術');
    for (const id of ['mage.0.firebolt_dmg', 'mage.0.firewall_cd', 'mage.2.storm_area', 'mage.2.arcane_power']) {
      expect(el.querySelector('[data-talent-id="' + id + '"]')).toBeNull();
      expect(comp.store.allocate(id)).toBe(false);
    }
    expect(comp.store.spentPoints()).toBe(0);
    expect(JSON.parse(storeMap.get('ro-survivors:settings') ?? '{}')).toMatchObject({ lang: 'zh-TW' });
  });

});
