import { BattleSessionHost } from '@web/adapters/battle';
import { Component, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ACCOUNT_STASH_STORAGE_KEY, normalizeAccountStash } from '@game/inventory';
import { CHARACTER_STORAGE_KEY, normalizeCharacter, type CharacterV1 } from '@game/characters';
import { COSMETICS_STORAGE_KEY } from '@game/inventory';
import { PET_STORAGE_KEY } from '@game/inventory';
import { TOWER_REPLAY_STORAGE_KEY } from '@game/stages';
import { TrainingToolsComponent } from '@web/ui/training-tools';
import type { TrainingIntent } from '@game/stages';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clonePracticeConfig } from '@game/stages';
import { trainingPageOptions } from '../model/training-page-options';
import { TrainingGroundPage } from './training-ground.page';

const character: CharacterV1 = {
  id: 'trainee', name: '訓練法師', job: 'mage', slot: 0, createdAt: 10, level: 18, jobLevel: 8,
  record: {}, look: { gender: 'f', hair: 1, hairColor: 1, cloth: 0 },
  stats: { int: 20 }, talents: { 'mage.0.fire_mastery': 1 },
  equipped: { weapon: 'equipped-weapon' }, pet: 'poring',
};
const equipped = { uid: 'equipped-weapon', itemId: 1601, cards: [4001], jewels: [{ id: 'ruby' }] };
const inventory = [equipped, { uid: 'other-gear', itemId: 1201, cards: [] }];
const pets = { pets: { poring: { intimacy: 25, acc: true } } };
const cosmetics = { head_top: 5367 };
const selectedKey = 'ro-survivors.selected-character.v1';

/** 訓練場路由測試使用的非訓練頁，隔離其他頁面的正常寫入。 */
@Component({ template: '' })
class RouteStub {}

/** 準備各種進度與寫入攔截。刻意使用可觸發遷移的舊倉庫。 */
function trackedStorage() {
  const entries = new Map([
    [CHARACTER_STORAGE_KEY, JSON.stringify([character, { ...character, id: 'other', name: '另一角色', slot: 1 }])],
    [selectedKey, 'other'],
    [ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ inventory, zeny: 500 })],
    [PET_STORAGE_KEY, JSON.stringify(pets)],
    [COSMETICS_STORAGE_KEY, JSON.stringify({ owned: [5367], worn: { trainee: cosmetics } })],
    ['ro-survivors.achievements.v1', '{ "progress": 4 }'],
    ['ro-survivors.stages-seen.v1.trainee', '[ "prontera" ]'],
    ['ro-survivors.run.v1.trainee', '{ "runId": "ongoing" }'],
    [TOWER_REPLAY_STORAGE_KEY, '[ { "id": "previous" } ]'],
  ]);
  const storage = {
    keys: () => [...entries.keys()],
    read: (key: string) => entries.get(key) ?? null,
    write: vi.fn(() => { throw new Error('訓練場寫入存檔。'); }),
    remove: vi.fn(() => { throw new Error('訓練場移除存檔。'); }),
  } satisfies StoragePort;
  return { entries, storage };
}

/** 由測試路由建立訓練頁並保留真實表單和導航。 */
async function openHarness(
  storage: StoragePort, url: string,
  host: object = { session: signal(null), createSession: () => ({ mount: async () => {} }) },
): Promise<RouterTestingHarness> {
  TestBed.configureTestingModule({
    providers: [
      { provide: LOCAL_STORAGE_PORT, useValue: storage },
      { provide: TranslateService, useValue: { t: (key: string, args?: Record<string, string>) => args?.['command'] ?? key } },
      provideRouter([
        { path: 'training-ground', component: TrainingGroundPage },
        { path: 'town', component: RouteStub },
        { path: 'characters', component: RouteStub },
      ]),
    ],
  });
  // 路由測試隔離 WebGL 與網路。瀏覽器驗證另用真實宿主執行整個場次。
  TestBed.overrideComponent(TrainingGroundPage, {
    set: { providers: [{ provide: BattleSessionHost, useValue: host }] },
  });
  return RouterTestingHarness.create(url);
}

/** 以表單提交事件保留原生 submitter。 */
function submit(parent: HTMLElement, selector: string): void {
  const button = parent.querySelector<HTMLButtonElement>(selector)!;
  expect(button).toBeTruthy();
  button.form!.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: button }));
}

/** 在訓練頁提交斜線指令。 */
function command(page: HTMLElement, value: string): void {
  page.querySelector<HTMLInputElement>('input[name="command"]')!.value = value;
  submit(page, '.command button');
}

afterEach(() => TestBed.resetTestingModule());

describe('訓練場角色複本與唯讀路由', () => {
  it('深複製角色素質、天賦、裝備內部欄位、寵物與外觀', () => {
    const source = normalizeCharacter(character);
    const stash = normalizeAccountStash({ inventory });
    const config = clonePracticeConfig(source, stash, pets, cosmetics, true);
    expect(config).toMatchObject({ stageId: 'prontera', mapId: 'prt_fild08', dummyRespawn: 'next-step-same-slot' });
    expect(config.character).toEqual(source);
    expect(config.character).not.toBe(source);
    expect(config.character.stats).not.toBe(source.stats);
    expect(config.character.talents).not.toBe(source.talents);
    expect(config.character.look).not.toBe(source.look);
    expect(config.stash.inventory).toHaveLength(1);
    expect(config.stash.inventory[0]).toEqual(equipped);
    expect(config.stash.inventory[0]?.cards).not.toBe(equipped.cards);
    expect(config.stash.inventory[0]?.jewels?.[0]).not.toBe(equipped.jewels[0]);
    expect(config.pets.pets['poring']).not.toBe(pets.pets.poring);
    expect(config.cosmetics).toEqual(cosmetics);
    expect(config.cosmetics).not.toBe(cosmetics);
  });

  it('以職系、擴充開關及技能資料建立選項', () => {
    const mage = normalizeCharacter(character);
    const wizard = normalizeCharacter({ ...character, promotion: 'wizard' });
    const stash = normalizeAccountStash();
    const standard = trainingPageOptions(clonePracticeConfig(mage, stash, pets, {}, true));
    const expanded = trainingPageOptions(clonePracticeConfig(wizard, stash, pets, {}, true));
    const disabled = trainingPageOptions(clonePracticeConfig(wizard, stash, pets, {}, false));
    expect(standard.skillOptions).toContainEqual(expect.objectContaining({ id: 'firebolt', maxRank: 8 }));
    expect(standard.skillOptions.map(({ id }) => id)).not.toContain('sightrasher');
    expect(expanded.skillOptions.map(({ id }) => id)).toEqual(expect.arrayContaining(['firebolt', 'sightrasher']));
    expect(expanded.skillOptions.some(({ id }) => id === 'bash' || id === 'endow_quake')).toBe(false);
    expect(disabled.skillOptions.map(({ id }) => id)).not.toContain('sightrasher');
    expect(expanded.runItemOptions.length).toBeGreaterThan(disabled.runItemOptions.length);
  });

  it('表單、作弊指令、返回連結、路由切換及重建前後皆保留進度原字串', async () => {
    const { entries, storage } = trackedStorage();
    const before = [...entries];
    const harness = await openHarness(storage, '/training-ground?characterId=trainee');
    const page = harness.routeNativeElement!;
    const toggle = page.querySelector<HTMLButtonElement>('.switch')!;
    const drawer = page.querySelector<HTMLElement>('#practice-tools')!;
    expect(drawer.hidden).toBe(true);
    const canvas = page.querySelector('battle-arena-canvas');
    toggle.click();
    harness.detectChanges();
    expect(drawer.hidden).toBe(false);
    expect(page.querySelector('.summary')?.parentElement?.hidden).toBe(true);
    const field = drawer.querySelector<HTMLInputElement>('input[name="count"]')!;
    field.value = '2';
    toggle.click();
    harness.detectChanges();
    expect(page.querySelector('battle-arena-canvas')).toBe(canvas);
    expect(page.querySelector('.summary')?.parentElement?.hidden).toBe(false);
    toggle.click();
    harness.detectChanges();
    expect(field.value).toBe('2');
    const drill = page.querySelector('ro-mage-drill')!;
    for (const action of ['learn', 'learn', 'learn', 'learn', 'step', 'save', 'step', 'restore']) {
      drill.querySelector<HTMLButtonElement>('[data-action="' + action + '"]')!.click();
      harness.detectChanges();
    }
    expect(drill.querySelectorAll('li')).toHaveLength(5);
    expect(drill.querySelector('output')?.textContent).toContain('1090');
    const tools = page.querySelector('ro-training-tools')!;
    const component = harness.fixture.debugElement.query(By.directive(TrainingToolsComponent)).injector.get(TrainingToolsComponent);
    const received: TrainingIntent[] = [];
    component.intent.subscribe((intent) => received.push(intent));
    expect(page.querySelector('.summary h2')?.textContent).toContain('訓練法師');
    expect(page.querySelector('.summary')?.textContent).toMatch(
      /attribute\.derived\.maxHp\s+\d+\s+·\s+attribute\.derived\.meleeAtk\s+\d+\s+·\s+attribute\.derived\.matk\s+\d+/,
    );
    for (const action of ['replaceDummies', 'updateDummies', 'clearDummies', 'setSkill', 'removeSkill',
      'setTalent', 'setStat', 'setLevel', 'grantRunItem']) {
      submit(page, `button[value="${action}"]`);
      harness.detectChanges();
      expect(tools.querySelector('[role="alert"]')).toBeNull();
      expect(received.at(-1)?.type).toBe(action);
      expect(page.querySelector('[role="status"]')?.textContent?.trim()).toBeTruthy();
    }
    expect(received).toHaveLength(9);
    expect(page.querySelector<HTMLButtonElement>('button[value="useRunItem"]')?.disabled).toBe(true);
    const hp = page.querySelector<HTMLInputElement>('input[name="hp"]')!;
    hp.value = '';
    submit(page, 'button[value="replaceDummies"]');
    harness.detectChanges();
    expect(tools.querySelector('[role="alert"]')).not.toBeNull();
    expect(received).toHaveLength(9);

    command(page, '/help');
    harness.detectChanges();
    const status = page.querySelector('[role="status"]')!;
    expect(status.textContent).toContain('/lv');
    expect(status.textContent).not.toContain('/spawn');
    for (const text of ['/boss', '/lv 999', '/stat int 99', '/skill firebolt 5', '/exp 99', '/zeny 100',
      '/hp', '/god', '/spawn poring 1 boss', '/item 1601 2 rare', '/card 4001', '/kill', '/time 12:00',
      '/speed 2x', '/levelup', '/chest', '/crit 150%', '/double 120%', '/unknown']) {
      command(page, text);
      harness.detectChanges();
      expect(status.textContent?.trim()).toBeTruthy();
    }
    expect([...entries]).toEqual(before);

    const link = page.querySelector<HTMLAnchorElement>('a')!;
    expect(link.getAttribute('href')).toBe('/town?characterId=trainee');
    link.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/town?characterId=trainee');
    await harness.navigateByUrl('/training-ground?characterId=trainee', TrainingGroundPage);
    expect(harness.routeNativeElement?.querySelector('[role="status"]')?.textContent?.trim()).toBe('');
    await harness.navigateByUrl('/characters', RouteStub);
    await harness.navigateByUrl('/training-ground', TrainingGroundPage);
    expect(harness.routeNativeElement?.querySelector('.summary h2')?.textContent).toContain('另一角色');
    harness.fixture.destroy();
    expect([...entries]).toEqual(before);
    expect(storage.write).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('明確指定的角色不存在時導回角色選擇', async () => {
    const { storage } = trackedStorage();
    await openHarness(storage, '/training-ground?characterId=unknown');
    expect(TestBed.inject(Router).url).toBe('/characters');
    expect(storage.write).not.toHaveBeenCalled();
  });

  it('限時測試期間鎖定指令，時間到暫停並可複製結果', async () => {
    const { storage } = trackedStorage();
    const state = { phase: 'playing', wave: { elapsedMs: 1000 }, damageLog: [] as unknown[] };
    /** 接住頁面註冊的重繪回呼，由測試直接推進戰況。 */
    let paint: (next: unknown) => void = () => {};
    const session = { mount: async () => {}, visible: () => true, state, simulator: {} };
    const writeText = vi.fn(async (_text: string) => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const harness = await openHarness(storage, '/training-ground?characterId=trainee', {
      session: signal(session),
      createSession: (_: unknown, __: unknown, hooks: { onPaint: typeof paint }) => {
        paint = hooks.onPaint;
        return { ...session, visible: () => false };
      },
    });
    const page = harness.routeNativeElement!;
    // 暫停會重建完整 HUD。這裡只確認時間到時要求暫停。
    const component = harness.routeDebugElement!.componentInstance as { togglePause(): void; refresh(): void };
    vi.spyOn(component, 'refresh').mockImplementation(() => {});
    const pause = vi.spyOn(component, 'togglePause').mockImplementation(() => {});
    page.querySelector<HTMLButtonElement>('[data-test-start]')!.click();
    harness.detectChanges();
    command(page, '/lv 99');
    harness.detectChanges();
    expect(page.querySelector('[role="status"]')?.textContent).toContain('training.test.locked');

    paint({ ...state, wave: { elapsedMs: 301_000 }, damageLog: [{ skillId: 'firebolt', totalDamage: 600 }] });
    harness.detectChanges();
    expect(pause).toHaveBeenCalledOnce();
    page.querySelector<HTMLButtonElement>('[data-test-copy]')!.click();
    await harness.fixture.whenStable();
    expect(writeText.mock.calls[0]![0]).toContain('training.test.total 600');
    vi.unstubAllGlobals();
  });
});
