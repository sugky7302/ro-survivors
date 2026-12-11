import { describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, jobExperienceToNext } from '@entities/character';
import { getJob } from '@entities/job';
import type { CheatCommand } from '@features/cheat-commands';
import { TranslateService } from '@shared/lib/i18n';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';
import { BattleHudComponent, type BattleHudView } from '@widgets/battle-hud';
import { DpsMeterComponent, type DpsView } from '@widgets/dps-meter';
import type { PauseSummaryView } from '@widgets/pause-summary';
import type { BattleSkillDamageEntry, BattleState, BattleSummary } from '@widgets/battle-arena';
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
  const page = Object.assign(Object.create(BattlePage.prototype) as {
    state: BattleState;
    throttleHud(state: BattleState, immediate?: boolean): void;
    toggleDps(): void;
    togglePause(): void;
    arena: { state?: BattleState; simulator?: { setPaused(): BattleState } };
  }, {
    hudView, dpsView, showDps, statsOpen: () => false, phase: signal('running'),
    refreshStory: vi.fn(), storage: { write: vi.fn() },
    buildHudView: (state: BattleState) => ({ ...initial, ...state.wave }),
    lastHudAt: 0, lastDpsAt: 0,
  });
  page.arena = { simulator: { setPaused: () => ({ ...page.state, phase: 'paused' }) } };
  return { page, hudView, dpsView, showDps };
}

/** 保留頁面計時發佈所使用的狀態欄位。 */
function timingState(elapsedMs: number, damageLog = screenshotDamage): BattleState {
  return { wave: { elapsedMs }, damageLog, phase: 'running' } as BattleState;
}

describe('戰鬥計時與即時 DPS', () => {
  it('MVP 倒數為 02:43 時，HUD 顯示 02:49 並用 169 秒計算總 DPS', async () => {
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
    expect(meter.nativeElement.querySelector('[data-testid="dps-total"] b').textContent).toMatch(/41\.21K\s*·\s*244 DPS/i);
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
      expect(dpsView().totalDps).toBeCloseTo(41_210 / 163, 6);

      now.mockReturnValue(1110);
      page.state = timingState(163_200, [{ ...screenshotDamage[0]!, totalDamage: 42_000 }]);
      page.togglePause();
      expect(hudView().elapsedMs).toBe(163_200);
      expect(dpsView().totalDamage).toBe(42_000);
      expect(dpsView().totalDps).toBeCloseTo(42_000 / 163, 6);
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
    arena: { simulator: typeof simulator; state: { phase: string; summary: boolean }; story?: { dialogue: boolean }; setInputEnabled: (enabled: boolean) => void };
    hasActiveDropReveal: () => boolean;
    throttleHud: () => void;
    togglePause(): void;
    resume(): void;
    touchPause(): void;
    openOptions(): void;
    closeOptions(): void;
  };
  const simulator = {
    setPaused: (paused: boolean) => {
      calls.push(`setPaused:${paused}`);
      return { phase: paused ? 'paused' : 'running' };
    },
  };
  page.arena = {
    simulator,
    state: { phase: 'running', summary: false },
    setInputEnabled: (enabled) => { calls.push(enabled ? 'attach' : 'detach'); },
  };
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

  it('觸控暫停鈕（touchPause）：running → paused', () => {
    const { page, phase } = makePage();
    page.touchPause();
    expect(page.state!.phase).toBe('paused');
    expect(phase()).toBe('paused');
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
        applyChatCommand(command: CheatCommand): void;
      }, {
        arena: {
          simulator: {
            applyCheat: applied,
            getState: () => ({ phase, cheat: { commands: ['time'] } }),
            setPaused: vi.fn(() => ({ phase: 'running', cheat: { commands: ['time'] } })),
          },
          state: { phase, cheat: { commands: ['god'] } },
        },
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
      expect(page.arena.state.phase).toBe(expected);
    },
  );

  it('故事對話或結算時 togglePause 不作用', () => {
    const { page } = makePage();
    page.arena.story = { dialogue: true };
    page.togglePause();
    expect(page.state!.phase).toBe('running');

    page.arena.story = undefined;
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
    victory: true, aborted: false, stageId: 'geffen', elapsedMs: 60_000,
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
      toSummaryView(summary: BattleSummary): PauseSummaryView,
    }, {
      character: before, characters: { read: () => [after] },
      translate: {
        translate: (key: string) => key === getJob('knight')?.nameKey ? 'Knight' : key,
        locale: () => 'es',
      }, arena: null,
    });
    expect(page.toSummaryView(result)).toMatchObject({
      jobName: after.job === 'knight' ? 'Knight' : getJob('swordsman')?.nameKey,
      jobExpGained: earned,
      newJobLevel: after.jobLevel, jobLevelsGained: gained, talentPointsGained: gained, jobExpRatio: ratio,
    });
    expect(page.toSummaryView(result).jobExpNotice).toEqual(notice);
  });
});
