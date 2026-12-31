import { describe, expect, it, vi } from 'vitest';
import { ArenaPanelClock } from '@web/ui/arena-panels';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, jobExperienceToNext } from '@game/characters';
import { getJob } from '@game/jobs';
import type { BattleDebugCommand as CheatCommand, BattleEvent } from '@game';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { BattleHudComponent, type BattleHudView } from '@web/ui/battle-hud';
import { DpsMeterComponent, type DpsView } from '@web/ui/dps-meter';
import type { PauseSummaryView } from '@web/ui/pause-summary';
import type { BattleSkillDamageEntry, BattleSummary } from '@game/stages';
import type { BattleState } from '@game/presentation';
import { BattlePage } from './battle.page';

useLocaleFixtures();

/** 以截圖的總傷害與一個來源重現計時差異。 */
const screenshotDamage: readonly BattleSkillDamageEntry[] = [
  { skillId: 'firebolt', totalDamage: 41_210, maxHit: 200, sinceSec: 0, hits: 210, kills: 0, byPart: {} },
];

/** 以戰鬥時鐘及錯開的 HUD 更新時機，測試頁面的真實發佈方法。 */
function makeTimingPage() {
  const initial: BattleHudView = {
    hp: 10, maxHp: 10, exp: 0, expNext: 1, level: 1, elapsedMs: 0,
    kills: 0, combo: 0, playerName: 'QA', jobLabel: '', skills: [],
    banking: false, bankCount: 0, minimap: null,
  };
  const hudView = signal(initial);
  const dpsView = signal<DpsView>({ entries: [], totalDamage: 0 });
  const showDps = signal(false);
  const statsOpen = signal(false);
  const buildStatView = vi.fn();
  const endlessView = signal<BattleState['endless'] | null>(null);
  const page = Object.assign(Object.create(BattlePage.prototype) as {
    state: BattleState;
    /** 依測試時鐘驗證一般與立即更新。 */
    throttleHud(state: BattleState, immediate?: boolean): void;
    /** 驗證開啟面板時同步傷害統計。 */
    toggleDps(): void;
    /** 從戰鬥進入暫停以檢查時鐘一致性。 */
    togglePause(): void;
    arena: () => { state?: BattleState; simulator?: { setPaused: () => BattleState }; lootHudState: (state: BattleState) => BattleState };
  }, {
    hudView, dpsView, showDps, endlessView, statsOpen, buildStatView, closeDrawer: () => {}, compactHud: () => false, statView: signal(null), phase: signal('running'),
    refreshStory: vi.fn(), storage: { write: vi.fn() },
    buildHudView: (state: BattleState) => ({ ...initial, ...state.wave }),
    panelClock: new ArenaPanelClock(),
  });
  page.arena = signal({
    simulator: { setPaused: () => ({ ...page.state, phase: 'paused' as const }) },
    lootHudState: (state: BattleState) => state,
  });
  return { page, hudView, dpsView, showDps, statsOpen, buildStatView, endlessView };
}

/** 保留頁面計時發佈所使用的狀態欄位。 */
function timingState(elapsedMs: number, damageLog = screenshotDamage): BattleState {
  return { wave: { elapsedMs }, damageLog, phase: 'running' } as BattleState;
}

describe('戰鬥計時與即時 DPS', () => {
  it('MVP 倒數為 02:43 時，HUD 顯示 02:49 並用 169.6 秒計算總 DPS', async () => {
    await TestBed.configureTestingModule({ imports: [BattleHudComponent, DpsMeterComponent] }).compileComponents();
    const translate = TestBed.inject(TranslateService);
    await translate.setLocale('zh-TW');
    await translate.preloadDomains(['battle', 'hud', 'skill']);
    const hud = TestBed.createComponent(BattleHudComponent);
    const meter = TestBed.createComponent(DpsMeterComponent);
    const { page, hudView, dpsView } = makeTimingPage();
    const state = timingState(169_600);
    page.state = { ...state, wave: { ...state.wave, mvpEnrageAtMs: 332_000 } };
    page.toggleDps();
    hud.componentRef.setInput('view', hudView());
    meter.componentRef.setInput('view', dpsView());
    hud.detectChanges();
    meter.detectChanges();

    expect(hud.nativeElement.querySelector('#timer').textContent.trim()).toBe('02:49');
    expect(hud.nativeElement.querySelector('.timer-countdown time').textContent.trim()).toBe('02:43');
    expect(meter.nativeElement.querySelector('[data-testid="dps-total"] b').textContent).toMatch(/41\.21K\s*·\s*243 DPS/i);
  });

  it('塔樓跟隨 HUD 的 100 ms 間隔。關閉面板不組裝能力值及 DPS', () => {
    const { page, endlessView, statsOpen, buildStatView, dpsView, showDps } = makeTimingPage();
    const now = vi.spyOn(performance, 'now');
    try {
      const first = { ...timingState(200), endless: { floor: 1, score: 0 } } as BattleState;
      const next = { ...first, endless: { ...first.endless!, score: 5 } };
      now.mockReturnValue(1000);
      page.throttleHud(first);
      now.mockReturnValue(1099);
      page.throttleHud(next);
      expect(endlessView()?.score).toBe(0);
      now.mockReturnValue(1100);
      page.throttleHud(next);
      expect(endlessView()?.score).toBe(5);
      expect(buildStatView).not.toHaveBeenCalled();
      expect(dpsView().totalDamage).toBe(0);
      statsOpen.set(true);
      showDps.set(true);
      now.mockReturnValue(1200);
      page.throttleHud(next);
      const dps = dpsView();
      expect(dps.totalDamage).toBeGreaterThan(0);
      now.mockReturnValue(1600);
      page.throttleHud(next);
      expect(buildStatView).toHaveBeenCalledOnce();
      expect(dpsView()).toBe(dps);
      now.mockReturnValue(1700);
      page.throttleHud(next);
      expect(buildStatView).toHaveBeenCalledTimes(2);
      expect(dpsView()).not.toBe(dps);
    } finally {
      now.mockRestore();
    }
  });

  it('面板關閉後，換秒和立即更新都不再建立能力值或 DPS 資料', () => {
    const { page, statsOpen, buildStatView, dpsView, showDps, hudView } = makeTimingPage();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    try {
      statsOpen.set(true);
      showDps.set(true);
      page.throttleHud(timingState(980), true);
      const before = dpsView();
      statsOpen.set(false);
      showDps.set(false);
      now.mockReturnValue(1600);
      page.throttleHud(timingState(1580));
      now.mockReturnValue(1610);
      page.throttleHud(timingState(1590), true);
      expect(hudView().elapsedMs).toBe(1590);
      expect(buildStatView).toHaveBeenCalledOnce();
      expect(dpsView()).toBe(before);
    } finally {
      now.mockRestore();
    }
  });

  it('打開即時面板時同時更新舊的 HUD 時鐘', () => {
    const { page, hudView, dpsView } = makeTimingPage();
    page.throttleHud(timingState(163_000), true);
    page.state = timingState(169_600);
    page.toggleDps();
    expect(hudView().elapsedMs).toBe(169_600);
    expect(dpsView().elapsedSec).toBe(169.6);
  });

  it('計時換秒與進入暫停時，立即同步即時 DPS', () => {
    const { page, hudView, dpsView, showDps } = makeTimingPage();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    try {
      showDps.set(true);
      page.throttleHud(timingState(162_980));
      now.mockReturnValue(1100);
      page.throttleHud(timingState(163_010));
      expect(hudView().elapsedMs).toBe(163_010);
      expect(dpsView().elapsedSec).toBe(163.01);
      expect(dpsView().totalDps).toBeCloseTo(41_210 / 163.01, 6);

      now.mockReturnValue(1110);
      page.state = timingState(163_200, [{ ...screenshotDamage[0]!, totalDamage: 42_000 }]);
      page.togglePause();
      expect(hudView().elapsedMs).toBe(163_200);
      expect(dpsView().totalDamage).toBe(42_000);
      expect(dpsView().totalDps).toBeCloseTo(42_000 / 163.2, 6);
    } finally {
      now.mockRestore();
    }
  });
});

/** 用頁面原型呼叫實際的 togglePause／resume／openOptions／closeOptions，省略 DOM、場景與模擬器。 */
function makePage() {
  const phase = signal('running');
  const showOptions = signal(false);
  const calls: string[] = [];
  const page = Object.create(BattlePage.prototype) as {
    simulator: { setPaused: (paused: boolean) => { phase: string } };
    state: { phase: string; summary: boolean } | null;
    story: { dialogue: boolean } | undefined;
    phase: ReturnType<typeof signal<string>>;
    showOptions: ReturnType<typeof signal<boolean>>;
    arena: () => { simulator: typeof simulator; state: { phase: string; summary: boolean }; story?: { dialogue: boolean }; setInputEnabled: (enabled: boolean) => void };
    hasActiveDropReveal: () => boolean;
    throttleHud: () => void;
    /** 切換暫停以測試介面輸入閘門。 */
    togglePause(): void;
    /** 結束暫停後檢查戰鬥輸入。 */
    resume(): void;
    activeDrawer: ReturnType<typeof signal<null>>;
    picker: ReturnType<typeof signal<object | null>>;
    dialogue: () => boolean;
    reward: () => boolean;
    activeReplay: () => null;
    sceneVisible: () => boolean;
    /** 回報戰鬥暫停按鈕目前是否可用。 */
    canShowPause(): boolean;
    /** 驗證設定面板攔截戰鬥操作。 */
    openOptions(): void;
    /** 驗證關閉設定後恢復輸入條件。 */
    closeOptions(): void;
  };
  const simulator = {
    setPaused: (paused: boolean) => {
      calls.push(`setPaused:${paused}`);
      return { phase: paused ? 'paused' : 'running' };
    },
  };
  page.arena = signal({
    simulator,
    state: { phase: 'running', summary: false },
    setInputEnabled: (enabled: boolean) => { calls.push(enabled ? 'attach' : 'detach'); },
  });
  page.activeDrawer = signal(null);
  page.picker = signal<object | null>(null);
  page.sceneVisible = () => true;
  page.dialogue = () => false;
  page.reward = () => false;
  page.activeReplay = () => null;
  page.phase = phase;
  page.showOptions = showOptions;
  page.hasActiveDropReveal = () => false;
  page.throttleHud = vi.fn();
  return { page, phase, showOptions, calls };
}

describe('戰鬥頁暫停選單', () => {
  it('Escape 暫停（togglePause）：running → paused，並同步 phase signal', () => {
    const { page, phase } = makePage();
    page.togglePause();
    expect(page.state!.phase).toBe('paused');
    expect(phase()).toBe('paused');
  });

  it('觸控／按鈕恢復（resume）：paused → running', () => {
    const { page, phase } = makePage();
    page.state = { phase: 'paused', summary: false };
    page.resume();
    expect(page.state!.phase).toBe('running');
    expect(phase()).toBe('running');
  });

  it('戰鬥中可用暫停按鈕，升級選卡時收起按鈕', () => {
    const { page } = makePage();
    expect(page.canShowPause()).toBe(true);
    page.picker.set({});
    expect(page.canShowPause()).toBe(false);
  });

  it('由暫停選單開啟系統設定再關閉，仍保持暫停直到按繼續', () => {
    const { page, phase, showOptions, calls } = makePage();
    page.togglePause();
    expect(page.state!.phase).toBe('paused');

    page.openOptions();
    expect(showOptions()).toBe(true);
    expect(calls).toContain('detach');

    page.closeOptions();
    expect(showOptions()).toBe(false);
    expect(calls).toContain('attach');
    // 關閉選項後仍未恢復（phase 仍為 paused），直到 resume。
    expect(page.state!.phase).toBe('paused');
    expect(phase()).toBe('paused');

    page.resume();
    expect(page.state!.phase).toBe('running');
    expect(phase()).toBe('running');
  });

  it.each([['paused', false, 'running'], ['running', false, 'running'], ['paused', true, 'paused']])(
    '成功執行 /time 後收起聊天並尊重設定視窗：%s、設定開啟 %s',
    (phase, optionsOpen, expected) => {
      const endTyping = vi.fn();
      const applied = vi.fn(() => null);
      const page = Object.assign(Object.create(BattlePage.prototype) as {
        /** 模擬聊天命令引起的戰鬥狀態切換。 */
        applyChatCommand(command: CheatCommand): void;
      }, {
        arena: signal({
          simulator: {
            applyCheat: applied,
            getState: () => ({ phase, cheat: { commands: ['time'] } }),
            setPaused: vi.fn(() => ({ phase: 'running', cheat: { commands: ['time'] } })),
          },
          state: { phase, cheat: { commands: ['god'] } },
        }),
        activeReplay: () => null,
        preferences: { preferences: () => ({ cheatsEnabled: true }) },
        showOptions: () => optionsOpen,
        chat: { system: vi.fn() },
        chatPanel: { endTyping },
        syncState: vi.fn(),
        throttleHud: vi.fn(),
      });

      page.applyChatCommand({ kind: 'time', amount: 900 });
      expect(applied).toHaveBeenCalledWith({ kind: 'time', amount: 900 });
      expect(endTyping).toHaveBeenCalledOnce();
      expect(page.arena().state.phase).toBe(expected);
    },
  );

  it('故事對話或結算時 togglePause 不作用', () => {
    const { page } = makePage();
    page.arena().story = { dialogue: true };
    page.togglePause();
    expect(page.state!.phase).toBe('running');

    page.arena().story = undefined;
    page.state = { phase: 'running', summary: true };
    page.togglePause();
    expect(page.state!.phase).toBe('running');
  });
});

describe('戰鬥頁結算職業經驗', () => {
  const base = createCharacter(
    { name: '騎士', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'job-summary', createdAt: 1, characters: [] },
  );
  const knight = { ...base, job: 'knight', promotion: 'knight' } as const;
  const result: BattleSummary = {
    victory: true, outcome: 'victory', aborted: false, stageId: 'geffen', elapsedMs: 60_000,
    levelReached: 4, kills: 4, bossKills: 0, bestCombo: 0,
    baseExpGained: 10, jobExpGained: 15, zenyEarned: 0, kafraEarned: 0,
    mvpsDefeated: [], lootGear: [], lootCards: [], lootEggs: [], lootJewels: [],
    runBalls: [], killsByMonster: {}, damageBySkill: [],
  };

  it.each([
    { before: knight, after: { ...knight, jobLevel: 2, jobExp: 5 }, earned: 15, gained: 1, ratio: 0.5 },
    { before: { ...base, jobLevel: 50 }, after: knight, earned: 0, gained: 0, ratio: 0,
      notice: { key: 'battle.summary.jobExpPromotion' } },
    { before: { ...base, jobLevel: 50 }, after: { ...base, jobLevel: 50 }, earned: 0, gained: 0, ratio: 1,
      notice: { key: 'battle.summary.jobExpMax' } },
    { before: { ...knight, jobLevel: 49, jobExp: jobExperienceToNext(49) - 3 },
      after: { ...knight, jobLevel: 50 }, earned: 3, gained: 1, ratio: 1 },
  ])('依結算後的職業顯示經驗與天賦點', ({ before, after, earned, gained, ratio, notice }) => {
    const page = Object.assign(Object.create(BattlePage.prototype) as {
      /** 以測試結果檢查經驗條和職業變更。 */
      toSummaryView(summary: BattleSummary): PauseSummaryView,
    }, {
      character: before, characters: { read: () => [after] },
      translate: {
        translate: (key: string) => key === getJob('knight')?.nameKey ? 'Knight' : key,
        locale: () => 'es',
      }, arena: signal(null),
    });
    expect(page.toSummaryView(result)).toMatchObject({
      jobName: after.job === 'knight' ? 'Knight' : getJob('swordsman')?.nameKey,
      jobExpGained: earned,
      newJobLevel: after.jobLevel, jobLevelsGained: gained, talentPointsGained: gained, jobExpRatio: ratio,
    });
    expect(page.toSummaryView(result).jobExpNotice).toEqual(notice);
  });
});

describe('掉落展示與房間輸入', () => {
  it.each([true, false])('關閉簡易掉落偏好後，只有掛載掉落視窗的場次能等待確認，房間制為 %s', room => {
    const showCompactDrop = vi.fn();
    const enqueueDropReveals = vi.fn();
    const page = Object.assign(Object.create(BattlePage.prototype) as {
      presentBattleEvents(state: BattleState, events: readonly BattleEvent[]): void;
    }, {
      arena: () => null, activeReplay: () => false, compactDrops: () => false,
      translate: { locale: () => 'zh-TW' }, label: (key: string) => key,
      announceGoalPickup: vi.fn(), showCompactDrop, enqueueDropReveals,
    });
    const state = { roomCombat: room ? { kind: 'fight' } : undefined } as BattleState;
    page.presentBattleEvents(state, [{ type: 'drop_reveal', id: 'card_1', kind: 'card', itemId: 4001, quality: 2 }]);
    expect(showCompactDrop).toHaveBeenCalledTimes(room ? 1 : 0);
    expect(enqueueDropReveals).toHaveBeenCalledTimes(room ? 0 : 1);
  });
});
