import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { ACCOUNT_STASH_STORAGE_KEY, COSMETICS_STORAGE_KEY } from '@game/inventory';
import { CHARACTER_STORAGE_KEY, CURRENT_LEVEL_RULES, normalizeCharacter, type CharacterV1 } from '@game/characters';
import { DEFAULT_DIFFICULTY, TOWER_BLOCKS } from '@game/stages';
import { BOSS_TREE_RULES, type RunSnapshotInspection, type RunSnapshotV1 } from '@game';
import { RunProgress } from '@web/adapters/run-progress';
import { MenuAudio } from '@web/adapters/settings';
import { FESTIVAL_INCENSE_ID, FESTIVAL_FRAGMENT_IDS, MS008_PRIZE_UNLOCK, TRAINING_GROUND_NPC_ID } from '@game/stages';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { OverlayService } from '@web/ui/controls';
import { By } from '@angular/platform-browser';
import { TownComponent } from './town.component';

const hero: CharacterV1 = {
  id: 'town-test', slot: 0, name: 'Town Test', job: 'swordsman',
  look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 }, record: {},
};

/** 建立廣場測試環境，並分隔各案例的存檔。 */
function setup(
  snapshot: RunSnapshotV1 | null = null,
  materials: Record<number, number> = {},
  resumeFailed?: string,
) {
  const storage = createBrowserStorage(() => sessionStorage);
  storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
  storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 700, materials }));
  storage.write(COSMETICS_STORAGE_KEY, JSON.stringify({ owned: [5016], worn: {} }));
  const run = {
    read: vi.fn(() => snapshot),
    inspect: vi.fn<() => RunSnapshotInspection>(() => (snapshot
      ? { state: 'ok', snapshot } : { state: 'empty', snapshot: null })),
    clearUnreadable: vi.fn(),
    discard: vi.fn(() => snapshot),
    abandon: vi.fn(() => snapshot),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]), { provide: LOCAL_STORAGE_PORT, useValue: storage },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ characterId: hero.id, ...(resumeFailed && { resumeFailed }) }) } } },
      { provide: MenuAudio, useValue: { playUi: vi.fn() } },
      { provide: RunProgress, useValue: run },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(TownComponent);
  return { fixture, town: fixture.componentInstance, storage, navigate, run };
}

afterEach(() => sessionStorage.clear());

describe('TownComponent', () => {
  it.each([
    { source: 'character', section: 'pets', service: 'ro-petkeeper', scroll: '.cp-tab-body' },
    { source: 'character', section: 'job', service: 'ro-achievements', scroll: '.cp-tab-body' },
    { source: 'wiki', section: 'pets', service: 'ro-petkeeper', scroll: '.wk-detail' },
    { source: 'wiki', section: 'more', service: 'ro-achievements', scroll: '.wk-detail' },
  ])('關閉 $service 後回到 $source 的 $section、捲動位置及按鈕', async ({ source, section, service, scroll }) => {
    vi.spyOn(TownComponent.prototype, 'ngAfterViewInit').mockResolvedValue();
    for (const [method, open] of [['showModal', true], ['close', false]] as const) {
      const prototype = HTMLDialogElement.prototype;
      const original = Object.getOwnPropertyDescriptor(prototype, method);
      Object.defineProperty(prototype, method, {
        configurable: true, value: function (this: HTMLDialogElement) { this.open = open; },
      });
      onTestFinished(() => {
        if (original) Object.defineProperty(prototype, method, original);
        else Reflect.deleteProperty(prototype, method);
      });
    }
    const { fixture, town } = setup();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const sourceDialog = root.querySelector<HTMLDialogElement>('dialog.town-dialog')!;
    if (source === 'character') town['openCharacterPanel']();
    else town['interactNpc']('librarian');
    fixture.detectChanges();
    const chapter = source === 'wiki'
      ? sourceDialog.querySelector<HTMLButtonElement>(`[data-section="${section}"]`)
      : Array.from(sourceDialog.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
        .find(tab => tab.textContent?.includes(`character.tabs.${section}`));
    chapter!.click();
    fixture.detectChanges();

    const trigger = sourceDialog.querySelector<HTMLButtonElement>('ro-npc-shortcut button')!;
    const scrollArea = sourceDialog.querySelector<HTMLElement>(scroll)!;
    expect(trigger).toBeTruthy();
    scrollArea.scrollTop = 32;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();

    const npcDialog = root.querySelector<HTMLDialogElement>(`${service} dialog[open]`)!;
    expect(npcDialog).toBeTruthy();
    expect(sourceDialog.open).toBe(false);
    // Node 的原生對話框替身不會移動焦點或在重開時調整捲動。
    trigger.blur();
    scrollArea.scrollTop = 0;
    npcDialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(root.querySelector(`${service} dialog[open]`)).toBeNull();
    expect(sourceDialog.open).toBe(true);
    expect(sourceDialog.querySelector('ro-npc-shortcut button')).toBe(trigger);
    expect(scrollArea.scrollTop).toBe(32);
    expect(document.activeElement).toBe(trigger);
  });

  it('角色視窗已套用介面比例並讓內部提示沿用該比例', () => {
    vi.spyOn(TownComponent.prototype, 'ngAfterViewInit').mockResolvedValue();
    const { fixture, town } = setup();
    fixture.detectChanges();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector('dialog.town-dialog') as HTMLDialogElement;
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };
    town['openCharacterPanel']();
    fixture.detectChanges();

    const style = getComputedStyle(dialog);
    expect(dialog.querySelector('ro-character-panel ro-overlay-host')).toBeTruthy();
    expect(style.getPropertyValue('--ro-tooltip-zoom')).toBe('1');
  });

  it('使用儲存介面的倉庫和外觀，角色變更後重新讀取', () => {
    const { town, storage } = setup();
    expect(town['stash']().kafra).toBe(700);
    expect(town['cosmetics']().owned).toContain(5016);
    const character = { ...normalizeCharacter(hero), look: { ...hero.look, cloth: 2 } };
    town['saveChange']({ character });
    expect(town['activeCharacter']()?.look.cloth).toBe(2);
    expect(storage.read(CHARACTER_STORAGE_KEY)).toContain('"cloth":2');
  });

  it.each([
    ['vendor', 'shop'], ['petkeeper', 'petkeeper'], ['stylist', 'cosmetics'], ['chronicle', 'achievements'],
  ])('將 %s 接到 %s 視窗', (npc, window) => {
    const { town } = setup();
    town['interactNpc'](npc);
    expect(town['activeWindow']()).toBe(window);
    town['closeWindow']();
    expect(town['activeWindow']()).toBeNull();
  });

  it('依固定路由規格出征', () => {
    const { town, navigate } = setup();
    town['launchStage']({ stageId: 'prontera', isStory: false, difficulty: DEFAULT_DIFFICULTY });
    expect(navigate).toHaveBeenCalledWith(['/battle'], { queryParams: { stageId: 'prontera', characterId: hero.id } });
  });

  it.each([false, true])('兩地僅由隊長提供活動與副本，保留獎勵和據點服務。南門 %s', south => {
    const fragment = FESTIVAL_FRAGMENT_IDS[0];
    const { fixture, town, navigate } = setup(null, { [fragment]: 7 });
    fixture.componentRef.setInput('southGate', south);
    town['saveChange']({ stash: { ...town['stash'](), unlocks: [MS008_PRIZE_UNLOCK] } });
    for (const id of ['festival', 'special', 'event']) {
      expect(town['plazaNpcs']().some(npc => npc.id === id)).toBe(false);
      town['nearNpcId'].set(id);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      expect(town['activeWindow']()).toBeNull();
    }
    for (const stage of ['louyang', 'mvp_arena']) {
      town['interactNpc']('captain');
      expect(town['activeWindow']()).toBe('stages');
      town['launch'](stage, false);
      expect(navigate).toHaveBeenLastCalledWith(['/battle'], {
        queryParams: expect.objectContaining({ stageId: stage }),
      });
      town['closeWindow']();
      expect(town['specialPrizeClaimed']()).toBe(true);
      expect(town['stash']().materials[fragment]).toBe(7);
      expect(town['cosmetics']().owned).toContain(5016);
    }
    town['interactNpc']('tower');
    expect(town['activeWindow']()).toBe(south ? null : 'tower');
    town['closeWindow']();
    navigate.mockClear();
    town['interactNpc'](TRAINING_GROUND_NPC_ID);
    if (south) expect(navigate).not.toHaveBeenCalled();
    else expect(navigate).toHaveBeenCalledWith(['/training-ground'], { queryParams: { characterId: hero.id } });
  });

  it('南門沿用角色與倉庫，允許燈籠節和特殊副本出發，並返回中心廣場', () => {
    const { fixture, town, navigate } = setup(null, { [FESTIVAL_INCENSE_ID]: 2 });
    town['travelBetweenHubs']();
    expect(navigate).toHaveBeenLastCalledWith(['/town'], {
      queryParams: { characterId: hero.id, hub: 'south-gate' },
    });

    fixture.componentRef.setInput('southGate', true);
    expect(town['stash']().kafra).toBe(700);
    for (const [id, window] of [
      ['captain', 'stages'], ['vendor', 'shop'], ['smith', 'smith'],
      ['petkeeper', 'petkeeper'], ['stylist', 'cosmetics'],
      ['librarian', 'wiki'], ['chronicle', 'achievements'], ['kafra', 'presets'],
    ]) {
      town['interactNpc'](id);
      expect(town['activeWindow']()).toBe(window);
      town['closeWindow']();
    }
    town['interactNpc']('armory');
    expect(town['activeWindow']()).toBeNull();
    town['interactNpc']('jeweler');
    expect(town['activeWindow']()).toBeNull();
    town['interactNpc']('tower');
    expect(town['activeWindow']()).toBeNull();
    town['launch']('louyang', false, true);
    expect(town['stash']().materials[FESTIVAL_INCENSE_ID]).toBe(1);
    expect(navigate).toHaveBeenLastCalledWith(['/battle'], {
      queryParams: { stageId: 'louyang', characterId: hero.id, incense: 1, returnHub: 'south-gate' },
    });
    town['launch']('mvp_arena', false);
    expect(navigate).toHaveBeenLastCalledWith(['/battle'], {
      queryParams: { stageId: 'mvp_arena', characterId: hero.id, returnHub: 'south-gate' },
    });
    town['travelBetweenHubs']();
    expect(navigate).toHaveBeenLastCalledWith(['/town'], { queryParams: { characterId: hero.id } });
  });

  it('在續玩和捨棄時套用各自的關卡', () => {
    const snapshot: RunSnapshotV1 = {
      v: 1, bossTreeRules: BOSS_TREE_RULES, stage: 'sewer', time: 65, charExp: { base: 25 }, player: { x: 100, y: 100 },
      slots: [], passives: [], passiveRank: [], runItems: [], runLoot: [], runCards: [], weapons: [], bosses: [], pickups: [],
    };
    const { town, navigate, run } = setup(snapshot);
    const launch = { stageId: 'prontera', isStory: false, difficulty: DEFAULT_DIFFICULTY };

    town['launchStage'](launch);
    expect(town['activeWindow']()).toBe('suspended');
    expect(navigate).not.toHaveBeenCalled();
    town['resumeRun']();
    expect(navigate).toHaveBeenLastCalledWith(['/battle'], { queryParams: { stageId: 'sewer', characterId: hero.id, resume: 1 } });

    town['launchStage'](launch);
    town['discardRun']();
    expect(run.discard).toHaveBeenCalledWith(hero.id);
    expect(navigate).toHaveBeenLastCalledWith(['/battle'], { queryParams: { stageId: 'prontera', characterId: hero.id } });
  });

  it('擴充關卡關閉擴充內容時，繼續會說明原因而不是沒有反應', () => {
    const snapshot: RunSnapshotV1 = {
      v: 1, bossTreeRules: BOSS_TREE_RULES, stage: 'orc_village', time: 65, charExp: { base: 25 }, player: { x: 100, y: 100 },
      slots: [], passives: [], passiveRank: [], runItems: [], runLoot: [], runCards: [], weapons: [], bosses: [], pickups: [],
    };
    const { town, navigate } = setup(snapshot);
    town['launchStage']({ stageId: 'prontera', isStory: false, difficulty: DEFAULT_DIFFICULTY });
    expect(town['activeWindow']()).toBe('suspended');

    // 擴充內容預設開啟：可以續玩。
    expect(town['resumeBlocked']()).toBeNull();
    town['preferences'].patch({ expandedContent: false });
    expect(town['resumeBlocked']()).toMatchObject({ reason: 'expanded-disabled' });

    navigate.mockClear();
    town['resumeRun']();
    // 不能續玩時不導覽，但一定要留下說明。
    expect(navigate).not.toHaveBeenCalled();
    expect(town['notice']()?.title).toBe('plaza.town.resumeExpandedDisabled');
  });

  it('續玩受阻時畫面顯示原因並停用「繼續」', () => {
    vi.spyOn(TownComponent.prototype, 'ngAfterViewInit').mockResolvedValue();
    const snapshot: RunSnapshotV1 = {
      v: 1, bossTreeRules: BOSS_TREE_RULES, stage: 'toy_factory', time: 65, charExp: { base: 25 }, player: { x: 100, y: 100 },
      slots: [], passives: [], passiveRank: [], runItems: [], runLoot: [], runCards: [], weapons: [], bosses: [], pickups: [],
    };
    const { fixture, town } = setup(snapshot);
    fixture.detectChanges();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector('dialog.town-dialog') as HTMLDialogElement;
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };

    town['preferences'].patch({ expandedContent: false });
    town['launchStage']({ stageId: 'prontera', isStory: false, difficulty: DEFAULT_DIFFICULTY });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.resume-block')?.textContent?.trim()).toBe('plaza.town.resumeExpandedDisabled');
    const resume = Array.from(element.querySelectorAll('.resume-actions button'))
      .find((b) => b.textContent?.includes('plaza.town.resume')) as HTMLButtonElement | undefined;
    expect(resume?.disabled).toBe(true);

    // 開啟擴充內容後即可續玩，說明也跟著消失。
    town['preferences'].patch({ expandedContent: true });
    fixture.detectChanges();
    expect(element.querySelector('.resume-block')).toBeNull();
    expect((Array.from(element.querySelectorAll('.resume-actions button'))
      .find((b) => b.textContent?.includes('plaza.town.resume')) as HTMLButtonElement | undefined)?.disabled).toBe(false);
  });

  it('開啟放棄續玩的二次確認時先聚焦取消', async () => {
    vi.spyOn(TownComponent.prototype, 'ngAfterViewInit').mockResolvedValue();
    const snapshot: RunSnapshotV1 = {
      v: 1, bossTreeRules: BOSS_TREE_RULES, stage: 'prontera', time: 65, charExp: { base: 0 }, player: { x: 100, y: 100 },
      slots: [], passives: [], passiveRank: [], runItems: [], runLoot: [], runCards: [], weapons: [], bosses: [], pickups: [],
    };
    const { fixture, town, run } = setup(snapshot);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const dialog = root.querySelector<HTMLDialogElement>('dialog.town-dialog')!;
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };

    town['launchStage']({ stageId: 'prontera', isStory: false, difficulty: DEFAULT_DIFFICULTY });
    fixture.detectChanges();
    const abandon = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button'))
      .find(button => button.textContent?.trim() === 'plaza.town.abandon');
    expect(abandon).toBeTruthy();
    abandon!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(root.ownerDocument.activeElement?.textContent?.trim()).toBe('global.cancel');
    expect(run.abandon).not.toHaveBeenCalled();
  });

  it.each(['discard', 'abandon'] as const)('顯示舊局選項，只有玩家選擇 %s 才處理快照', (action) => {
    vi.spyOn(TownComponent.prototype, 'ngAfterViewInit').mockResolvedValue();
    const snapshot: RunSnapshotV1 = {
      v: 1, stage: 'sewer', time: 65, charExp: { base: 25 }, player: { x: 100, y: 100 },
      slots: [], passives: [], passiveRank: [], runItems: [], runLoot: [], runCards: [], weapons: [], bosses: [], pickups: [],
    };
    const { fixture, town, navigate, run } = setup(snapshot);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const dialog = element.querySelector('dialog.town-dialog') as HTMLDialogElement;
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };
    const launch = { stageId: 'prontera', isStory: false, difficulty: DEFAULT_DIFFICULTY };
    town['launchStage'](launch);
    fixture.detectChanges();
    expect(element.querySelector('.resume-block')?.textContent?.trim()).toBe('plaza.town.resumeBossVersionExpired');
    expect(element.querySelector('.resume-actions button:disabled')).toBeTruthy();
    expect(element.querySelector('.resume-actions')?.textContent).toContain('plaza.town.settleOldBossRun');
    expect(element.textContent).toContain('plaza.town.resolveOldBossRun');

    town['resumeRun']();
    town['closeWindow']();
    expect(navigate).not.toHaveBeenCalled();
    expect(run.discard).not.toHaveBeenCalled();
    expect(run.abandon).not.toHaveBeenCalled();
    town['launchStage'](launch);
    if (action === 'abandon') {
      town['askAbandon']();
      expect(run.abandon).not.toHaveBeenCalled();
      town['abandonRun']();
    } else {
      town['discardRun']();
    }
    expect(run[action]).toHaveBeenCalledExactlyOnceWith(hero.id);
  });

  it('直接續玩過期快照退回廣場時，開啟舊局提示供玩家處理', () => {
    vi.spyOn(TownComponent.prototype, 'ngAfterViewInit').mockResolvedValue();
    const dialogPrototype = HTMLDialogElement.prototype;
    const originalShowModal = Object.getOwnPropertyDescriptor(dialogPrototype, 'showModal');
    const originalClose = Object.getOwnPropertyDescriptor(dialogPrototype, 'close');
    const showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
    Object.defineProperty(dialogPrototype, 'showModal', { configurable: true, value: showModal });
    Object.defineProperty(dialogPrototype, 'close', {
      configurable: true, value: function (this: HTMLDialogElement) { this.open = false; },
    });
    try {
      const snapshot: RunSnapshotV1 = {
        v: 1, bossTreeRules: BOSS_TREE_RULES - 1, stage: 'sewer', time: 65, charExp: {},
        player: { x: 100, y: 100 }, slots: [], passives: [], passiveRank: [], runItems: [],
        runLoot: [], runCards: [], weapons: [], bosses: [], pickups: [],
      };
      const { fixture, town, navigate, run } = setup(snapshot, {}, 'boss-expired');
      fixture.detectChanges();
      expect(town['activeWindow']()).toBe('suspended');
      expect(town['suspended']()).toBe(snapshot);
      expect(showModal).toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(run.discard).not.toHaveBeenCalled();
      expect(run.abandon).not.toHaveBeenCalled();
      fixture.destroy();
    } finally {
      if (originalShowModal) Object.defineProperty(dialogPrototype, 'showModal', originalShowModal);
      else Reflect.deleteProperty(dialogPrototype, 'showModal');
      if (originalClose) Object.defineProperty(dialogPrototype, 'close', originalClose);
      else Reflect.deleteProperty(dialogPrototype, 'close');
    }
  });

  it('續玩資料讀不回來時清除並提示玩家，不會静静開新的一局', () => {
    const { town, navigate, run } = setup(null);
    run.inspect.mockReturnValue({ state: 'invalid', snapshot: null });
    town['launchStage']({ stageId: 'prontera', isStory: false, difficulty: DEFAULT_DIFFICULTY });
    expect(run.clearUnreadable).toHaveBeenCalledWith(hero.id);
    expect(town['notice']()?.title).toBe('plaza.town.resumeUnreadable');
    // 先讓玩家看到說明，不自動進入戰鬥。
    expect(navigate).not.toHaveBeenCalled();
  });

  it('續玩提示的放棄續玩需二次確認，確認後刪除快照並直接出發', () => {
    const snapshot: RunSnapshotV1 = {
      v: 1, bossTreeRules: BOSS_TREE_RULES, stage: 'sewer', time: 65, charExp: { base: 25 }, player: { x: 100, y: 100 },
      slots: [], passives: [], passiveRank: [], runItems: [], runLoot: [], runCards: [], weapons: [], bosses: [], pickups: [],
    };
    const { town, navigate, run } = setup(snapshot);
    town['launchStage']({ stageId: 'prontera', isStory: false, difficulty: DEFAULT_DIFFICULTY });
    expect(town['activeWindow']()).toBe('suspended');
    // 第一次點擊只進入確認狀態，不會刪除快照。
    town['askAbandon']();
    expect(town['abandonConfirm']()).toBe(true);
    expect(run.abandon).not.toHaveBeenCalled();
    // 取消後回到原本的續玩提示。
    town['cancelAbandon']();
    expect(town['abandonConfirm']()).toBe(false);
    expect(run.abandon).not.toHaveBeenCalled();
    // 確認放棄後刪除快照，並前往剛才選擇的關卡。
    town['askAbandon']();
    town['abandonRun']();
    expect(run.abandon).toHaveBeenCalledWith(hero.id);
    expect(navigate).toHaveBeenLastCalledWith(['/battle'], { queryParams: { stageId: 'prontera', characterId: hero.id } });
  });

  it('廣場移除節慶與副本 NPC，遠征仍在進場時才扣香火', () => {
    const { town, navigate } = setup(null, { [FESTIVAL_INCENSE_ID]: 2 });
    for (const id of ['festival', 'special']) {
      town['interactNpc'](id);
      expect(town['activeWindow']()).toBeNull();
    }

    // 點香出發洛陽關卡：扣除 1 支香火並帶入 incense=1
    town['launch']('louyang', false, true);
    expect(town['stash']().materials[FESTIVAL_INCENSE_ID]).toBe(1);
    expect(navigate).toHaveBeenLastCalledWith(['/battle'], {
      queryParams: { stageId: 'louyang', characterId: hero.id, incense: 1 },
    });

    // 再消耗最後 1 支，接著庫存為 0 時不再帶入 incense 參數
    town['launch']('louyang', false, true);
    expect(town['stash']().materials[FESTIVAL_INCENSE_ID]).toBeUndefined();
    town['launch']('louyang', false, true);
    expect(navigate).toHaveBeenLastCalledWith(['/battle'], {
      queryParams: { stageId: 'louyang', characterId: hero.id },
    });
  });

  it('D7 有中斷進度時，續玩不扣香火，確認捨棄進入洛陽才扣除香火', () => {
    const snapshot: RunSnapshotV1 = {
      v: 1, bossTreeRules: BOSS_TREE_RULES, stage: 'sewer', time: 65, charExp: { base: 25 }, player: { x: 100, y: 100 },
      slots: [], passives: [], passiveRank: [], runItems: [], runLoot: [], runCards: [], weapons: [], bosses: [], pickups: [],
    };
    const { town, navigate } = setup(snapshot, { [FESTIVAL_INCENSE_ID]: 1 });

    town['launch']('louyang', false, true);
    expect(town['activeWindow']()).toBe('suspended');
    expect(town['stash']().materials[FESTIVAL_INCENSE_ID]).toBe(1);

    // 續玩原本關卡不應消耗香火
    town['resumeRun']();
    expect(town['stash']().materials[FESTIVAL_INCENSE_ID]).toBe(1);
    expect(navigate).toHaveBeenLastCalledWith(['/battle'], {
      queryParams: { stageId: 'sewer', characterId: hero.id, resume: 1 },
    });

    // 再次點香出發並捨棄舊局，才扣除 1 支香火
    town['launch']('louyang', false, true);
    town['discardRun']();
    expect(town['stash']().materials[FESTIVAL_INCENSE_ID]).toBeUndefined();
    expect(navigate).toHaveBeenLastCalledWith(['/battle'], {
      queryParams: { stageId: 'louyang', characterId: hero.id, incense: 1 },
    });
  });

  it('E17 無盡之塔：一轉不可進塔；二轉可購買強化、500 Kafra 重置、入塔與播放本機重播', () => {
    // 一轉角色無法進入
    const first = setup();
    first.town['enterTower'](1);
    expect(first.navigate).not.toHaveBeenCalled();

    // 二轉角色且已擊敗第一區 MVP，擁有 10 塔點與 700 Kafra
    const storage = createBrowserStorage(() => sessionStorage);
    const knight: CharacterV1 = {
      ...hero,
      id: 'tower-knight',
      promotion: 'knight',
      mvpsDefeated: [TOWER_BLOCKS[0]!.mvpId],
      endless: { reached: 1, best: 5, earned: 10, spent: 0, ups: {}, skills: [] },
    };
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([knight]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 700 }));
    storage.write(COSMETICS_STORAGE_KEY, JSON.stringify({ owned: [], worn: {} }));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: LOCAL_STORAGE_PORT, useValue: storage },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ characterId: knight.id }) } } },
        { provide: MenuAudio, useValue: { playUi: vi.fn() } },
        {
          provide: RunProgress,
          useValue: {
            read: vi.fn(() => null), inspect: vi.fn(() => ({ state: 'empty', snapshot: null })),
            clearUnreadable: vi.fn(), discard: vi.fn(() => null),
          },
        },
      ],
    });
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const town = TestBed.createComponent(TownComponent).componentInstance;

    town['interactNpc']('tower');
    expect(town['activeWindow']()).toBe('tower');
    expect(town['towerEligible']()).toBe(true);
    expect(town['towerMaxFloor']()).toBe(10);

    // 購買強化與 500 Kafra 重置
    town['buyTowerUpgrade']('damage');
    expect(town['towerProgress']().ups['damage']).toBe(1);
    expect(town['towerProgress']().spent).toBe(1);

    town['resetTower']();
    expect(town['towerProgress']().spent).toBe(0);
    expect(town['stash']().kafra).toBe(200);

    // 進入塔內第 5 層與播放本機重播
    town['enterTower'](5);
    expect(nav).toHaveBeenLastCalledWith(['/battle'], {
      queryParams: { stageId: 'endless', characterId: knight.id, floor: 5 },
    });

    town['watchTowerReplay']('local-demo-42');
    expect(nav).toHaveBeenLastCalledWith(['/battle'], {
      queryParams: { stageId: 'endless', characterId: knight.id, replayId: 'local-demo-42' },
    });
  });

  it('城鎮的 Esc 依序關閉確認框與角色面板，最後才開啟設定', async () => {
    vi.spyOn(TownComponent.prototype, 'ngAfterViewInit').mockResolvedValue();
    const { fixture, town } = setup();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const dialog = root.querySelector('dialog')!;
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };
    town['openCharacterPanel']();
    fixture.detectChanges();
    const panel = fixture.debugElement.query(By.css('ro-character-panel'));
    const overlay = panel.injector.get(OverlayService);
    const confirmation = overlay.openDialog({ title: '確認', actions: [{ id: 'cancel', label: '取消' }] });
    fixture.detectChanges();
    root.querySelector('ro-overlay-host dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(await confirmation).toBeNull();
    expect(town['activeWindow']()).toBe('character');
    expect(dialog.open).toBe(true);
    fixture.detectChanges();

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    // jsdom 不會將 Esc 轉成原生 cancel 事件。
    if (panel.nativeElement.dispatchEvent(escape) && dialog.open) {
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    }
    expect(town['activeWindow']()).toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    expect(town['activeWindow']()).toBe('options');
  });

  it('快捷鍵 C / X / Esc / Space 正常觸發，輸入框聚焦或對話框開啟時不觸發', () => {
    const { town, navigate } = setup();

    // 輸入框聚焦時所有快捷鍵皆不觸發
    const input = document.createElement('input');
    input.type = 'text';
    document.body.appendChild(input);
    try {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(town['activeWindow']()).toBeNull();
      expect(navigate).not.toHaveBeenCalled();
    } finally {
      input.remove();
    }

    // C 開啟角色面板；面板開啟時 X / Esc（非選項）不會誤觸發切換角色或開選項
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));
    expect(town['activeWindow']()).toBe('character');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
    expect(navigate).not.toHaveBeenCalled();
    town['closeWindow']();

    // 沒有對話框時，Esc 開啟選項。
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(town['activeWindow']()).toBe('options');
    town['closeWindow']();

    for (const id of ['smith', 'jeweler']) {
      town['nearNpcId'].set(id);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      expect(town['activeWindow']()).toBe(id === 'smith' ? 'smith' : null);
      town['closeWindow']();
    }

    // 靠近 NPC 時按空白鍵互動
    town['nearNpcId'].set('captain');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(town['activeWindow']()).toBe('stages');
    town['closeWindow']();

    // X 切換角色（導向 /characters）
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
    expect(navigate).toHaveBeenCalledWith(['/characters']);
  });

  it('跳過故事規則：不符資格時阻擋，符合資格時 0 EXP 並解鎖下一關', () => {
    const alt: CharacterV1 = {
      ...hero,
      id: 'alt-skip',
      slot: 0,
      level: 20,
      exp: 77,
      jobLevel: 15,
      jobExp: 33,
      levelRules: CURRENT_LEVEL_RULES,
      stagesCleared: [],
      mvpsDefeated: ['mastering', 'golden_thief_bug', 'drake', 'kraken', 'eddga', 'moonlight'],
    };
    const veteran: CharacterV1 = {
      ...hero,
      id: 'vet-skip',
      slot: 1,
      stagesCleared: ['sunken_story', 'prt_castle'],
      promotion: 'knight',
    };
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([alt]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 0, materials: {} }));
    storage.write(COSMETICS_STORAGE_KEY, JSON.stringify({ owned: [], worn: {} }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: LOCAL_STORAGE_PORT, useValue: storage },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ characterId: alt.id }) } } },
        { provide: MenuAudio, useValue: { playUi: vi.fn() } },
      ],
    });
    const town = TestBed.createComponent(TownComponent).componentInstance;

    // 沒有其他已通關角色時，不可開啟跳過故事視窗
    town['openSkipStory']('prt_castle');
    expect(town['activeWindow']()).toBeNull();

    // 加入已通關角色後，允許開啟並跳過 prt_castle
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([alt, veteran]));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: LOCAL_STORAGE_PORT, useValue: storage },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ characterId: alt.id }) } } },
        { provide: MenuAudio, useValue: { playUi: vi.fn() } },
      ],
    });
    const town2 = TestBed.createComponent(TownComponent).componentInstance;
    town2['openSkipStory']('prt_castle');
    expect(town2['activeWindow']()).toBe('skip-story');
    town2['skipStory']({ promotion: 'knight' });

    const after = town2['activeCharacter']()!;
    expect(after.level).toBe(20);
    expect(after.exp).toBe(77);
    expect(after).toMatchObject({
      job: 'knight', jobLevel: 1, jobExp: 0,
      standalonePromotion: { version: 1, baseJob: 'swordsman', baseJobLevel: 15, baseJobExp: 33 },
    });
    expect(after.stagesCleared).toContain('prt_castle');
    expect(after.mvpsDefeated).toContain('high_orc');
    expect(after.promotion).toBe('knight');
  });
});
