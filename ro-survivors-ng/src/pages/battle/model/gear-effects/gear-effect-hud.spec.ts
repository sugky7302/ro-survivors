import { describe, expect, it } from 'vitest';

import { buildGearEffectBadges } from './gear-effect-hud';
import { createGearEffectState } from '@widgets/battle-arena';

describe('裝備效果 HUD 徽章', () => {
  it('沒有狀態或沒有裝備效果時不顯示', () => {
    expect(buildGearEffectBadges([], createGearEffectState())).toEqual([]);
    expect(buildGearEffectBadges(['vigil'], undefined)).toEqual([]);
  });

  it('只顯示已觸發過的效果', () => {
    const state = createGearEffectState();
    expect(buildGearEffectBadges(['vigil', 'spark'], state)).toEqual([]);
    state.totals['vigil'] = 2;
    expect(buildGearEffectBadges(['vigil', 'spark'], state)).toEqual([
      expect.objectContaining({ id: 'vigil', nameKey: 'equipEffect.vigil.name', triggered: 2 }),
    ]);
  });

  it.each([{ rules: 1, target: 7 }, { rules: 2, target: 9 }] as const)(
    '版 $rules 顯示本局的囤積與匠擊累積進度',
    ({ rules, target }) => {
      const state = createGearEffectState();
      state.counters['hoard'] = 3;
      state.counters['artisan_strike'] = 4;
      expect(buildGearEffectBadges(['hoard', 'artisan_strike'], state, rules)).toEqual([
        { id: 'hoard', nameKey: 'equipEffect.hoard.name', triggered: 0, progress: { current: 3, target: 5 } },
        { id: 'artisan_strike', nameKey: 'equipEffect.artisanStrike.name', triggered: 0, progress: { current: 4, target } },
      ]);
    },
  );

  it('未知效果 ID 會被忽略', () => {
    const state = createGearEffectState();
    state.totals['gone'] = 1;
    expect(buildGearEffectBadges(['gone', 'vigil'], state)).toEqual([]);
  });
});
