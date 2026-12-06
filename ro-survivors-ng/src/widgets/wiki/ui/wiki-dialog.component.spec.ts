import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ACHIEVEMENT_CATALOG, ACHIEVEMENT_CATEGORIES } from '@entities/achievement';
import { COSMETIC_KILL_GOAL } from '@entities/cosmetics';
import { getRefineMultiplier, getRefineSuccessRate } from '@entities/item';
import { getJob } from '@entities/job';
import { PET_CATALOG, PET_INTIMACY_TIERS } from '@entities/pet';
import { chestCost } from '@entities/run-item';
import { STAGES } from '@entities/stage';
import { AssetManifestService } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { expect, it } from 'vitest';
import type { WikiSectionId } from '../model/wiki.catalog';
import { WikiDialogComponent } from './wiki-dialog.component';

it('E 寵物章依原作 it() 與 Re() 格式化掉落率與加成倍率', async () => {
  const fixture = TestBed.createComponent(WikiDialogComponent);
  const wiki = fixture.componentInstance;
  const i18n = TestBed.inject(TranslateService);

  await i18n.setLocale('es');
  expect(wiki.petEggArgs()).toEqual({ 0: '0,10%', 1: '1,0%' });
  expect(wiki.petIntimacyArgs()).toEqual({ 0: '200', 1: '1,5', 2: '5' });

  await i18n.setLocale('zh-TW');
  expect(wiki.petEggArgs()).toEqual({ 0: '0.10%', 1: '1.0%' });
  expect(wiki.petIntimacyArgs()).toEqual({ 0: '200', 1: '1.5', 2: '5' });
});

it('百科顯示單機廣場 NPC、寵物親密度及成就點數', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AssetManifestService, useValue: { base: () => 'assets/', load: async () => ({ sprites: {} }) } },
    ],
  });
  const fixture = TestBed.createComponent(WikiDialogComponent);
  const element: HTMLElement = fixture.nativeElement;
  await TestBed.inject(TranslateService).setLocale('zh-TW');

  fixture.detectChanges();
  expect(element.querySelectorAll('.wk-nav-card')).toHaveLength(20);
  expect(element.querySelectorAll('.wk-step-card')).toHaveLength(7);
  expect(element.querySelector('.wk-banner h3')?.textContent).toContain('歡迎來到圖書館');

  fixture.componentRef.setInput('initialSection', 'stages');
  fixture.detectChanges();
  expect(element.querySelectorAll('.wk-stage')).toHaveLength(STAGES.filter(({ season }) => !season).length);
  expect(element.querySelector('.wk-stage-mvp canvas')).not.toBeNull();

  fixture.componentRef.setInput('initialSection', 'plaza');
  fixture.detectChanges();
  expect(element.querySelectorAll('.wk-npc')).toHaveLength(12);
  expect(element.querySelector('.wk-npc')?.textContent).toContain('遠征隊長');
  expect(element.textContent).toContain('每個角色可儲存 3 組預設組合');
  expect(element.textContent).not.toContain('需要帳號');
  expect(element.textContent).toContain('武器商人');
  expect(element.textContent).toContain('卡普拉點數');
  expect(element.textContent).not.toContain('排行榜');

  fixture.componentRef.setInput('initialSection', 'pets');
  fixture.detectChanges();
  expect(element.querySelectorAll('.wk-pet')).toHaveLength(PET_CATALOG.filter(({ secret }) => !secret).length);
  expect(element.querySelectorAll('.wk-compact tbody tr')).toHaveLength(PET_INTIMACY_TIERS.length);
  expect(element.querySelectorAll('.wk-compact tbody th')[1].textContent?.trim()).toBe('Cordial');
  expect(element.querySelector('.wk-pet.evo .wk-pet-how')?.textContent).toContain('進化');

  fixture.componentRef.setInput('initialSection', 'more');
  fixture.detectChanges();
  expect(COSMETIC_KILL_GOAL).toBe(200);
  expect(element.textContent).toContain(`擊敗每個關卡首領 ${COSMETIC_KILL_GOAL} 次`);
  const rows = element.querySelectorAll<HTMLTableRowElement>('.wk-compact tbody tr');
  expect(rows).toHaveLength(ACHIEVEMENT_CATEGORIES.length);
  const firstCategory = ACHIEVEMENT_CATALOG.filter(({ category }) => category === ACHIEVEMENT_CATEGORIES[0].id);
  expect(rows[0].cells[1].textContent?.trim()).toBe(String(firstCategory.length));
  expect(rows[0].cells[2].textContent?.trim()).toBe(String(firstCategory.reduce((sum, { points }) => sum + points, 0)));
});

async function openWikiSection(section: WikiSectionId) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AssetManifestService, useValue: { base: () => 'assets/', load: async () => ({ sprites: {} }) } },
    ],
  });
  const fixture = TestBed.createComponent(WikiDialogComponent);
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  fixture.componentRef.setInput('initialSection', section);
  fixture.detectChanges();
  const page: HTMLElement = fixture.nativeElement.querySelector('.wk-detail');
  return {
    page,
    text: (selector: string) => page.querySelector(selector)?.textContent?.trim(),
    set: (selector: string, value: number) => {
      const element = page.querySelector<HTMLInputElement>(selector)!;
      element.value = String(value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    },
    click: (selector: string) => {
      page.querySelector<HTMLElement>(selector)!.click();
      fixture.detectChanges();
    },
  };
}

it('怎麼玩章顯示操作表、開局提示與升級數值', async () => {
  const wiki = await openWikiSection('start');
  expect(wiki.page.querySelectorAll('.wk-table tbody tr')).toHaveLength(4);
  expect(wiki.text('.wk-table tbody tr:first-child')).toContain('觸控搖桿');
  expect(wiki.text('.wk-tip.good')).toContain('30 秒');
  expect([...wiki.page.querySelectorAll('.wk-run-levels b')].map((cell) => cell.textContent)).toEqual(['+3%', '+0.5%', '30%', '3']);
  expect(wiki.page.textContent).not.toContain('並認識其他玩家');
});

it('素質章更新詠唱時間，並列出各段升級費用', async () => {
  const wiki = await openWikiSection('stats');
  expect(wiki.text('.wk-table tbody tr:first-child')).toMatch(/1\s*→\s*2\s*2\s*2/);
  wiki.set('#wk-s-dex', 50);
  expect(wiki.text('#wk-calc-out')).toContain('單體詠唱');
  expect(wiki.text('#wk-calc-out')).toContain('3.33 s');
  expect(wiki.page.querySelectorAll('#wk-calc-out .wk-out-group')).toHaveLength(3);
});

it('傷害章顯示威力表，調整本局等級會提高打擊預估值', async () => {
  const wiki = await openWikiSection('damage');
  const hit = wiki.text('#wk-hit-out .wk-hit-big b');
  expect(wiki.text('.wk-table tbody tr:first-child')).toBe('0×1×1.25×1');
  expect(wiki.text('#wk-hit-out')).toContain('一般打擊');
  wiki.set('#wk-hit-runlv', 30);
  expect(wiki.text('#wk-hit-out .wk-hit-big b')).not.toBe(hit);
  expect(wiki.page.querySelectorAll('.wk-chart polyline')).toHaveLength(3);
});

it('收益遞減章切換曲線後依 DEF 與怪物等級顯示結果', async () => {
  const wiki = await openWikiSection('curves');
  expect(wiki.text('#wk-curve-read b')).toBe('50%');
  wiki.click('[data-curve="def"]');
  wiki.set('#wk-cv', 80);
  expect(wiki.text('#wk-curve-read b')).toBe('−50%');
  wiki.click('[data-curve="exp"]');
  wiki.set('#wk-cv', 8);
  expect(wiki.text('#wk-curve-read b')).toBe('1%');
  expect(wiki.page.querySelectorAll('.wk-table tbody tr')).toHaveLength(20);
});

it('防禦章分別顯示受擊和迴避期望值', async () => {
  const wiki = await openWikiSection('survival');
  expect(wiki.text('#wk-d-out .wk-hit-big b')).toBe('56');
  expect(wiki.text('#wk-d-out .good b')).toBe('53.2');
  wiki.set('#wk-d-flee', 50);
  expect(wiki.text('#wk-d-out .good b')).toBe('28');
  expect(wiki.page.querySelectorAll('.wk-table tbody tr')).toHaveLength(5);
});

it('本局章列出寶箱價格、單機難度範圍和累積升級', async () => {
  const wiki = await openWikiSection('run');
  expect(wiki.text('.wk-chips .wk-chip:nth-child(2) b')).toBe(String(chestCost(1)) + ' z');
  const firstDifficulty = wiki.page.querySelector<HTMLTableRowElement>('.wk-table tbody tr')!;
  expect(wiki.text('.wk-table thead th:nth-child(2)')).toBe('範圍');
  expect(firstDifficulty.cells[1].textContent?.trim()).toBe('×1 – ×3.5');
  expect(firstDifficulty.cells[2].textContent?.trim()).toBe('+30%');
  expect(wiki.page.textContent).toContain('累積升級');
  expect(wiki.page.textContent).not.toContain('隊長');
});

it('神祇章切換職業與階級時更新效果及神器清單', async () => {
  const wiki = await openWikiSection('deity');
  expect(wiki.text('[data-dsk="bash"] li')).toContain('20%');
  wiki.set('#wk-deity-rank', 4);
  expect(wiki.text('[data-dsk="bash"] li')).toContain('80%');
  expect(wiki.page.querySelectorAll('.wk-item')).toHaveLength(13);
  wiki.click('[data-deity-job="mage"]');
  expect(wiki.page.querySelector('[data-dsk="firebolt"]')).toBeTruthy();
});

it('職業章切換到騎士後顯示來源職業、生命與坐騎', async () => {
  const wiki = await openWikiSection('jobs');
  expect(wiki.text('#wk-job-detail .wk-bar b')).toBe(String(getJob('swordsman')?.hp));
  wiki.click('[data-job="knight"]');
  expect(wiki.text('#wk-job-detail .wk-bar b')).toBe(String(getJob('knight')?.hp));
  expect(wiki.text('#wk-job-detail')).toContain('坐騎大嘴鳥');
  expect(wiki.text('#wk-job-detail')).toContain('劍士');
});

it('裝備章顯示階級說明與各級精煉礦石、成功率與強度', async () => {
  const wiki = await openWikiSection('gear');
  expect(wiki.page.textContent).toContain('階級與基礎強度');
  const last = wiki.page.querySelector<HTMLTableRowElement>('#wk-refine tbody tr:last-child')!;
  expect(last.cells[2].textContent?.trim()).toBe(getRefineSuccessRate(10) + '%');
  expect(last.cells[3].textContent?.trim()).toBe('×' + Number(getRefineMultiplier(10).toFixed(2)));
  expect(wiki.page.textContent).not.toContain('伺服器');
});
