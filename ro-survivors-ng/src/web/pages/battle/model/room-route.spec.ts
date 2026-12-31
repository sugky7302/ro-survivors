import { describe, expect, it } from 'vitest';
import { floorNodes, ROUTE_LENGTH, roomTextKey, routeDoors } from './room-route';

describe('遠征路線', () => {
  it('材料房與稀有房都有對應的文字標示', () => {
    expect(roomTextKey('material')).toBe('battle.rooms.material');
    expect(roomTextKey('chest')).toBe('battle.rooms.chest');
  });
  for (const area of [0, 1] as const) {
    it(`區域 ${area + 1} 每層均能走遍十三個節點，並可連續取得裝備與材料`, () => {
      const edges = new Set<string>();
      const rewards = new Set<string>();
      for (const seed of [0, .17, .33, .56, .73, .91]) {
        const nodes = floorNodes(area, seed);
        expect(ROUTE_LENGTH).toBe(5);
        expect(nodes).toHaveLength(13);
        expect(nodes[0]).toMatchObject({ id: 1, reward: 'skill' });
        expect(nodes.at(-1)).toMatchObject({ id: 13, depth: 4, boss: true });
        const branches = nodes.filter(node => node.lane === 2);
        expect(new Set(branches.map(node => node.reward))).toEqual(new Set(['shop', 'chest']));
        const reached = new Set([1]);
        const paths: number[][] = [];
        for (const node of nodes) {
          expect(reached.has(node.id)).toBe(true);
          if (node.lane === 2) continue;
          const doors = routeDoors(nodes, node.id, seed);
          expect(doors).toHaveLength(node.depth < 3 ? 3 : node.boss ? 0 : 1);
          expect(new Set(doors.map(door => door.reward)).size).toBe(doors.length);
          if (node.depth === 2 && node.reward === (area ? 'material' : 'gear')) {
            expect(doors.map(door => door.reward)).toContain(area ? 'gear' : 'material');
          }
          paths.push(doors.map(door => door.id));
          for (const door of doors) {
            expect(door.depth).toBe(node.depth + 1);
            reached.add(door.id);
          }
        }
        expect(reached.size).toBe(13);
        expect(routeDoors(nodes, -1, seed)).toEqual([]);
        edges.add(JSON.stringify(paths));
        rewards.add(nodes.map(node => node.reward).join());
      }
      expect(edges.size).toBeGreaterThan(2);
      expect(rewards.size).toBeGreaterThan(2);
    });
  }
});
