import { describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, jobExperienceToNext } from '@entities/character';
import { getJob } from '@entities/job';
import type { CheatCommand } from '@features/cheat-commands';
import type { PauseSummaryView } from '@widgets/pause-summary';
import type { BattleSummary } from '../model/battle-state';
import { BattlePage } from './battle.page';

/** 用頁面原型呼叫實際的 togglePause／resume／openOptions／closeOptions，省略 DOM、場景與模擬器。 */
function makePage() {
  const phase = signal('running');
  const showOptions = signal(false);
  const calls: string[] = [];
  const page = BattlePage.prototype as unknown as {
    simulator: { setPaused: (paused: boolean) => { phase: string } };
    state: { phase: string; summary: boolean } | null;
    story: { dialogue: boolean } | undefined;
    phase: ReturnType<typeof signal<string>>;
    showOptions: ReturnType<typeof signal<boolean>>;
    input: { detach: () => void; attach: () => void };
    hasActiveDropReveal: () => boolean;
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
  const input = {
    detach: () => calls.push('detach'),
    attach: () => calls.push('attach'),
  };
  page.simulator = simulator;
  page.state = { phase: 'running', summary: false };
  page.story = undefined;
  page.phase = phase;
  page.showOptions = showOptions;
  page.input = input;
  page.hasActiveDropReveal = () => false;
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
        simulator: {
          applyCheat: applied,
          getState: () => ({ phase, cheat: { commands: ['time'] } }),
          setPaused: vi.fn(() => ({ phase: 'running', cheat: { commands: ['time'] } })),
        },
        state: { phase, cheat: { commands: ['god'] } },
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
      expect(page.state.phase).toBe(expected);
    },
  );

  it('故事對話或結算時 togglePause 不作用', () => {
    const { page } = makePage();
    page.story = { dialogue: true };
    page.togglePause();
    expect(page.state!.phase).toBe('running');

    page.story = undefined;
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
      }, manifest: null, state: null,
    });
    expect(page.toSummaryView(result)).toMatchObject({
      jobName: after.job === 'knight' ? 'Knight' : getJob('swordsman')?.nameKey,
      jobExpGained: earned,
      newJobLevel: after.jobLevel, jobLevelsGained: gained, talentPointsGained: gained, jobExpRatio: ratio,
    });
    expect(page.toSummaryView(result).jobExpNotice).toEqual(notice);
  });
});
