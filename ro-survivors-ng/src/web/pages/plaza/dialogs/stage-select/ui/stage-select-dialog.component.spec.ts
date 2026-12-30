import { TestBed } from '@angular/core/testing';
import { OverlayService } from '@web/ui/controls';
import { CHARACTER_STORAGE_KEY, CURRENT_LEVEL_RULES, normalizeCharacter, type CharacterV1 } from '@game/characters';
import { CharacterRepository } from '@web/adapters/character';
import { DEFAULT_DIFFICULTY, DIFFICULTY_STORAGE_KEY, listStages, listWorldEntries, WorldEntryMode } from '@game/stages';
import { DifficultyRepository } from '@web/adapters/difficulty';
import { RunProgress } from '@web/adapters/run-progress';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { TranslateService, type Locale } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT, createBrowserStorage } from '@web/adapters/storage';
import { expect, it, vi } from 'vitest';
import { StageSelectDialogComponent } from './stage-select-dialog.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();


/** 使用者 2026-12-08：按「出發」會先開難度選單，需再按選單的「出發」確認。 */
function departAndConfirm(root: HTMLElement, fixture: { detectChanges(): void }): void {
  root.querySelector<HTMLButtonElement>('[data-action="depart"]')!.click();
  fixture.detectChanges();
  root.querySelector<HTMLButtonElement>('[data-action="confirm"]')!.click();
  fixture.detectChanges();
}

it('切換語系時更新關卡名稱和地點', async () => {
  TestBed.configureTestingModule({
    providers: [{ provide: LOCAL_STORAGE_PORT, useValue: createBrowserStorage(() => sessionStorage) }],
  });
  const i18n = TestBed.inject(TranslateService);
  const fixture = TestBed.createComponent(StageSelectDialogComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'stage-locale-test', name: 'Test', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 },
  }));

  await i18n.preloadDomains(['stage', 'monster', 'equipment', 'card']);
  const labels: readonly [Locale, string, string, string][] = [
    ['zh-TW', '普隆德拉原野', '普隆德拉南方', '首領'],
    ['es', 'Campos de Prontera', 'Al sur de Prontera', 'MVP'],
    ['en', 'Prontera Fields', 'South of Prontera', 'MVP'],
  ];
  const root: HTMLElement = fixture.nativeElement;
  for (const [locale, name, place, bossType] of labels) {
    await i18n.setLocale(locale);
    fixture.detectChanges();
    expect(root.querySelector('[data-stage="prontera"] b')?.textContent?.trim()).toBe(name);
    expect(root.querySelector('.banner-overlay h3')?.textContent?.trim()).toBe(name);
    expect(root.querySelector('.banner-overlay p')?.textContent?.trim()).toContain(`${place} · ${bossType}`);
  }
});

/** 建立共用地圖視窗。預設高等級角色，因為狩獵入場只看最低等級。 */
function setup(progress: Partial<CharacterV1> = {}) {
  const storage = new Map<string, string>();
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: {
    keys: () => [...storage.keys()], read: (key: string) => storage.get(key) ?? null,
    write: (key: string, value: string) => storage.set(key, value), remove: (key: string) => storage.delete(key),
  } }] });
  const fixture = TestBed.createComponent(StageSelectDialogComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'hero', name: 'Hero', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 }, level: 99, levelRules: CURRENT_LEVEL_RULES, ...progress,
  }));
  fixture.componentRef.setInput('gearScore', 175);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const click = (selector: string) => {
    root.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  };
  /** 使用者 2026-12-08：按「出發」會先開難度選單，測試要再按「出發」確認。 */
  const depart = () => {
    click('[data-action="depart"]');
    click('[data-action="confirm"]');
  };
  return { fixture, root, click, depart, storage };
}

it('把一般狩獵的舊裝備門檻列為關卡資訊，並保留選擇難度', () => {
  const { fixture, root, click } = setup({ level: 30 });
  fixture.componentRef.setInput('gearScore', 0);
  fixture.detectChanges();
  click('[data-location="sewer"]');

  const information = Array.from(root.querySelectorAll('section')).find(section =>
    section.querySelector('h4')?.textContent?.includes('stage.selector.information'));
  expect(information?.textContent).toContain('stage.selector.gearscoreMinYouHaveGs');
  expect(root.querySelector('[data-action="depart"]:disabled')).toBeNull();
});

it('在世界地圖及切換清單後皆可找到掉落搜尋入口', () => {
  const { root, click } = setup();
  const search = () => root.querySelector<HTMLInputElement>('input[type="search"]');

  expect(search()?.id).toBe('expedition-hunt-query');
  click('#expedition-view-tab-list');
  expect(search()?.id).toBe('expedition-hunt-query');
  expect(root.querySelector('#expedition-view-tab-list')?.getAttribute('aria-selected')).toBe('true');
});

it('E1 顯示十七張關卡橫幅，等級不足的關卡不能出發且不受上一張橫幅失敗影響', () => {
  const { root, click, fixture } = setup({ level: 40 });
  TestBed.inject(ExpandedContentSetting).setEnabled(false);
  fixture.detectChanges();
  const stageIds = ['prontera', 'sewer', 'sunken', 'byalan', 'payon', 'payon_cave', 'prt_castle', 'geffen',
    'goblin_camp', 'goblin_throne', 'pyramid', 'glast_heim', 'geffen_dungeon', 'clock_tower', 'biolab_b1', 'gl_knt01', 'gl_prison1'];
  const rows = Array.from(root.querySelectorAll('[data-stage]'), (row) => row.getAttribute('data-stage'));
  expect(rows).toEqual(stageIds);
  const banner = () => root.querySelector<HTMLImageElement>('.banner-box img')!;
  banner().dispatchEvent(new Event('error'));
  expect(banner().style.display).toBe('none');
  click('[data-stage="sewer"]');
  for (const id of stageIds) {
    click('[data-stage="' + id + '"]');
    expect(banner().getAttribute('src')).toBe('assets/stages/' + id + '.jpg');
    expect(banner().style.display).not.toBe('none');
  }
  click('[data-stage="pyramid"]');
  expect(root.querySelector('[data-stage="pyramid"].locked')).toBeTruthy();
  expect(root.querySelector('.req-chip.bad')?.textContent).toContain('✗');
  expect(root.querySelector<HTMLButtonElement>('[data-action="depart"]')?.disabled).toBe(true);
});

it('原生金字塔只看最低等級，後續四關使用擴充標籤', async () => {
  const { fixture, root, click } = setup({ mvpsDefeated: ['goblin_king_t'], level: 40 });
  await TestBed.inject(TranslateService).preloadDomains(['stage', 'attribute', 'monster', 'equipment', 'card']);
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  const expanded = TestBed.inject(ExpandedContentSetting);
  expanded.setEnabled(true);
  fixture.componentRef.setInput('gearScore', 529);
  fixture.detectChanges();

  const pyramid = root.querySelector('[data-stage="pyramid"]')!;
  expect(pyramid).toBeTruthy();
  expect(pyramid.querySelector('.stg-expanded')).toBeNull();
  const requirementText = () =>
    Array.from(root.querySelectorAll('.req-strip'), strip => strip.textContent).join(' ');
  click('[data-stage="pyramid"]');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('幽靈波利');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('惡魔波利');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('俄塞里斯');
  expect(root.querySelectorAll('.stg-mob')).toHaveLength(9);
  click('.stg-mob[aria-label="木乃伊"]');
  expect(root.querySelector('.stg-monster-tooltip')?.textContent).toContain('木乃伊');
  const depart = root.querySelector<HTMLButtonElement>('[data-action="depart"]')!;
  expect(depart.disabled).toBe(true);

  fixture.componentRef.setInput('character', { ...fixture.componentInstance.character(), level: 41 });
  fixture.detectChanges();
  expect(depart.disabled).toBe(false);
  const launched: unknown[] = [];
  fixture.componentInstance.launched.subscribe((event) => launched.push(event));
  departAndConfirm(root, fixture);
  expect(launched).toEqual([expect.objectContaining({ stageId: 'pyramid', isStory: false })]);

  // E6-2 普隆德拉迷宮、E6-3 獸人村、E6-4 玩具工廠依序排在金字塔之後；前置 MVP 條件皆顯示本地化名稱
  const cards = [...root.querySelectorAll('[data-stage]')].map((el) => el.getAttribute('data-stage'));
  const pyramidIdx = cards.indexOf('pyramid');
  expect(pyramidIdx).toBeGreaterThan(-1);
  expect(cards.slice(-4)).toEqual(['maze', 'orc_village', 'toy_factory', 'deep_tide_rift']);

  click('[data-stage="pyramid"]');
  expect(requirementText()).toContain('哥布靈王');

  const mazeCard = root.querySelector('[data-stage="maze"]')!;
  expect(mazeCard.querySelector('.stg-expanded')?.textContent?.trim()).toBe('擴充');
  click('[data-stage="maze"]');
  expect(root.querySelector<HTMLImageElement>('.banner-box img')?.getAttribute('src')).toBe('assets/stages/labyrinth.jpg');
  expect(requirementText()).toContain('俄塞里斯');
  expect(requirementText()).not.toContain('Osiris');
  expect(root.querySelector('.stg-mob[aria-label="灰森靈"]')).toBeTruthy();
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('幽靈波利');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('巴風特');
  expect(
    [...root.querySelectorAll<HTMLImageElement>('.stg-loots img')].map((img) => img.getAttribute('src')),
  ).toContain('assets/cards/4147.png');
  expect(root.querySelectorAll('.stg-mob')).toHaveLength(6);
  expect(root.querySelector<HTMLButtonElement>('[data-action="depart"]')!.disabled).toBe(true);

  const orcCard = root.querySelector('[data-stage="orc_village"]')!;
  expect(orcCard.querySelector('.stg-expanded')?.textContent?.trim()).toBe('擴充');
  click('[data-stage="orc_village"]');
  expect(root.querySelector<HTMLImageElement>('.banner-box img')?.getAttribute('src')).toBe('assets/stages/orc_village.jpg');
  expect(requirementText()).toContain('巴風特');
  expect(requirementText()).not.toContain('Baphomet');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('獸人戰士長');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('獸人英雄');
  expect(
    [...root.querySelectorAll<HTMLImageElement>('.stg-loots img')].map((img) => img.getAttribute('src')),
  ).toContain('assets/cards/4143.png');
  expect(root.querySelector('.stg-loots')?.textContent).not.toContain('尚未發現');
  expect(root.querySelectorAll('.stg-mob')).toHaveLength(5);
  expect(root.querySelector('.stg-mob[aria-label="獸人弓箭手"]')).toBeTruthy();
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('哥布靈首領');
  expect(root.querySelector('.stg-loots img[src="assets/cards/4322.png"]')).toBeTruthy();
  expect(root.querySelector<HTMLButtonElement>('[data-action="depart"]')!.disabled).toBe(true);

  const toyCard = root.querySelector('[data-stage="toy_factory"]')!;
  expect(toyCard.querySelector('.stg-expanded')?.textContent?.trim()).toBe('擴充');
  click('[data-stage="toy_factory"]');
  expect(root.querySelector<HTMLImageElement>('.banner-box img')?.getAttribute('src')).toBe('assets/../expansion/stages/xmas.jpg');
  expect(requirementText()).toContain('獸人英雄');
  expect(requirementText()).not.toContain('Orc Hero');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('卡崙寶寶');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('卡崙');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('冰暴騎士');
  const toyLootImgs = [...root.querySelectorAll<HTMLImageElement>('.stg-loots img')];
  expect(toyLootImgs.map((img) => img.getAttribute('src'))).toEqual([
    'hd/items/v2/2311.webp',
    'assets/../expansion/cards/4324.png',
    'hd/items/v2/18725.webp',
    'assets/../expansion/cards/4318.png',
  ]);
  expect(toyLootImgs.map(img => img.closest('ro-gear-icon')?.getAttribute('aria-label') ?? img.alt)).toEqual([
    '毛皮大衣', '卡崙卡片', '兔耳針織帽', '冰暴騎士卡片',
  ]);
  expect(root.querySelector('.stg-loots')?.textContent).not.toContain('尚未發現');
  expect(root.querySelectorAll('.stg-mob')).toHaveLength(7);
  expect(root.querySelector<HTMLButtonElement>('[data-action="depart"]')!.disabled).toBe(true);

  click('[data-stage="pyramid"]');
  expanded.setEnabled(false);
  fixture.detectChanges();
  expect(root.querySelector('.stg-expanded')).toBeNull();
  expect(root.querySelector('[data-stage="maze"]')).toBeNull();
  expect(root.querySelector('[data-stage="orc_village"]')).toBeNull();
  expect(root.querySelector('[data-stage="toy_factory"]')).toBeNull();
  expect(root.querySelector('[data-stage="deep_tide_rift"]')).toBeNull();
  expect(root.querySelectorAll('[data-stage]')[10].getAttribute('data-stage')).toBe('pyramid');
  expect(depart.textContent?.trim()).toBe('選擇難度');
  expect(depart.disabled).toBe(false);
  departAndConfirm(root, fixture);
  expect(launched).toHaveLength(2);
});

it('E1 點閱新解鎖關卡後清除 NEW 並立即儲存該角色的已讀鍵', () => {
  const { root, click, storage, fixture } = setup({ mvpsDefeated: ['mastering'] });
  const key = 'ro-survivors.stages-seen.v1.hero';
  expect(root.querySelector('[data-stage="sewer"] .stg-new')).toBeTruthy();
  expect(storage.has(key)).toBe(false);
  click('[data-stage="sewer"]');
  expect(root.querySelector('[data-stage="sewer"] .stg-new')).toBeNull();
  expect(storage.get(key)).toBe('["sewer"]');
  fixture.destroy();
  const reopened = TestBed.createComponent(StageSelectDialogComponent);
  reopened.componentRef.setInput('character', normalizeCharacter({
    id: 'hero', name: 'Hero', slot: 0, job: 'swordsman', record: {}, mvpsDefeated: ['mastering'],
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 },
  }));
  reopened.componentRef.setInput('gearScore', 175);
  reopened.detectChanges();
  expect((reopened.nativeElement as HTMLElement).querySelector('[data-stage="sewer"] .stg-new')).toBeNull();
});

it('繁中選關畫面在頭目區、副標題和怪物提示顯示繁中名稱', async () => {
  const { fixture, root } = setup();
  await TestBed.inject(TranslateService).preloadDomains(['stage', 'attribute', 'monster', 'equipment', 'card']);
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  fixture.detectChanges();

  const names = [...root.querySelectorAll('.stg-boss b')].map((boss) => boss.textContent);
  expect(names).toEqual(['藍瘋兔', '蛙王', '波利之王']);
  expect(root.querySelector('.banner-overlay p')?.textContent).toContain('普隆德拉南方 · 首領 波利之王');
  expect(root.querySelector('.stg-boss small')?.textContent?.trim()).toBe('小頭目 · 3:00');
  const fabre = root.querySelector('[aria-label="綠棉蟲"]')!;
  fabre.dispatchEvent(new FocusEvent('focus'));
  fixture.detectChanges();
  expect(root.querySelector('[role="tooltip"] h4')?.textContent).toBe('綠棉蟲');
  const labels = [...root.querySelectorAll('.stg-mob')].map((mob) => mob.getAttribute('aria-label'));
  expect(`${root.textContent} ${labels.join(' ')}`).not.toMatch(/Eclipse|Toad|Dragon Fly|Vocal|Mastering|Fabre/);
});

it('怪物提示支援滑鼠、鍵盤 Escape 及觸控點擊外部', () => {
  vi.useFakeTimers();
  try {
    const { fixture, root } = setup();
    const monster = root.querySelector<HTMLButtonElement>('.stg-mob')!;
    const boss = root.querySelector<HTMLButtonElement>('.stg-boss')!;
    const tooltip = () => root.querySelector<HTMLElement>('[role="tooltip"]');
    const point = (element: Element, type: string, pointerType: string) => {
      element.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType }));
      fixture.detectChanges();
    };

    point(monster, 'pointermove', 'mouse');
    expect(tooltip()).not.toBeNull();
    expect(monster.getAttribute('aria-describedby')).toBe(tooltip()?.id);
    point(monster, 'pointerleave', 'mouse');
    point(tooltip()!, 'pointerenter', 'mouse');
    vi.advanceTimersByTime(200);
    fixture.detectChanges();
    expect(tooltip()).not.toBeNull();
    point(tooltip()!, 'pointerleave', 'mouse');
    vi.advanceTimersByTime(200);
    fixture.detectChanges();
    expect(tooltip()).toBeNull();

    boss.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(boss.getAttribute('aria-describedby')).toBe(tooltip()?.id);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    document.dispatchEvent(escape);
    fixture.detectChanges();
    expect(escape.defaultPrevented).toBe(true);
    expect(tooltip()).toBeNull();

    // 提示消失會露出游標下方的圖示。瀏覽器的 pointerenter 不應重新開啟提示。
    point(monster, 'pointerenter', 'mouse');
    expect(tooltip()).toBeNull();

    point(monster, 'pointermove', 'touch');
    expect(tooltip()).toBeNull();
    point(monster, 'click', 'touch');
    expect(tooltip()).not.toBeNull();
    point(document.body, 'pointerdown', 'touch');
    expect(tooltip()).toBeNull();
    expect(root.querySelector('.stg-monster-detail')).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it('E1 以關卡資料顯示圖卡、出場時間、頭目屬性與掉落', async () => {
  const { fixture, root, click } = setup();
  await TestBed.inject(TranslateService).preloadDomains(['stage', 'attribute', 'monster', 'equipment', 'card']);
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  fixture.detectChanges();
  click('#expedition-view-tab-list');
  const firstStage = root.querySelector('[data-stage="prontera"]');
  expect(firstStage?.querySelector('.stg-face canvas')).not.toBeNull();
  expect(firstStage?.querySelector('.stg-card-info small')?.textContent).toContain('1–8');
  expect(firstStage?.querySelector('.stg-state')?.textContent).toContain('可挑戰');
  expect(firstStage?.querySelector('.stg-card-info small')?.textContent).toContain('首領 波利之王');
  expect(root.querySelector('[data-stage="byalan"] .stg-card-info small')?.textContent).toContain('首領 魔鬼大烏賊');
  expect(root.querySelector('.banner-overlay p')?.textContent).toContain('首領 波利之王');
  expect(root.querySelector('.stg-bosses .stg-boss:nth-child(1) b')?.textContent).toBe('藍瘋兔');
  expect(root.querySelector('.stg-bosses .stg-boss:nth-child(2) b')?.textContent).toBe('蛙王');
  expect(root.querySelector('.stg-bosses')?.textContent).toMatch(/小頭目\s*·\s*3:00/);
  expect(root.querySelector('.stg-bosses .mvp')?.textContent).toMatch(/首領\s*·\s*13:30/);
  expect(root.querySelector('.stg-mobs canvas')).not.toBeNull();
  expect(root.querySelector('.stg-loots img')).not.toBeNull();
  click('.stg-bosses .mvp');
  expect(root.querySelector('.stg-monster-tooltip h4')?.textContent).toBe('波利之王');
  expect(root.querySelector('.stg-monster-tooltip')?.textContent).toContain('HP');
  expect(root.querySelector('.stg-monster-tooltip .stg-tags')?.textContent).toContain('屬性');
  expect(root.querySelector('.stg-drops img[src*="cards/"]')).not.toBeNull();
  click('[data-stage="sewer"]');
  expect(root.querySelector('.stg-monster-tooltip')).toBeNull();
  click('[data-stage="byalan"]');
  click('.stg-bosses .mvp');
  expect(root.querySelector('.stg-monster-tooltip h4')?.textContent).toBe('魔鬼大烏賊');
  expect(root.querySelector('.stg-monster-tooltip')?.textContent).toContain('280,000');
});

it('遠征提示將小野豬卡片限制在 27 × 27 像素的圖示框', async () => {
  const { fixture, root, click } = setup();
  const i18n = TestBed.inject(TranslateService);
  await i18n.preloadDomains(['stage', 'attribute', 'monster', 'equipment', 'card']);
  await i18n.setLocale('zh-TW');
  fixture.detectChanges();

  click('.stg-mob[aria-label="小野豬"]');

  const icon = root.querySelector<HTMLImageElement>('.stg-monster-tooltip .stg-drops img[src*="4017.png"]')!;
  expect(icon.parentElement?.textContent).toContain('小野豬卡片');
  const { width, height, objectFit, imageRendering } = getComputedStyle(icon);
  expect({ width, height, objectFit, imageRendering }).toEqual({
    width: '27px', height: '27px', objectFit: 'contain', imageRendering: 'pixelated',
  });
});

it('選擇難度後可更新節奏及選卡時間', async () => {
  const { fixture, root, click } = setup();
  await TestBed.inject(TranslateService).preloadDomains(['stage', 'attribute', 'monster', 'equipment', 'card']);
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  fixture.detectChanges();
  // 使用者 2026-12-08：難度面板改到「出發」後跳出的難度選單裡，選關畫面不再顯示。
  expect(root.querySelector('.stg-difficulty')).toBeNull();
  click('[data-action="depart"]');
  const difficulty = root.querySelector<HTMLElement>('ro-stage-select-dialog, ro-expedition-window')!;
  expect(difficulty).toBeTruthy();
  expect(difficulty.querySelectorAll('input[type="range"]')).toHaveLength(0);
  click('[data-pace="3"]');
  expect(difficulty.querySelector('[data-pace="3"]')?.getAttribute('aria-pressed')).toBe('true');
  click('[data-pick="2"]');
  expect(difficulty.querySelector('[data-pick="2"]')?.getAttribute('aria-pressed')).toBe('true');
  expect(fixture.componentInstance.difficulty().pace).toBe(3);
  expect(fixture.componentInstance.difficulty().pick).toBe(2);
  expect(difficulty.querySelector('[data-pace="3"]')?.textContent?.trim()).toBe('×3');
  expect(difficulty.querySelector('[data-pick="2"]')?.textContent?.trim()).toBe('2');
  expect(difficulty.textContent).toContain('選卡時間');
});

it('E1 只有同帳號其他角色完成故事時才提供跳過故事，發出本機領獎事件', () => {
  const { fixture, root, click } = setup({ mvpsDefeated: ['mastering', 'golden_thief_bug'] });
  const skip = vi.fn();
  fixture.componentInstance.storySkipped.subscribe(skip);
  click('[data-stage="sunken"]');
  fixture.componentInstance.onSkipStory();
  expect(skip).not.toHaveBeenCalled();
  expect(root.querySelector('[data-action="skip-story"]')).toBeNull();
  fixture.componentRef.setInput('otherCharacters', [{ id: 'veteran', stagesCleared: ['sunken_story'] }]);
  fixture.detectChanges();
  click('[data-action="skip-story"]');
  expect(skip).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ storyId: 'sunken_story' }));
});

it('沉船狩獵不必先完成故事，故事結算後仍可出發', () => {
  const { fixture, root, click, storage } = setup({ mvpsDefeated: ['golden_thief_bug'] });
  const character = fixture.componentInstance.character();
  storage.set(CHARACTER_STORAGE_KEY, JSON.stringify([character]));
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);

  click('[data-stage="sunken"]');
  const depart = () => root.querySelector<HTMLButtonElement>('[data-action="depart"]')!;
  expect(depart().disabled).toBe(false);
  expect(launch).not.toHaveBeenCalled();

  fixture.componentInstance.onLaunch(true);
  expect(launch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ stageId: 'sunken_story', isStory: true }));
  launch.mockClear();

  TestBed.inject(RunProgress).settle(character.id, {
    stage: 'sunken_story', completedStory: 'sunken_story', win: true,
    level: 12, time: 180, kills: 20, baseExp: 0, jobExp: 0, gear: [], cards: [], eggs: [],
  });
  const [cleared] = TestBed.inject(CharacterRepository).read();
  fixture.componentRef.setInput('character', cleared);
  fixture.detectChanges();

  expect(depart().disabled).toBe(false);
  departAndConfirm(root, fixture);
  expect(launch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ stageId: 'sunken', isStory: false }));
});

it('吉芬狩獵不必先通關普隆德拉城堡故事，通關並結算後仍可出發', () => {
  const { fixture, root, click, storage } = setup({
    jobLevel: 50, levelRules: CURRENT_LEVEL_RULES, mvpsDefeated: ['moonlight'],
  });
  fixture.componentRef.setInput('gearScore', 305);
  const character = fixture.componentInstance.character();
  storage.set(CHARACTER_STORAGE_KEY, JSON.stringify([character]));
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);
  const runs = TestBed.inject(RunProgress);
  const characters = TestBed.inject(CharacterRepository);
  const castleRun = {
    stage: 'prt_castle', level: 20, time: 90, kills: 15, baseExp: 0, jobExp: 0,
    gear: [], cards: [], eggs: [],
  };

  click('[data-stage="prt_castle"]');
  fixture.componentInstance.onLaunch(true);
  expect(launch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ stageId: 'prt_castle', isStory: true }));
  launch.mockClear();

  runs.settle(character.id, { ...castleRun, win: false });
  fixture.componentRef.setInput('character', characters.read()[0]);
  click('[data-stage="geffen"]');
  const depart = () => root.querySelector<HTMLButtonElement>('[data-action="depart"]')!;
  expect(depart().disabled).toBe(false);
  expect(launch).not.toHaveBeenCalled();

  runs.settle(character.id, {
    ...castleRun, win: true, completedStory: 'prt_castle', mvps: ['high_orc'],
    storyChoice: { promotion: 'knight' },
  });
  fixture.componentRef.setInput('character', characters.read()[0]);
  fixture.detectChanges();

  expect(depart().disabled).toBe(false);
  departAndConfirm(root, fixture);
  expect(launch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ stageId: 'geffen', isStory: false }));
});

it('E2 出發保存累積升級與難度，並清除低階關卡的誓約', () => {
  const { fixture, click, root, storage } = setup();
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);
  fixture.componentInstance.difficulty.set({ ...DEFAULT_DIFFICULTY, bossUp: 1, totem: 1 });
  fixture.detectChanges();
  // 難度選單在「出發」後才出現，因此在選單裡切換旗標再確認。
  click('[data-action="depart"]');
  click('[data-flag="bank"]');
  click('[data-action="confirm"]');
  expect(JSON.parse(storage.get(DIFFICULTY_STORAGE_KEY)!)).toMatchObject({ bank: 1, bossUp: 0, totem: 0 });
  click('[data-action="depart"]');
  expect(root.querySelector('[data-flag="easy"]')).toBeNull();
  click('[data-level="nightmare"]');
  click('[data-action="confirm"]');
  expect(TestBed.inject(DifficultyRepository).load()).toMatchObject({ bank: 1, easy: 0, count: 1.5, events: 1.25 });
  expect(launch).toHaveBeenLastCalledWith(expect.objectContaining({
    stageId: 'prontera', difficulty: expect.objectContaining({ bank: 1, easy: 0, bossUp: 0, count: 1.5 }),
  }));
});

it('選關怪物說明顯示弱點、抗性、HP、遠程、不會移動，並依原作規則處理無弱點／無抗性／_t 與非 jr 怪物', async () => {
  const { fixture, root, click } = setup();
  const i18n = TestBed.inject(TranslateService);
  await i18n.preloadDomains(['stage', 'attribute', 'monster', 'equipment', 'card']);
  await i18n.setLocale('zh-TW');
  fixture.detectChanges();

  const tagTexts = () =>
    Array.from(root.querySelectorAll('.stg-monster-tooltip .stg-tags span'), (el) => el.textContent?.trim() ?? '');

  // Mandragora：地屬性、遠程且不會移動
  click('.stg-mobs button[aria-label="曼陀蘿魔花"]');
  expect(tagTexts()).toEqual([
    '種族: 植物',
    '屬性: 地',
    '大小: 中型',
    '弱點: 火',
    '抗性: 地',
    '遠程',
    '不會移動',
  ]);

  // 切換至西文與英文驗證語系鍵
  await i18n.setLocale('es');
  fixture.detectChanges();
  expect(tagTexts()).toContain('Débil a: Fuego');
  expect(tagTexts()).toContain('Resiste: Tierra');
  expect(tagTexts()).toContain('A distancia');
  expect(tagTexts()).toContain('No se mueve');

  await i18n.setLocale('en');
  fixture.detectChanges();
  expect(tagTexts()).toContain('Weak to: Fire');
  expect(tagTexts()).toContain('Resists: Earth');
  expect(tagTexts()).toContain('Ranged');
  expect(tagTexts()).toContain('Does not move');

  await i18n.preloadDomains(['stage', 'attribute', 'monster', 'equipment', 'card']);
  await i18n.setLocale('zh-TW');
  fixture.detectChanges();

  // Lunatic：無屬性（無弱點與抗性）、可移動近戰
  click('.stg-mobs button[aria-label="瘋兔"]');
  expect(tagTexts()).toContain('屬性: 無屬性');
  expect(tagTexts().some((t) => t.startsWith('弱點:'))).toBe(false);
  expect(tagTexts().some((t) => t.startsWith('抗性:'))).toBe(false);
  expect(tagTexts()).not.toContain('遠程');
  expect(tagTexts()).not.toContain('不會移動');

  // Sewer — Thief Bug Egg：不會移動但非遠程，且暗屬性弱點為神聖、無同屬性抗性
  click('[data-stage="sewer"]');
  click('.stg-mobs button[aria-label="盜蟲卵"]');
  expect(tagTexts()).toContain('弱點: 神聖');
  expect(tagTexts().some((t) => t.startsWith('抗性:'))).toBe(false);
  expect(tagTexts()).toContain('不會移動');
  expect(tagTexts()).not.toContain('遠程');

  // Payon Cave — Archer Skeleton：不死屬性（弱點神聖、無同屬性抗性）且為遠程
  click('[data-stage="payon_cave"]');
  click('.stg-mobs button[aria-label="邪骸弓箭手"]');
  expect(tagTexts()).toContain('弱點: 神聖');
  expect(tagTexts().some((t) => t.startsWith('抗性:'))).toBe(false);
  expect(tagTexts()).toContain('遠程');
  expect(tagTexts()).not.toContain('不會移動');

  // Payon — Angeling：聖屬性（無弱點、抗性神聖）
  click('[data-stage="payon"]');
  const angelingBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('.stg-bosses .stg-boss')).find((b) =>
    b.textContent?.includes('天使波利'),
  )!;
  angelingBtn.click();
  fixture.detectChanges();
  expect(tagTexts().some((t) => t.startsWith('弱點:'))).toBe(false);
  expect(tagTexts()).toContain('抗性: 神聖');

  // Goblin Throne — goblin_1_t：透過 @game/monsters _t 繼承取得風屬性（弱點地、抗性風）
  click('[data-stage="goblin_throne"]');
  click('.stg-mobs button[aria-label="刺刀哥布靈"]');
  expect(tagTexts()).toContain('屬性: 風');
  expect(tagTexts()).toContain('弱點: 地');
  expect(tagTexts()).toContain('抗性: 風');

  // 原作 jr 未收錄的墨蛇保留生命值，省略種族和屬性等標籤。
  const anchor = root.querySelector<HTMLElement>('.stg-mob')!;
  const component = fixture.componentInstance as unknown as { focusMonster(event: FocusEvent, id: string): void };
  component.focusMonster({ currentTarget: anchor } as unknown as FocusEvent, 'ink_snake');
  fixture.detectChanges();
  expect(root.querySelector('.stg-monster-heading')?.textContent).toContain('HP 9,000');
  expect(tagTexts()).toEqual([]);
});

it('使用者 2026-12-08：按「出發」先開難度選單，取消留在選關、確認才進入戰鬥', () => {
  const { fixture, root, click } = setup();
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);

  click('[data-action="depart"]');
  expect(root.querySelector('ro-difficulty-cards')).toBeTruthy();
  expect(launch).not.toHaveBeenCalled();

  // 取消：回到選關畫面，不進入戰鬥。
  click('[data-action="back-info"]');
  expect(root.querySelector('ro-difficulty-cards')).toBeNull();
  expect(launch).not.toHaveBeenCalled();

  // 再次出發並確認：使用目前的難度設定進入戰鬥。
  click('[data-action="depart"]');
  click('[data-action="confirm"]');
  expect(root.querySelector('ro-difficulty-cards')).toBeNull();
  expect(launch).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ stageId: 'prontera', isStory: false }));
});

it('使用者 2026-12-08：難度選單沿用上次的難度設定', () => {
  // 先存一次設定，再建立元件（元件初始化時會載入存檔的難度）。
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: createBrowserStorage(() => sessionStorage) }] });
  sessionStorage.clear();
  TestBed.inject(DifficultyRepository).save({ ...DEFAULT_DIFFICULTY, bank: 1, pace: 3 }, true);
  const fixture = TestBed.createComponent(StageSelectDialogComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'hero', name: 'Hero', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 },
  }));
  fixture.componentRef.setInput('gearScore', 175);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLButtonElement>('[data-action="depart"]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('ro-difficulty-cards')).toBeTruthy();
  expect(fixture.componentInstance.difficulty().bank).toBe(1);
  expect(fixture.componentInstance.difficulty().pace).toBe(3);
});

it('難度視窗開啟後角色等級低於最低等級，確認時不得送出舊的入場資格', () => {
  const { fixture, click } = setup({ mvpsDefeated: ['mastering'] });
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);
  click('[data-stage="sewer"]');
  click('[data-action="depart"]');
  fixture.componentRef.setInput('character', { ...fixture.componentInstance.character(), level: 8 });
  fixture.detectChanges();
  click('[data-action="confirm"]');
  expect(launch).not.toHaveBeenCalled();
});

it('同址樓層共用標記。等級不足的入口仍能查看掉落及跳到前置地點', () => {
  const { root, fixture, click } = setup({ level: 30 });
  TestBed.inject(ExpandedContentSetting).setEnabled(true);
  fixture.detectChanges();
  expect(root.querySelectorAll('[data-location]')).toHaveLength(18);
  click('[data-location="goblin_camp"]');
  click('[data-entry="hunt_goblin_throne"]');
  expect(root.querySelector('[data-stage="goblin_throne"].sel')).toBeTruthy();
  expect(root.querySelector('[data-action="depart"]:disabled')).toBeTruthy();
  expect(root.querySelector('.stg-loot')).toBeTruthy();
  // 頭目掉寶滑過去要出現名稱與說明的提示。
  const overlay = TestBed.inject(OverlayService);
  root.querySelector('.stg-loot')!.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
  expect(overlay.tooltip()).not.toBeNull();
  click('.previous');
  expect(root.querySelector('[data-entry="hunt_goblin_camp"][aria-pressed="true"]')).toBeTruthy();
  click('#expedition-view-tab-list');
  click('[data-stage="deep_tide_rift"]');
  click('#expedition-view-tab-map');
  expect(root.querySelector('[data-location="byalan"][aria-pressed="true"]')).toBeTruthy();
  expect(root.querySelector('[data-entry="hunt_deep_tide_rift"][aria-pressed="true"]')).toBeTruthy();
  TestBed.inject(ExpandedContentSetting).setEnabled(false);
  fixture.detectChanges();
  expect(root.querySelector('[data-location="prontera_field"][aria-pressed="true"]')).toBeTruthy();
  expect(root.querySelector('[data-location="labyrinth"]')).toBeNull();
});

it('世界分頁保留選取入口。區域直接出發，南門無塔樓入口', () => {
  const { root, fixture, click } = setup();
  const service = vi.fn();
  const launch = vi.fn();
  fixture.componentInstance.serviceRequested.subscribe(service);
  fixture.componentInstance.launched.subscribe(launch);
  click('[data-location="sunken_ship"]');
  click('[data-entry="story_sunken_story"]');
  click('#expedition-world-tab-international');
  expect(root.querySelectorAll('[data-location]')).toHaveLength(2);
  expect(root.querySelector('[data-location="louyang"]')).toBeTruthy();
  expect(root.querySelector('[data-action="region"]')).toBeTruthy();
  click('#expedition-world-tab-midgard');
  expect(root.querySelector('[data-entry="story_sunken_story"][aria-pressed="true"]')).toBeTruthy();
  click('[data-location="plaza"]');
  click('[data-entry="tower_endless"]');
  click('[data-action="service"]');
  click('[data-entry="arena_mvp_arena"]');
  click('[data-action="region"]');
  click('[data-location="ant_nest"]');
  click('[data-action="region"]');
  expect(service.mock.calls).toEqual([['tower']]);
  expect(launch.mock.calls.map(([event]) => event.stageId)).toEqual(['mvp_arena', 'ant_nest']);
  fixture.componentRef.setInput('towerAvailable', false);
  fixture.detectChanges();
  expect(root.querySelector('[data-entry="tower_endless"]')).toBeNull();
  expect(root.querySelectorAll('.service')).toHaveLength(2);
});

it('鍵盤縮放會展開樓層，焦點預覽不會更換出發地點', () => {
  const { root, fixture } = setup();
  const pin = root.querySelector<HTMLElement>('[data-location="byalan"]')!;
  pin.dispatchEvent(new FocusEvent('focus'));
  pin.dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }));
  fixture.detectChanges();
  expect(root.querySelector('.branches button')).toBeTruthy();
  expect(root.querySelector('.caption')?.textContent).toContain('16–20');
  expect(fixture.componentInstance.selectedRow()?.stage.id).toBe('prontera');
  pin.dispatchEvent(new KeyboardEvent('keydown', { key: '-', bubbles: true }));
  fixture.detectChanges();
  expect(root.querySelector('.branches')).toBeNull();
});

it('達標角色從每個一般狩獵入口都能進入既有難度確認並送出正確關卡', () => {
  const stages = listStages(true);
  const { fixture, root, click, depart } = setup({
    job: 'knight', jobLevel: 50, levelRules: CURRENT_LEVEL_RULES,
    stagesCleared: [...stages.map(stage => stage.id), 'sunken_story'],
    mvpsDefeated: stages.map(stage => stage.mvp.id),
  });
  TestBed.inject(ExpandedContentSetting).setEnabled(true);
  fixture.componentRef.setInput('gearScore', 9999);
  fixture.detectChanges();
  const launched = vi.fn();
  fixture.componentInstance.launched.subscribe(launched);
  const hunts = listWorldEntries(true).filter(entry => entry.mode === WorldEntryMode.Hunt);
  expect(hunts).toHaveLength(20);
  for (const entry of hunts) {
    click('[data-location="' + entry.locationId + '"]');
    if (root.querySelector('.floors')) click('[data-entry="' + entry.entryId + '"]');
    expect(fixture.componentInstance.canStartNormal(), entry.entryId).toBe(true);
    depart();
    expect(launched).toHaveBeenLastCalledWith(expect.objectContaining({ stageId: entry.stageId, isStory: false }));
  }
  expect(launched).toHaveBeenCalledTimes(hunts.length);
});

it('從共享物品反查兩個入口，跳轉後只顯示該區掉落且不略過資格', () => {
  const { root, fixture, click } = setup({ level: 30 });
  const search = root.querySelector<HTMLInputElement>('ro-hunt-sources input')!;
  search.value = '2296';
  search.dispatchEvent(new Event('input'));
  fixture.detectChanges();
  expect(root.querySelector('[data-source="geffen"]')).toBeTruthy();
  click('[data-source="goblin_throne"]');
  expect(root.querySelector('[data-drop="2502"]')).toBeTruthy();
  expect(root.querySelector('[data-drop="2402"]')).toBeNull();
  expect(root.querySelector('[data-drop="4041"]')).toBeNull();
  expect(root.querySelector<HTMLButtonElement>('[data-action="depart"]')!.disabled).toBe(true);
});

it('聖誕老人提供全部雪夜祭造型，零裝備分數可掛襪出發', () => {
  const { root, fixture, click } = setup();
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);
  fixture.componentRef.setInput('gearScore', 0);
  fixture.componentRef.setInput('stash', { materials: { 7219: 1 } });
  click('#expedition-world-tab-international');
  click('[data-location="xmas"]');
  expect(root.querySelectorAll('[data-costume]')).toHaveLength(28);
  click('ro-festival-offerings input');
  click('[data-action="region"]');
  expect(launch).toHaveBeenCalledWith(expect.objectContaining({ stageId: 'snow_festival', useIncense: true }));
});

it('洛陽直接出發前核對裝備分數，區域內列出自選造型及兩個成就', () => {
  const { root, fixture, click } = setup();
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);
  fixture.componentRef.setInput('stash', { materials: { 7555: 1 } });
  click('#expedition-world-tab-international');
  const depart = root.querySelector<HTMLButtonElement>('[data-action="region"]')!;
  expect(depart.disabled).toBe(true);
  expect(root.querySelectorAll('[data-costume]')).toHaveLength(31);
  expect(root.querySelectorAll('.goal')).toHaveLength(2);
  fixture.componentRef.setInput('gearScore', 470);
  fixture.detectChanges();
  expect(depart.disabled).toBe(false);
  click('ro-festival-offerings input');
  click('[data-action="region"]');
  expect(launch).toHaveBeenCalledWith(expect.objectContaining({ stageId: 'louyang', useIncense: true }));
});

it('古城共用標記，等級不足的角色只能從救援樓層啟動故事', () => {
  const { fixture, root, click } = setup({ job: 'knight', level: 50, jobLevel: 50, levelRules: CURRENT_LEVEL_RULES, mvpsDefeated: ['baphomet'] });
  fixture.componentRef.setInput('gearScore', 10);
  fixture.detectChanges();
  const launched = vi.fn();
  fixture.componentInstance.launched.subscribe(launched);
  click('[data-location="glast_heim"]');
  click('[data-entry="hunt_glast_heim"]');
  expect(fixture.componentInstance.canStartNormal()).toBe(false);
  click('[data-entry="story_glast_rescue"]');
  expect(fixture.componentInstance.selectedRow()?.canStartStory).toBe(true);
  expect(root.querySelector('ro-hunt-sources')).toBeNull();
  click('[data-action="story"]');
  expect(launched).toHaveBeenCalledWith(expect.objectContaining({ stageId: 'glast_rescue', isStory: true }));
});

it('吉芬原野和密穴共用地標，各自顯示門檻、魔物及可出發狀態', async () => {
  const { fixture, root, click } = setup({ mvpsDefeated: ['dark_lord'], level: 55 });
  await TestBed.inject(TranslateService).preloadDomains(['stage', 'monster', 'equipment', 'card']);
  fixture.componentRef.setInput('gearScore', 489);
  fixture.detectChanges();
  click('[data-location="geffen_field"]');
  click('[data-entry="hunt_geffen_dungeon"]');
  expect(fixture.componentInstance.canStartNormal()).toBe(false);
  expect(root.querySelector('.banner-box img')?.getAttribute('src')).toBe('assets/stages/geffen_dungeon.jpg');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('夢魘領主');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('雄壯小惡魔');
  expect(root.querySelector('.stg-bosses')?.textContent).toContain('死靈');
  expect(root.textContent).toContain('0.6');
  fixture.componentRef.setInput('character', { ...fixture.componentInstance.character(), level: 56 });
  fixture.detectChanges();
  expect(fixture.componentInstance.canStartNormal()).toBe(true);
  click('[data-entry="hunt_geffen"]');
  expect(root.querySelector('.banner-box img')?.getAttribute('src')).toBe('assets/stages/geffen.jpg');
});

it('遠征難度選單只列可用配置，切換保留核心與放逐，也能改回目前配點', () => {
  const expedition = { core: 'bash', banished: ['provoke'], talentLoadout: '甲' };
  const { fixture, root, click } = setup({ expedition, talentLoadouts: [
    { name: '甲', talents: {} }, { name: '乙', talents: {} },
    { name: '異職', talents: { 'mage.1.glaciation': 1 } },
  ] });
  fixture.componentInstance.loadoutChanged.subscribe(hero => fixture.componentRef.setInput('character', hero));
  click('[data-action="depart"]');
  const choice = root.querySelector<HTMLSelectElement>('.talent-choice select')!;
  expect(Array.from(choice.options, option => option.value)).toEqual(['', '甲', '乙']);
  expect(choice.value).toBe('甲');
  for (const name of ['乙', '']) {
    choice.value = name;
    choice.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(fixture.componentInstance.character().expedition).toEqual({
      core: 'bash', banished: ['provoke'], ...(name && { talentLoadout: name }),
    });
    expect(root.querySelector('[data-action="confirm"]')).toBeTruthy();
  }
});
