import { describe, expect, it } from 'vitest';
import { projectPortals } from './room-portals';

const room = {
  centerX: 500, centerY: 400,
  layout: { theme: 'field', tileSize: 64, rows: ['#D###D###D#', '#.........#', '#####E#####'] },
} as const;

describe('場景傳送門定位', () => {
  it('由北牆門洞決定位置，手機遠景不沿用血條的最小縮放比', () => {
    const points = projectPortals(room, (x, y) => ({ x: x / 2, y: (y + 8) / 2, scale: 0.8 }));
    expect(points).toEqual([
      { x: 122, y: 168, scale: 0.5 }, { x: 250, y: 168, scale: 0.5 }, { x: 378, y: 168, scale: 0.5 },
    ]);
  });

  it('若只有部分門完成投影，等待整排就緒才能選門', () => {
    expect(projectPortals(room, (x, y) => x < 300 ? null : { x, y })).toEqual([]);
    expect(projectPortals(room, () => null)).toEqual([]);
  });
});
