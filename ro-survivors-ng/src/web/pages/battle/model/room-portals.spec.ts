import { describe, expect, it } from 'vitest';
import { portalTargets, projectPortals } from './room-portals';

const room = {
  centerX: 500, centerY: 400,
  layout: {
    theme: 'field', tileSize: 64,
    rows: ['#D###D###D#', '#P...P...P#', '#PPPPPPPPP#', '#.........#', '#.........#', '#.........#', '#####E#####'],
  },
} as const;

describe('場景傳送門定位', () => {
  it('出口行走目標在門下第一格，寶箱投影在門下第二格，遠景按實際縮放計算', () => {
    expect(portalTargets(room)).toEqual([{ x: 244, y: 272 }, { x: 500, y: 272 }, { x: 756, y: 272 }]);
    const points = projectPortals(room, (x, y) => ({ x: x / 2, y: (y + 8) / 2, scale: 0.8 }));
    expect(points).toEqual([
      { x: 122, y: 104, scale: 0.5, chestY: 168 },
      { x: 250, y: 104, scale: 0.5, chestY: 168 },
      { x: 378, y: 104, scale: 0.5, chestY: 168 },
    ]);
  });

  it('王房單門的行走目標與門廳寶箱相隔一格', () => {
    const single = { ...room, layout: { ...room.layout, rows: ['#####D#####', ...room.layout.rows.slice(1)] } };
    expect(portalTargets(single)).toEqual([{ x: 500, y: 272 }]);
    expect(projectPortals(single, (x, y) => ({ x, y: y + 8 }))).toEqual([{ x: 500, y: 208, scale: 1, chestY: 336 }]);
  });

  it('若門或寶箱只完成部分投影，等待整排就緒才能選門', () => {
    expect(projectPortals(room, (x, y) => x < 300 ? null : { x, y })).toEqual([]);
    expect(projectPortals(room, (x, y) => y === 336 && x === 756 ? null : { x, y })).toEqual([]);
    expect(projectPortals(room, () => null)).toEqual([]);
  });
});
