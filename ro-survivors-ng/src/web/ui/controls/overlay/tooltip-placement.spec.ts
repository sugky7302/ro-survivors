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

it('上下放不下完整提示時，改用兩欄按鈕中間的空間', () => {
  const region = document.createElement('div');
  region.setAttribute('data-ro-tooltip-region', '');
  const controls = document.createElement('div');
  controls.setAttribute('data-ro-tooltip-avoid', 'buttons');
  const anchor = document.createElement('span');
  anchor.style.setProperty('--ro-anchored-tooltip-zoom', '1');
  const panel = document.createElement('div');
  controls.append(anchor);
  region.append(controls);
  document.body.append(region, panel);
  try {
    const height = window.innerHeight;
    vi.spyOn(controls, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 60, window.innerWidth - 60, height - 120));
    vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(new DOMRect(45, height / 2, 32, 20));
    for (const x of [150, 190, window.innerWidth - 190, window.innerWidth - 150]) {
      const button = document.createElement('button');
      controls.append(button);
      vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(x, height / 2, 34, 34));
    }
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 270, 180));
    layoutRoTooltip(anchor, panel);
    const left = parseFloat(panel.style.left);
    expect(left).toBeGreaterThan(224);
    expect(left + 270).toBeLessThan(window.innerWidth - 190);
    expect(parseFloat(panel.style.maxHeight)).toBeGreaterThanOrEqual(180);
  } finally {
    region.remove();
    panel.remove();
  }
});
