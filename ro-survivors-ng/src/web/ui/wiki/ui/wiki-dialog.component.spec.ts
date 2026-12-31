import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  ACHIEVEMENT_CATALOG, ACHIEVEMENT_CATEGORIES, COSMETIC_KILL_GOAL, PET_CATALOG, PET_INTIMACY_TIERS,
} from '@game/inventory';
import { baseExperienceToNext } from '@game/characters';
import { FORGE_STEPS, rarityProbabilities } from '@game/equipment';
import { getCardById, chestCost } from '@game/items';
import { getJob } from '@game/jobs';
import { SKILL_TYPE_WIKI_META } from '@game/skills';
import { listStages, STAGES } from '@game/stages';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { AssetManifestService } from '@web/adapters/assets';
import { WIKI_TRANSLATION_DOMAINS } from '../model/wiki-translations';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { expect, it, vi } from 'vitest';
import type { WikiSectionId } from '../model/wiki.catalog';
import { WikiDialogComponent } from './wiki-dialog.component';

useLocaleFixtures();

it.each(['pets', 'more'] as const)('從標題畫面開啟 %s 章節時顯示服務不可用的原因', async (section) => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(WikiDialogComponent);
  const i18n = TestBed.inject(TranslateService);
  await i18n.preloadDomains(WIKI_TRANSLATION_DOMAINS);
  await i18n.setLocale('zh-TW');
  fixture.componentRef.setInput('initialSection', section);
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  const shortcut = root.querySelector('ro-npc-shortcut');
  expect(shortcut?.querySelector('button')?.disabled).toBe(true);
  expect(shortcut?.textContent).toContain('進入城鎮後才能使用這項服務。');

  fixture.componentRef.setInput('availableNpcIds', new Set(['librarian']));
  fixture.detectChanges();

  expect(shortcut?.querySelector('button')?.disabled).toBe(true);
  expect(shortcut?.textContent).toContain('目前城鎮未提供這項服務。');
});

it('E 寵物章依原作 it() 與 Re() 格式化掉落率與加成倍率', async () => {
  const fixture = TestBed.createComponent(WikiDialogComponent);
  const wiki = fixture.componentInstance;
  const i18n = TestBed.inject(TranslateService);

  await i18n.setLocale('es');
  expect(wiki.petEggArgs()).toEqual({ 0: '0,10%', 1: '1,0%' });
  expect(wiki.petIntimacyArgs()).toEqual({ 0: '200', 1: '1,5', 2: '5' });

  await i18n.preloadDomains(WIKI_TRANSLATION_DOMAINS);
  await i18n.setLocale('zh-TW');
  expect(wiki.petEggArgs()).toEqual({ 0: '0.10%', 1: '1.0%' });
  expect(wiki.petIntimacyArgs()).toEqual({ 0: '200', 1: '1.5', 2: '5' });
});

it('百科顯示單機廣場 NPC、寵物親密度及成就點數', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AssetManifestService, useValue: { resolveUrl: (path: string) => `assets/${path}`, manifest: () => null, base: () => 'assets/', load: async () => ({ sprites: {} }) } },
    ],
  });
  const fixture = TestBed.createComponent(WikiDialogComponent);
  const element: HTMLElement = fixture.nativeElement;
  await TestBed.inject(TranslateService).preloadDomains(WIKI_TRANSLATION_DOMAINS);
  await TestBed.inject(TranslateService).setLocale('zh-TW');

  fixture.detectChanges();
  expect(element.querySelector('.ro-window-close')?.getAttribute('aria-label')).toBeTruthy();
  expect(element.querySelectorAll('.wk-nav-card')).toHaveLength(23);
  expect(element.querySelector('[data-section="collection"]')?.textContent).toContain('收藏商店專屬');
  expect(element.querySelectorAll('.wk-step-card')).toHaveLength(7);
  expect(element.querySelector('.wk-banner h3')?.textContent).toContain('歡迎來到圖書館');

  fixture.componentRef.setInput('initialSection', 'stages');
  fixture.detectChanges();
  const expanded = TestBed.inject(ExpandedContentSetting);
  expect(element.querySelectorAll('.wk-stage')).toHaveLength(
    listStages(expanded.enabled()).filter(({ season }) => !season).length,
  );
  expect(element.querySelector('.wk-stage-mvp canvas')).not.toBeNull();
  expanded.setEnabled(true);
  fixture.detectChanges();
  const stages = [...element.querySelectorAll('.wk-stage')];
  const pyramid = stages.find((stage) => stage.textContent?.includes('夢羅克金字塔'))!;
  const maze = stages.at(-1)!;
  expect(maze.textContent).toContain('擴充');
  expect(maze.classList.contains('soon')).toBe(false);
  expect(pyramid.textContent).toContain('夢羅克金字塔');
  expect(pyramid.textContent).not.toContain('擴充');
  expect(pyramid.textContent).toContain('GS 530');
  expect(pyramid.classList.contains('soon')).toBe(false);
  expanded.setEnabled(false);
  fixture.detectChanges();
  expect([...element.querySelectorAll('.wk-stage')].find((stage) => stage.textContent?.includes('夢羅克金字塔'))?.classList.contains('soon')).toBe(false);
  expect(element.querySelector('.wk-stages')?.textContent).not.toContain('擴充');
  expanded.setEnabled(true);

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
  expect(element.querySelectorAll('.wk-table tbody tr')).toHaveLength(PET_INTIMACY_TIERS.length);
  expect(element.querySelectorAll('.wk-table tbody th')[1].textContent?.trim()).toBe('親密');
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

/** 開啟指定百科章節，並提供操作搜尋欄與內容區的方法。 */
async function openWikiSection(section: WikiSectionId) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AssetManifestService, useValue: { resolveUrl: (path: string) => `assets/${path}`, manifest: () => null, base: () => 'assets/', load: async () => ({ sprites: {} }) } },
    ],
  });
  const fixture = TestBed.createComponent(WikiDialogComponent);
  const i18n = TestBed.inject(TranslateService);
  await i18n.preloadDomains(WIKI_TRANSLATION_DOMAINS);
  await i18n.setLocale('zh-TW');
  fixture.componentRef.setInput('initialSection', section);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const page = root.querySelector<HTMLElement>('.wk-detail')!;
  return {
    page,
    root,
    search: (query: string) => {
      const input = root.querySelector<HTMLInputElement>('input[type="search"]')!;
      input.value = query;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    },
    open: (section: WikiSectionId) => {
      fixture.componentRef.setInput('initialSection', section);
      fixture.detectChanges();
    },
    text: (selector: string) => page.querySelector(selector)?.textContent?.trim(),
    set: (selector: string, value: number) => {
      const element = page.querySelector<HTMLInputElement>(selector)!;
      element.value = String(value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    },
    click: (selector: string) => {
      root.querySelector<HTMLElement>(selector)!.click();
      fixture.detectChanges();
    },
    job: (value: string) => {
      const select = root.querySelector<HTMLSelectElement>('[data-wiki-job]')!;
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      fixture.detectChanges();
    },
  };
}

it('怎麼玩章顯示操作表、開局提示與升級數值', async () => {
  const wiki = await openWikiSection('start');
  expect(wiki.page.querySelectorAll('.wk-table tbody tr')).toHaveLength(4);
  expect(wiki.text('.wk-table tbody tr:first-child')).toContain('觸控搖桿');
  expect(wiki.text('.wk-table tbody tr:first-child td:nth-child(2)')).toBe('WASD · 方向鍵 · 點擊');
  expect(wiki.text('.wk-tip.good')).toContain('30 秒');
  expect([...wiki.page.querySelectorAll('.wk-run-levels b')].map((cell) => cell.textContent)).toEqual(['+3%', '每 2 級 +1%', '30%', '3']);
  expect(wiki.page.textContent).not.toContain('並認識其他玩家');
  expect(wiki.page.textContent).toContain('普攻不占主動技能槽');
});

it('素質章更新詠唱時間，並列出各段升級費用', async () => {
  const wiki = await openWikiSection('stats');
  expect(wiki.text('.wk-table tbody tr:first-child')).toMatch(/1\s*→\s*2\s*2\s*2/);
  wiki.set('#wk-s-dex', 50);
  expect(wiki.text('#wk-calc-out')).toContain('單體詠唱');
  expect(wiki.text('#wk-calc-out')).toContain('3 s');
  expect(wiki.page.querySelectorAll('#wk-calc-out .wk-out-group')).toHaveLength(3);
});

it('傷害章顯示威力表，提高傷害加成會提高打擊預估值', async () => {
  const wiki = await openWikiSection('damage');
  const hit = wiki.text('#wk-hit-out .wk-hit-big b');
  expect([...wiki.page.querySelectorAll('.wk-trio-c')].map((card) => card.className)).toEqual([
    'wk-trio-c melee', 'wk-trio-c ranged', 'wk-trio-c magic',
  ]);
  expect(wiki.text('.wk-table tbody tr:first-child')).toBe('0×1×1.25×1');
  expect(wiki.text('#wk-hit-out')).toContain('一般打擊');
  expect(wiki.page.querySelector('#wk-hit-runlv')).toBeNull();
  wiki.set('#wk-hit-bonus', 30);
  expect(wiki.text('#wk-hit-out .wk-hit-big b')).not.toBe(hit);
  expect(wiki.page.querySelectorAll('.wk-chart polyline')).toHaveLength(3);
});

it('收益遞減章切換曲線後依 DEF 與怪物等級顯示結果', async () => {
  const wiki = await openWikiSection('curves');
  expect(wiki.text('#wk-curve-read b')).toBe('50%');
  wiki.click('[data-curve="def"]');
  wiki.set('#wk-cv', 100);
  expect(wiki.text('#wk-curve-read b')).toBe('−50%');
  wiki.click('[data-curve="exp"]');
  wiki.set('#wk-cv', 8);
  expect(wiki.text('#wk-curve-read b')).toBe('1%');
  expect(wiki.page.querySelectorAll('.wk-table tbody tr')).toHaveLength(20);
});

it('防禦章分別顯示受擊和迴避期望值', async () => {
  const wiki = await openWikiSection('survival');
  expect(wiki.text('#wk-d-out .wk-hit-big b')).toBe('59');
  expect(wiki.text('#wk-d-out .good b')).toBe('56.1');
  wiki.set('#wk-d-flee', 50);
  expect(wiki.text('#wk-d-out .good b')).toBe('29.5');
  expect(wiki.page.querySelectorAll('.wk-table tbody tr')).toHaveLength(5);
});

it('本局章列出寶箱價格、四種難度的基礎倍率和累積升級', async () => {
  const wiki = await openWikiSection('run');
  expect(wiki.text('.wk-grid3 .wk-mini:nth-child(5) b')).toBe('Zeny');
  expect(wiki.text('.wk-chips .wk-chip:nth-child(2) b')).toBe(String(chestCost(1)) + ' z');
  const rows = [...wiki.page.querySelectorAll<HTMLTableRowElement>('.wk-table tbody tr')];
  expect(wiki.text('.wk-table thead th:nth-child(2)')).toBe('基礎倍率');
  expect(rows.map(row => row.cells[0].textContent)).toEqual(['普通', '困難', '噩夢', '地獄']);
  expect(rows[0].cells[1].textContent).toBe('×1');
  expect(rows[3].cells[1].textContent).toBe('×2.5');
  expect(wiki.page.textContent).toContain('累積升級');
  expect(wiki.page.textContent).not.toContain('隊長');
});

it('繁中百科移除神祇入口並保留道具效果', async () => {
  const fragments = /de daño|de zeny|de crítico|máximo|cada|velocidad|global\.runItemEffect/u;
  const wiki = await openWikiSection('run');
  expect(wiki.page.querySelector('.wk-deity')).toBeNull();
  const drops = [...wiki.page.querySelectorAll('.wk-slot-box .wk-item small')];
  expect(drops).toHaveLength(28);
  expect(drops.map((node) => node.textContent).join(' ')).not.toMatch(fragments);
  const damagePotion = wiki.page.querySelector('img[src$="/runitems/v1/p_dmg.webp"]')?.closest('.wk-item');
  expect(damagePotion?.querySelector('small')?.textContent).toContain('+10% / +15% / +20% / +25% / +35% ∣ +40%');
});

it('職業章切換到騎士後顯示來源職業、生命與坐騎', async () => {
  const wiki = await openWikiSection('jobs');
  expect(wiki.text('.wk-job-stats dd')).toBe(String(getJob('swordsman')?.hp));
  wiki.job('knight');
  expect(wiki.text('.wk-job-stats dd')).toBe(String(getJob('knight')?.hp));
  expect(wiki.text('.wk-job-summary')).toMatch(/坐騎\s*大嘴鳥/);
  expect(wiki.text('.wk-job-toolbar')).toContain('劍士');
  expect(wiki.page.querySelector('.wk-job-summary .wk-dev')).toBeNull();
  expect(wiki.page.querySelectorAll('.wk-talent-preview [data-talent]')).toHaveLength(5);
  expect(wiki.page.querySelectorAll('[data-talent]').length).toBeGreaterThan(5);
  expect(wiki.page.querySelector('.wk-promotion summary')?.textContent).toContain('劍士');
});

it('裝備章顯示階級說明與各級精煉礦石、成功率與強度', async () => {
  const wiki = await openWikiSection('gear');
  expect(wiki.page.textContent).toContain('階級與基礎強度');
  const chapter = wiki.page.querySelector('ro-wiki-loot')!;
  const paragraphs = chapter.querySelectorAll('p.wk-p');
  expect(paragraphs).toHaveLength(7);
  expect(paragraphs[0].textContent).toContain('你所有的角色共用');
  expect(paragraphs[0].textContent).toContain('關卡中，怪物掉落的東西會落在地上');
  expect(paragraphs[0].textContent).not.toMatch(/每局最多掉落|\{[012]\}/u);
  expect([...chapter.querySelectorAll('table')].map((table) => table.tBodies[0].rows.length)).toEqual([6, 15]);
  const rows = wiki.page.querySelectorAll<HTMLTableRowElement>('#wk-refine tbody tr');
  for (const [index, row] of rows.entries()) {
    const step = FORGE_STEPS[index]!;
    const weapon = index < 4 ? '強化武器金屬-級數一' : index < 7 ? '強化武器金屬-級數二'
      : index < 10 ? '神之金屬' : '濃縮神之金屬';
    expect(row.cells[1].textContent?.trim()).toBe(`${weapon} ×${step.count}`);
    expect(row.cells[2].textContent?.trim()).toBe(`鋁 ×${step.count}`);
    expect(row.cells[3].textContent?.trim()).toBe(step.chance + '%');
    expect(row.cells[4].textContent?.trim()).toBe('×' + Number(step.multiplier.toFixed(2)));
  }
  expect(wiki.page.textContent).not.toContain('伺服器');
});

it('技能章顯示類型強化表、投射物貫穿提示框與可切換的全職業技能卡', async () => {
  const wiki = await openWikiSection('skills');
  expect(wiki.page.querySelectorAll('#wk-skill-types tbody tr')).toHaveLength(SKILL_TYPE_WIKI_META.length);
  expect(wiki.text('.wk-tip.info')).toContain('75%');
  const cards = [...wiki.page.querySelectorAll('ro-wiki-skills .wk-skill')];
  expect(cards.map((card) => card.querySelectorAll('.wk-tag').length)).toEqual([4, 5, 5, 5, 3, 5, 3, 2]);
  expect(wiki.text('[data-sk="endure"] .wk-tag')).toBe('治療');
  expect(wiki.text('[data-sk="bash"] .wk-tag')).toBe('近戰');
  expect(cards.every((card) => card.querySelector('.wk-skill-head small')?.textContent?.trim())).toBe(true);
  expect(wiki.page.querySelector('[data-sk="bash"] .wk-skill-tgt')).toBeTruthy();
  expect(wiki.text('[data-sk="magnum"] .wk-skill-tgt')).toContain('無上限');

  // 切換至騎士二轉顯示繼承提示框與二轉貫穿技能目標
  wiki.job('knight');
  expect(wiki.text('[data-sk="bash"] .wk-skill-source')).toContain('劍士');
  expect(wiki.text('[data-sk="bowling_bash"] .wk-skill-tgt')).toContain('貫穿');
});

it('品質章顯示五張品質卡（含計算機率）與用途表、頭目不掉普通裝備提示', async () => {
  const wiki = await openWikiSection('quality');
  const cards = wiki.page.querySelectorAll('#wk-quality-cards .wk-qcard');
  expect(cards).toHaveLength(5);
  const probs = rarityProbabilities(0);
  expect(cards[0].textContent).toContain(`${(probs[0] * 100).toFixed(1)}%`);
  expect(wiki.page.querySelectorAll('#wk-quality-uses tbody tr')).toHaveLength(3);
  expect(wiki.text('.wk-tip.info')).toContain('普通');
});

it('進度章顯示 Base EXP 對數曲線與經驗表、各關卡 Job Lv 上限表與天賦連結', async () => {
  const wiki = await openWikiSection('progress');
  expect(wiki.page.querySelectorAll('.wk-trio .wk-trio-c')).toHaveLength(3);
  expect(wiki.page.querySelector('.wk-chart polyline')).toBeTruthy();
  const expRows = wiki.page.querySelectorAll<HTMLTableRowElement>('#wk-base-exp-table tbody tr');
  expect(expRows).toHaveLength(10);
  expect(expRows[0].cells[0].textContent?.trim()).toBe('1');
  expect(expRows[0].cells[1].textContent?.trim()).toBe(baseExperienceToNext(1).toLocaleString('zh-Hant-TW'));

  const expectedJobCaps = STAGES.filter((s) => Boolean(s.jobCap) && !s.storyOnly);
  const capRows = wiki.page.querySelectorAll<HTMLTableRowElement>('#wk-job-cap-table tbody tr');
  expect(capRows).toHaveLength(expectedJobCaps.length);
  expect(capRows[0].cells[1].textContent?.trim()).toBe(`Job Lv ${expectedJobCaps[0].jobCap}`);
  const geffen = expectedJobCaps.findIndex(({ id }) => id === 'geffen');
  expect(capRows[geffen].cells[1].textContent?.trim()).toBe('二轉 Job Lv 20');
});

it('各部位裝備章顯示固定屬性與關卡掉落來源（不再顯示固定／隨機圖例）', async () => {
  const equip = await openWikiSection('equip');
  expect(equip.page.textContent).toContain('🏮');
  // 使用者 2026-12-09：菱形保留，但拿掉「◆ 固定屬性 · ◇ 隨機屬性」圖例。
  expect(equip.page.textContent).not.toContain('◆ 固定屬性 · ◇ 隨機屬性');
  expect(equip.page.querySelector('.wk-gear .wk-star')?.textContent).toContain('◆');
  expect(equip.page.querySelectorAll('[data-equip-slot]').length).toBeGreaterThanOrEqual(8);
  expect(equip.page.querySelectorAll('.wk-gear').length).toBeGreaterThan(0);
  equip.click('[data-equip-slot="shield"]');
  expect(equip.page.querySelector('[data-equip-slot="shield"]')?.classList.contains('active')).toBe(true);
});

it('黑暗之王卡片依鞋子分類，圖鑑的機率與技能等級符合戰鬥資料', async () => {
  const wiki = await openWikiSection('cards');
  wiki.click('[data-card-slot="shoes"]');
  const entry = wiki.page.querySelector('[data-card-id="4168"]')!;
  const trigger = getCardById(4168)!.bonuses[0]!.trigger!;
  expect(entry.textContent).toContain('黑暗之王卡片');
  expect(entry.textContent).toContain(`${trigger.chance * 100}%`);
  expect(entry.textContent).toContain(`Lv.${trigger.level} 隕石術`);
  expect(entry.textContent).not.toContain('undefined');
});

it('各部位卡片章支援七部位分頁與燈籠節碎片說明', async () => {
  const cards = await openWikiSection('cards');
  expect(cards.page.textContent).toContain('燈籠節');
  expect(cards.page.textContent).not.toContain('goblin_archer_t');
  expect(cards.page.querySelectorAll('[data-card-slot]')).toHaveLength(7);
  cards.click('[data-card-slot="headgear"]');
  expect(cards.page.querySelector('[data-card-slot="headgear"]')?.classList.contains('active')).toBe(true);
  expect(cards.page.querySelectorAll('.wk-card').length).toBeGreaterThan(0);
});

it('關卡章補齊雙重進場提示框', async () => {
  const stages = await openWikiSection('stages');
  expect(stages.page.querySelectorAll('.wk-tip.info')).toHaveLength(2);
});

it('寵物章顯示單人局內互動台詞說明', async () => {
  const pets = await openWikiSection('pets');
  expect(pets.page.textContent).toContain('半分鐘');
});

it('無盡之塔章顯示「高塔」與「樓層模式」兩段標題區塊', async () => {
  const tower = await openWikiSection('tower');
  expect(tower.page.querySelectorAll('.wk-box > .box-title')).toHaveLength(2);
});

it('支援搜尋過濾章節與點擊跨條目跳轉按鈕切換章節', async () => {
  const start = await openWikiSection('start');
  expect(start.page.querySelector('.wk-jump')).toBeTruthy();
  start.click('.wk-jump');
  expect(start.page.querySelector('.wk-banner h3')?.textContent).toContain('素質');
});

it.each([
  { section: 'talents', row: '[data-talent]' },
  { section: 'monsters', row: '[data-monster]' },
  { section: 'events', row: '[data-event]' },
] as const)('百科 $section 搜尋無命中時清空清單，空白查詢時恢復', async ({ section, row }) => {
  const wiki = await openWikiSection(section);
  const initialCount = wiki.page.querySelectorAll(row).length;
  expect(initialCount).toBeGreaterThan(0);

  wiki.search('zzzzzz');
  expect(wiki.page.querySelectorAll(row)).toHaveLength(0);
  expect(wiki.page.textContent).toContain('找不到');

  wiki.search('　 ');
  expect(wiki.page.querySelectorAll(row)).toHaveLength(initialCount);
  expect(wiki.page.textContent).not.toContain('找不到');

  wiki.search('');
  expect(wiki.page.querySelectorAll(row)).toHaveLength(initialCount);
});

it('百科的章節名稱與章內職業名稱仍可搜尋', async () => {
  const wiki = await openWikiSection('talents');
  const initialCount = wiki.page.querySelectorAll('[data-talent]').length;

  wiki.search('天賦圖鑑');
  expect(wiki.page.querySelectorAll('[data-talent]')).toHaveLength(initialCount);
  expect(wiki.page.textContent).not.toContain('找不到');

  wiki.search('劍士');
  expect(wiki.page.querySelector('[data-wiki-job-heading]')?.textContent).toContain('劍士');
  expect(wiki.root.querySelector('[data-result="jobs"]')?.textContent).toContain('劍士');
  expect(wiki.page.textContent).not.toContain('找不到');
});

it('百科仍可由跨章搜尋結果跳至命中的魔物', async () => {
  const wiki = await openWikiSection('start');
  wiki.search('波利');
  const result = wiki.root.querySelector<HTMLButtonElement>('.wk-results button[data-result="monsters"]');
  expect(result?.textContent).toContain('波利');
  result!.click();
  TestBed.tick();
  const names = [...wiki.page.querySelectorAll('[data-monster] td:first-child')].map(row => row.textContent);
  expect(names.length).toBeGreaterThan(0);
  expect(names.every(name => name?.includes('波利'))).toBe(true);
});

it('以搜尋結果定位職業，切到技能與天賦章時沿用所選職業', async () => {
  const wiki = await openWikiSection('start');
  wiki.search('騎士');
  const result = [...wiki.root.querySelectorAll<HTMLButtonElement>('[data-result="jobs"]')]
    .find(button => button.querySelector('b')?.textContent === '騎士')!;
  expect(result).toBeTruthy();
  expect(wiki.root.querySelector('[data-wiki-result-count]')?.textContent).toMatch(/[1-9]/);
  result.click();
  TestBed.tick();
  expect(wiki.page.querySelector<HTMLSelectElement>('[data-wiki-job]')?.value).toBe('knight');
  expect(document.activeElement?.getAttribute('data-wiki-job-heading')).toBe('knight');
  wiki.click('[data-section="skills"]');
  expect(wiki.page.querySelector<HTMLSelectElement>('[data-wiki-job]')?.value).toBe('knight');
  wiki.click('[data-section="talents"]');
  expect(wiki.page.querySelector<HTMLSelectElement>('[data-wiki-job]')?.value).toBe('knight');
  expect(wiki.page.querySelector('[data-talent] button')).toBeNull();
  wiki.search('騎乘術');
  const talent = [...wiki.root.querySelectorAll<HTMLButtonElement>('[data-result="talents"]')]
    .find(button => button.querySelector('b')?.textContent === '騎乘術')!;
  expect(talent).toBeTruthy();
  talent.click();
  TestBed.tick();
  expect(document.activeElement?.matches('[data-talent]')).toBe(true);
  expect(document.activeElement?.textContent).toContain('騎乘術');
});

it('搜尋衝鋒攻擊會展開技能並將整張卡片定位至內容區頂端', async () => {
  const wiki = await openWikiSection('start');
  Object.defineProperties(wiki.page, {
    offsetHeight: { value: 600 },
    clientHeight: { value: 600 },
    scrollHeight: { value: 750 },
  });
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this === wiki.page) return new DOMRect(0, 120, 800, 600);
    if (this.dataset['wikiEntry'] === 'charge_attack') return new DOMRect(0, 520, 800, 140);
    return new DOMRect();
  });
  try {
    wiki.search('衝鋒攻擊');
    wiki.click('[data-result="skills"]');
    const skill = wiki.page.querySelector<HTMLDetailsElement>('details[data-sk="charge_attack"]')!;
    expect(skill.open).toBe(true);
    expect(skill.querySelector('.wk-skill-desc')?.textContent?.trim()).toBeTruthy();
    expect(document.activeElement).toBe(skill.querySelector('summary'));
    expect(wiki.page.scrollTop).toBe(392);
    expect(wiki.page.style.getPropertyValue('--wk-result-tail')).toBe('242px');
  } finally {
    bounds.mockRestore();
  }
});

it('百科首頁的搜尋無命中時顯示提示，清空後返回章節內容', async () => {
  const wiki = await openWikiSection('start');
  wiki.search('zzzzzz');
  expect(wiki.page.textContent).toContain('找不到');
  expect(wiki.page.querySelector('.wk-step-card')).toBeNull();

  wiki.search('');
  expect(wiki.page.querySelector('.wk-step-card')).not.toBeNull();
});

it('各部位卡片章依擴充內容開關顯示或隱藏擴充卡片與立繪路徑，且不標「擴充」', async () => {
  const wiki = await openWikiSection('cards');
  const expanded = TestBed.inject(ExpandedContentSetting);
  expect(expanded.enabled()).toBe(true);

  // 武器分頁：米洛斯卡片（4126）
  const minorous = wiki.page.querySelector<HTMLElement>('.wk-card[data-card-id="4126"]')!;
  expect(minorous).toBeTruthy();
  expect(minorous.querySelector('img')?.getAttribute('src')).toBe('expansion/cards/4126.png');
  expect(minorous.textContent).toContain('米洛斯卡片');
  // 使用者 2026-12-08：百科（圖鑑）仍列出全部卡片，但不再標示「擴充」。
  expect(minorous.textContent).not.toContain('擴充');
  expect(wiki.page.querySelector('.wk-exp')).toBeNull();
  expect(minorous.textContent).toContain('對大型目標傷害 +15%');

  // 盾牌分頁：玩偶熊卡片（4340）
  wiki.click('[data-card-slot="shield"]');
  const teddy = wiki.page.querySelector<HTMLElement>('.wk-card[data-card-id="4340"]')!;
  expect(teddy).toBeTruthy();
  expect(teddy.querySelector('img')?.getAttribute('src')).toBe('expansion/cards/4340.png');
  expect(teddy.textContent).toContain('玩偶熊卡片');
  expect(teddy.textContent).toContain('受到不死種族傷害 -30%');

  // 披肩分頁：獸人腐屍（4071）、蛇女伊絲（4116）、獸人嬰兒（4375）
  wiki.click('[data-card-slot="garment"]');
  for (const id of [4071, 4116, 4375]) {
    expect(wiki.page.querySelector(`.wk-card[data-card-id="${id}"]`)).toBeTruthy();
  }

  // 頭飾分頁：狂暴大腳熊（4188）
  wiki.click('[data-card-slot="headgear"]');
  expect(wiki.page.querySelector('.wk-card[data-card-id="4188"]')).toBeTruthy();

  // 關閉擴充內容後，百科完全不顯示擴充卡片
  expanded.setEnabled(false);
  wiki.click('[data-card-slot="weapon"]');
  expect(wiki.page.querySelector('.wk-card[data-card-id="4126"]')).toBeNull();
  wiki.click('[data-card-slot="garment"]');
  expect(wiki.page.querySelector('.wk-card[data-card-id="4071"]')).toBeNull();
  expect(wiki.page.querySelector('.wk-exp')).toBeNull();
});

it('狩獵卡片依魔物列出來源，關閉擴充後保留密穴的共用卡片來源', async () => {
  const wiki = await openWikiSection('cards');
  TestBed.inject(ExpandedContentSetting).setEnabled(true);
  wiki.click('[data-card-slot="weapon"]');
  const orc = wiki.page.querySelector('[data-card-id="4255"]')!;
  expect(orc.textContent).toContain('獸人女戰士卡片');
  expect(orc.textContent).toContain('30%');
  expect(orc.textContent).toContain('獸人村');
  const fly = wiki.page.querySelector('[data-card-id="4115"]')!;
  expect(fly.textContent).toContain('獵蠅卡片');
  expect(fly.textContent).toContain('迷宮');
  expect(fly.textContent).not.toContain('wiki.card.');
  TestBed.inject(ExpandedContentSetting).setEnabled(false);
  wiki.click('[data-card-slot="weapon"]');
  expect(wiki.page.querySelector('[data-card-id="4255"]')).toBeNull();
  const dungeonFly = wiki.page.querySelector('[data-card-id="4115"]')!;
  expect(dungeonFly.textContent).toContain('吉芬地下密穴');
  expect(dungeonFly.textContent).not.toContain('迷宮');
  expect(wiki.page.querySelector('[data-card-id="4142"]')?.textContent).toContain('ASPD +2');
});
