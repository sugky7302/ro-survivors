import { describe, expect, it, vi } from 'vitest';
import {
  newRunSettleId, towerContinueQueryParams, towerHudScoreText, towerSettleShowsScore,
} from './tower-display.rules';

describe('tower-display 樓層模式顯示條件', () => {
  it('HUD 計分板：樓層模式顯示 Por pisos，波次模式顯示分數', () => {
    expect(towerHudScoreText(1, 999)).toBe('Por pisos');
    expect(towerHudScoreText(null, 999)).toBe('999');
  });

  it('結算：樓層模式隱藏 Puntuación/Mejor combo，波次模式顯示', () => {
    expect(towerSettleShowsScore(1)).toBe(false);
    expect(towerSettleShowsScore(null)).toBe(true);
    expect(towerSettleShowsScore(undefined)).toBe(true);
  });
});

  it('towerContinueQueryParams：同角色、stageId endless、floor 為正整數', () => {
    expect(towerContinueQueryParams('c1', 3)).toEqual({ stageId: 'endless', characterId: 'c1', floor: 3 });
    expect(towerContinueQueryParams('c1', 0)).toEqual({ stageId: 'endless', characterId: 'c1', floor: 1 });
    expect(towerContinueQueryParams('c1', 2.7)).toEqual({ stageId: 'endless', characterId: 'c1', floor: 2 });
  });

describe('newRunSettleId（每局唯一結算 ID）', () => {
  it('缺少 randomUUID 時仍為每局產生不同的 UUID v4', () => {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    try {
      const first = newRunSettleId();
      const second = newRunSettleId();
      expect(first).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
      expect(second).not.toBe(first);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
