import { describe, expect, it, vi } from 'vitest';
import { layoutRoPointTooltip, layoutRoTooltip } from './tooltip-placement';

describe('錨定說明框的戰鬥縮放', () => {
  it('沿用錨點提供的倍率，在畫面內避開抽屜關閉鈕', () => {
    const battle = document.createElement('div');
    battle.setAttribute('data-ro-tooltip-region', '');
    battle.style.setProperty('--ro-anchored-tooltip-zoom', '3');
    const anchor = document.createElement('button');
    const close = document.createElement('button');
    close.setAttribute('data-ro-tooltip-avoid', '');
    const panel = document.createElement('div');
    battle.append(anchor, close);
    document.body.append(battle, panel);
    Object.defineProperty(panel, 'currentCSSZoom', {
      /** 模擬瀏覽器依提示的實際 CSS 變數回報倍率。 */
      get() { return Number(panel.style.getPropertyValue('--ro-tooltip-zoom')) || 1; },
    });
    vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(new DOMRect(800, 600, 40, 20));
    vi.spyOn(close, 'getBoundingClientRect').mockReturnValue(new DOMRect(870, 460, 110, 100));
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 410, 220));

    try {
      layoutRoTooltip(anchor, panel);
      expect(panel.style.getPropertyValue('--ro-tooltip-zoom')).toBe('3');
      const top = parseFloat(panel.style.top) * 3;
      const left = parseFloat(panel.style.left) * 3;
      expect(top).toBeGreaterThanOrEqual(8);
      expect(top + 220).toBeLessThan(460);
      expect(left + 410).toBeLessThanOrEqual(window.innerWidth - 8);
      expect(panel.style.overflowY).toBe('auto');

      layoutRoPointTooltip({ x: 50, y: 80 }, panel);
      expect(panel.style.getPropertyValue('--ro-tooltip-zoom')).toBe('');
      expect(panel.style.overflowY).toBe('');
    } finally {
      panel.remove();
      battle.remove();
    }
  });
});
