import { TestBed } from '@angular/core/testing';
import { normalizeCharacter, type CharacterV1 } from '@entities/character';
import { DEFAULT_DIFFICULTY, DIFFICULTY_STORAGE_KEY } from '@entities/difficulty';
import { DifficultyRepository } from '@features/difficulty';
import { TranslateService, type Locale } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT, createBrowserStorage } from '@shared/lib/storage';
import { expect, it, vi } from 'vitest';
import { StageSelectDialogComponent } from './stage-select-dialog.component';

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

  const labels: readonly [Locale, string, string][] = [
    ['zh-TW', '普隆德拉原野', '普隆德拉南方'],
    ['es', 'Campos de Prontera', 'Al sur de Prontera'],
    ['en', 'Prontera Fields', 'South of Prontera'],
  ];
  const root: HTMLElement = fixture.nativeElement;
  for (const [locale, name, place] of labels) {
    await i18n.setLocale(locale);
    fixture.detectChanges();
    expect(root.querySelector('[data-stage="prontera"] b')?.textContent?.trim()).toBe(name);
    expect(root.querySelector('.banner-overlay h3')?.textContent?.trim()).toBe(name);
    expect(root.querySelector('.banner-overlay span')?.textContent?.trim()).toBe(`${place} · Lv 1–8 · Tier 1`);
  }
});

function setup(progress: Partial<CharacterV1> = {}) {
  const storage = new Map<string, string>();
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: {
    keys: () => [...storage.keys()], read: (key: string) => storage.get(key) ?? null,
    write: (key: string, value: string) => storage.set(key, value), remove: (key: string) => storage.delete(key),
  } }] });
  const fixture = TestBed.createComponent(StageSelectDialogComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'hero', name: 'Hero', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 }, ...progress,
  }));
  fixture.componentRef.setInput('gearScore', 175);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const click = (selector: string) => {
    root.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  };
  return { fixture, root, click, storage };
}

it('E1 顯示十二張關卡橫幅，鎖定關卡不能出發且不受上一張橫幅失敗影響', () => {
  const { root, click } = setup();
  const stageIds = ['prontera', 'sewer', 'sunken', 'byalan', 'payon', 'payon_cave', 'prt_castle', 'geffen',
    'goblin_camp', 'goblin_throne', 'pyramid', 'louyang'];
  const rows = Array.from(root.querySelectorAll('[data-stage]'), (row) => row.getAttribute('data-stage'));
  expect(rows.sort()).toEqual(stageIds.sort());
  const banner = () => root.querySelector<HTMLImageElement>('.banner-box img')!;
  banner().dispatchEvent(new Event('error'));
  expect(banner().style.display).toBe('none');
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

it('E2 出發保存 bank 與 easy，並清除低階關卡隱藏的 Tier 3 詞綴', () => {
  const { fixture, click, storage } = setup();
  const launch = vi.fn();
  fixture.componentInstance.launched.subscribe(launch);
  fixture.componentInstance.difficulty.set({ ...DEFAULT_DIFFICULTY, bossUp: 1, totem: 1 });
  fixture.detectChanges();
  click('[data-flag="bank"]');
  click('[data-action="depart"]');
  expect(JSON.parse(storage.get(DIFFICULTY_STORAGE_KEY)!)).toMatchObject({ bank: 1, bossUp: 0, totem: 0 });
  click('[data-flag="easy"]');
  click('[data-action="depart"]');
  expect(TestBed.inject(DifficultyRepository).load()).toMatchObject({ bank: 1, easy: 1, count: 2.5, events: 2 });
  expect(launch).toHaveBeenLastCalledWith(expect.objectContaining({
    stageId: 'prontera', difficulty: expect.objectContaining({ bank: 1, easy: 1, bossUp: 0, count: 2.5 }),
  }));
});
