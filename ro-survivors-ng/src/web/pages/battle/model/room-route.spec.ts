import { describe, expect, it } from 'vitest';
import { ROOM_ROUTES, routeDoors } from './room-route';

describe('遠征路線', () => {
  for (const area of [0, 1] as const) {
    it(`區域 ${area + 1} 的各條路線都能經過七個一般房並匯入同一王房`, () => {
      const nodes = ROOM_ROUTES[area];
      expect(nodes).toHaveLength(18);
      expect(new Set(nodes.map(node => node.id)).size).toBe(18);
      expect(nodes.filter(node => node.boss)).toHaveLength(1);
      expect(routeDoors(area, nodes[0].id).map(node => node.reward)).toEqual(['skill', 'boost']);
      const reached = new Set([nodes[0].id]);
      for (const node of nodes) {
        expect(reached.has(node.id)).toBe(true);
        const doors = routeDoors(area, node.id);
        expect(new Set(doors.map(door => door.reward)).size).toBe(doors.length);
        if (node.depth < 6) expect(doors.length).toBeGreaterThanOrEqual(2);
        if (node.depth === 6) expect(doors).toMatchObject([{ boss: true }]);
        if (node.boss) expect(doors).toHaveLength(0);
        for (const door of doors) {
          expect(door.depth).toBe(node.depth + 1);
          reached.add(door.id);
        }
      }
      expect(reached.size).toBe(18);
      expect(routeDoors(area, -1)).toEqual([]);
    });
  }

  it('從不同門出發會看到不同獎勵，也可在下一層匯合', () => {
    const [left, right] = routeDoors(0, 1).map(node => routeDoors(0, node.id));
    expect(left.map(door => door.reward)).toEqual(['gear', 'skill']);
    expect(right.map(door => door.reward)).toEqual(['skill', 'boost']);
    expect(left[1].id).toBe(right[0].id);
  });
});
