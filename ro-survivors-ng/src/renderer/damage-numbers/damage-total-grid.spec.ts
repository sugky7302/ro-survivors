import { describe, expect, it } from 'vitest';
import { DamageTotalGrid, type DamageTotalPlacement } from './damage-total-grid';

/** 模擬浮字的跨影格資料，讓測試可指定每次投影的位置和傷害。 */
function placement(): DamageTotalPlacement {
  return { column: Number.NaN, row: Number.NaN, layer: -1, offsetY: 0 };
}

describe('累計傷害浮字分格', () => {
  it('每格選出最高四筆，新的格不受其他格的名額影響', () => {
    const grid = new DamageTotalGrid(8);
    const entries = Array.from({ length: 7 }, placement);
    const amounts = [20, 80, 40, 60, 10, 90, 1];
    grid.begin();
    entries.forEach((entry, i) => grid.offer(i, entry, i === 6 ? 190 : 20, 20, amounts[i]!));

    expect(grid.settle(16, false)).toBe(5);
    expect([...grid.order.slice(0, 5)]).toEqual([5, 1, 3, 2, 6]);
    expect(entries.map(({ layer }) => layer)).toEqual([-1, 1, 3, 2, -1, 0, 0]);
  });

  it('累計值變動時保留前四筆的層位，只有越過門檻才讓新浮字入選', () => {
    const grid = new DamageTotalGrid(6);
    const entries = Array.from({ length: 5 }, placement);
    grid.begin();
    entries.forEach((entry, i) => grid.offer(i, entry, 30, 15, 50 - i * 10));
    grid.settle(16, false);

    grid.begin();
    entries.forEach((entry, i) => grid.offer(i, entry, 30, 15, [20, 35, 27, 10, 43][i]!));
    grid.settle(16, false);
    expect(entries.map(({ layer }) => layer)).toEqual([0, 1, 2, -1, 3]);

    grid.begin();
    entries.forEach((entry, i) => grid.offer(i, entry, 30, 15, [51, 210, 46, 10, 220][i]!));
    grid.settle(16, false);
    expect(entries.map(({ layer }) => layer)).toEqual([0, 1, 2, -1, 3]);
  });

  it.each([false, true])('底層離場後補位。減少動態效果為 %s', (reducedMotion) => {
    const grid = new DamageTotalGrid(5);
    const entries = Array.from({ length: 5 }, placement);
    grid.begin();
    entries.forEach((entry, i) => grid.offer(i, entry, 20, 20, 100 - i));
    grid.settle(16, reducedMotion);
    const previous = entries[1]!.offsetY;

    grid.begin();
    for (let i = 1; i < entries.length; i++) grid.offer(i, entries[i]!, 20, 20, 100 - i);
    grid.settle(16, reducedMotion);
    expect(entries.slice(1).map(({ layer }) => layer)).toEqual([0, 1, 2, 3]);
    if (reducedMotion) {
      expect(entries[1]!.offsetY).toBe(0);
    } else {
      expect(entries[1]!.offsetY).toBeGreaterThan(0);
      expect(entries[1]!.offsetY).toBeLessThan(previous);
      expect(entries[4]!.offsetY).toBeGreaterThan(entries[3]!.offsetY);
      grid.begin();
      for (let i = 1; i < entries.length; i++) grid.offer(i, entries[i]!, 20, 20, 100 - i);
      grid.settle(150, false);
      expect(entries[1]!.offsetY).toBe(0);
    }
  });

  it('短距離跨過格邊界不重排，明顯移動時才換格', () => {
    const grid = new DamageTotalGrid(2);
    const entry = placement();
    for (const [x, column] of [[89, 0], [92, 0], [96, 1], [88, 1]] as const) {
      grid.begin();
      grid.offer(0, entry, x, 20, 1);
      grid.settle(16, false);
      expect(entry.column).toBe(column);
      expect(entry.layer).toBe(0);
    }
  });

  it('每影格重用格、計數與排序緩衝區', () => {
    const grid = new DamageTotalGrid(120);
    const entries = Array.from({ length: 120 }, placement);
    const buffers = Object.values(grid).filter((value) => Array.isArray(value) || ArrayBuffer.isView(value));
    for (let frame = 0; frame < 180; frame++) {
      grid.begin();
      for (let i = 0; i < entries.length; i++) grid.offer(i, entries[i]!, 89 + frame % 3, (i % 6) * 45, i + frame);
      expect(grid.settle(16, false)).toBe(24);
    }
    const after = Object.values(grid).filter((value) => Array.isArray(value) || ArrayBuffer.isView(value));
    expect(after).toHaveLength(buffers.length);
    after.forEach((value, i) => expect(value).toBe(buffers[i]));
  });
});
