import { describe, expect, it } from 'vitest';
import { placeRoTooltip as placeTalentTooltip } from '@web/ui/controls';

const viewport = { width: 1280, height: 800 };
const box = { width: 300, height: 120 };

describe('placeTalentTooltip（原作 talents-C3qgea03.js 的 A()）', () => {
  it('置中在天賦下方 8px', () => {
    const anchor = { left: 600, top: 300, bottom: 348, width: 48 };
    expect(placeTalentTooltip(anchor, box, viewport)).toEqual({ left: 474, top: 356 });
  });

  it('下方放不下時改放在天賦上方', () => {
    const anchor = { left: 600, top: 700, bottom: 748, width: 48 };
    expect(placeTalentTooltip(anchor, box, viewport)).toEqual({ left: 474, top: 572 });
  });

  it('左右兩側保留 8px 邊界', () => {
    expect(placeTalentTooltip({ left: 0, top: 100, bottom: 148, width: 48 }, box, viewport).left).toBe(8);
    expect(placeTalentTooltip({ left: 1260, top: 100, bottom: 148, width: 48 }, box, viewport).left).toBe(972);
  });

  it('介面縮放時把座標換算成容器的 CSS 像素', () => {
    const anchor = { left: 600, top: 300, bottom: 348, width: 48 };
    expect(placeTalentTooltip(anchor, box, viewport, 2)).toEqual({ left: 237, top: 178 });
  });
});
