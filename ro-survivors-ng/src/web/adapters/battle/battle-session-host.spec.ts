import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { expect, it, vi } from 'vitest';

import { GameAudio } from '@web/adapters/audio';
import { TranslateService } from '@web/adapters/locale';
import { DEFAULT_PREFERENCES, PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { MenuAudio } from '@web/adapters/settings';
import type { BattleArenaHooks, BattleArenaMountOptions } from './battle-arena-session';
import { BattleSessionHost } from './battle-session-host';

it('切換場次後只同步新場次，離頁時釋放最後場次與共用播放器', () => {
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
    TestBed.resetTestingModule();
    expect(release).toHaveBeenCalledWith({ releaseContext: true });
    expect(host.session()).toBeNull();
    expect(dispose).toHaveBeenCalledOnce();
  } finally {
    dispose.mockRestore();
  }
});
