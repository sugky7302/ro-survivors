import { describe, expect, it } from 'vitest';
import { battleHudUiScale, resolveBattleHudLayout } from './battle-hud-layout';

describe('戰鬥視窗版型', () => {
  it('沿用主頁面的直長門檻，手機橫向仍使用側邊控制列', () => {
    expect(resolveBattleHudLayout(820, 900)).toBe('portrait');
    expect(resolveBattleHudLayout(821, 900)).toBe('tall');
    expect(resolveBattleHudLayout(821, 821)).toBe('desktop');
    expect(resolveBattleHudLayout(844, 390)).toBe('landscape');
  });

  it('將寬視窗的介面縮回 390px 時保留原本 CSS 字級與觸控大小', () => {
    const scale = battleHudUiScale('tall', 1340)!;
    expect(44 * scale * 390 / 1340).toBeCloseTo(44);
    expect(battleHudUiScale('portrait', 390)).toBeNull();
    expect(battleHudUiScale('desktop', 1280)).toBeNull();
  });
});
