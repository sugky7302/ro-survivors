import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { expect, it, vi } from 'vitest';

import { GameAudio } from '@web/adapters/audio';
import { TranslateService } from '@web/adapters/locale';
import { DEFAULT_PREFERENCES, PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { MenuAudio } from '@web/adapters/settings';
import type { BattleArenaHooks, BattleArenaMountOptions } from './battle-arena-session';
import { BattleSessionHost } from './battle-session-host';

it('離頁停止最後場次，跨頁沿用播放器並在應用程式銷毀時關閉', () => {
  const preferences = signal(DEFAULT_PREFERENCES);
  const stop = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      BattleSessionHost,
      { provide: MenuAudio, useValue: { stop } },
      { provide: PlayerPreferencesRepository, useValue: { preferences } },
      { provide: TranslateService, useValue: {} },
    ],
  });
  const host = TestBed.inject(BattleSessionHost);
  const elements = {
    canvas: document.createElement('canvas'),
    monsterHpCanvas: document.createElement('canvas'),
    multiCastNotice: document.createElement('span'),
  };
  // 只測試掛載前的場次切換，無須啟動 WebGL、載入地圖或發出戰鬥事件。
  const options = { config: { stageId: 'prontera' } } as BattleArenaMountOptions;
  const hooks = {} as BattleArenaHooks;
  const dispose = vi.spyOn(GameAudio.prototype, 'dispose');
  const resetSfx = vi.spyOn(GameAudio.prototype, 'resetSfx');
  try {
    const first = host.createSession(elements, options, hooks);
    const applyFirst = vi.spyOn(first, 'applyPreferences');
    TestBed.tick();
    expect(applyFirst).toHaveBeenCalledOnce();
    const second = host.createSession(elements, options, hooks);
    expect(host.session()).toBe(second);
    expect(stop).toHaveBeenCalledOnce();
    expect(dispose).not.toHaveBeenCalled();
    const applySecond = vi.spyOn(second, 'applyPreferences');
    TestBed.tick();
    preferences.set({ ...DEFAULT_PREFERENCES });
    TestBed.tick();
    expect(applyFirst).toHaveBeenCalledOnce();
    expect(applySecond).toHaveBeenCalledTimes(2);
    const release = vi.spyOn(second, 'dispose');
    host.ngOnDestroy();
    expect(release).toHaveBeenCalledWith({ releaseContext: true });
    expect(host.session()).toBeNull();
    expect(dispose).not.toHaveBeenCalled();
    const nextHost = TestBed.runInInjectionContext(() => new BattleSessionHost());
    nextHost.createSession(elements, options, hooks);
    nextHost.ngOnDestroy();
    expect(resetSfx).toHaveBeenCalledTimes(3);
    expect(new Set(resetSfx.mock.contexts).size).toBe(1);

    TestBed.resetTestingModule();
    expect(dispose).toHaveBeenCalledOnce();
  } finally {
    resetSfx.mockRestore();
    dispose.mockRestore();
  }
});
