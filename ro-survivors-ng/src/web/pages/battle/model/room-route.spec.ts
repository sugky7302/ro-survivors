import { describe, expect, it } from 'vitest';
import { ROOM_ROUTES, ROUTE_LENGTH, roomTextKey, routeDoors } from './room-route';

describe('遠征路線', () => {
  it('材料房與稀有房都有對應的文字標示', () => {
    expect(roomTextKey('material')).toBe('battle.rooms.material');
    expect(roomTextKey('chest')).toBe('battle.rooms.chest');
  });
  for (const area of [0, 1] as const) {
    it(`區域 ${area + 1} 的 24 個節點都能抵達，七間一般房只通往同一王房`, () => {
      const nodes = ROOM_ROUTES[area];
      expect(ROUTE_LENGTH).toBe(8);
      expect(nodes).toHaveLength(24);
      expect(new Set(nodes.map(node => node.id)).size).toBe(24);
      expect(nodes.filter(node => node.depth === 0)).toMatchObject([{ id: 1, reward: 'skill' }]);
      expect(nodes.filter(node => node.boss)).toMatchObject([{ id: 24, depth: 7, reward: null }]);
      expect(nodes.filter(node => node.reward === 'shop').map(node => node.depth)).toEqual([1, 2, 3, 4, 5, 6]);

      const reached = new Set([nodes[0].id]);
      for (const node of nodes) {
        expect(reached.has(node.id)).toBe(true);
        const doors = routeDoors(area, node.id);
        expect(new Set(doors.map(door => door.reward)).size).toBe(doors.length);
        if (node.depth < 6) {
          expect(doors).toHaveLength(3);
          expect(doors.slice(0, 2).every(door => ['skill', 'boost', 'gear', 'material'].includes(door.reward!))).toBe(true);
          expect(doors[2].reward).toBe('shop');
        }
        if (node.depth === 6) expect(doors).toMatchObject([{ id: 24, boss: true, reward: null }]);
        if (node.boss) expect(doors).toHaveLength(0);
        for (const door of doors) {
          expect(door.depth).toBe(node.depth + 1);
          reached.add(door.id);
        }
      }
      expect(reached.size).toBe(24);
      expect(routeDoors(area, -1)).toEqual([]);
    });

    it(`區域 ${area + 1} 隨機寶箱只替換當層付費房，節點與兩條免費路線不變`, () => {
      for (const node of ROOM_ROUTES[area].filter(node => node.depth < 6)) {
        const doors = routeDoors(area, node.id);
        const treasure = routeDoors(area, node.id, node.depth + 1);
        expect(treasure).toEqual([doors[0], doors[1], { ...doors[2], reward: 'chest' }]);
        expect(routeDoors(area, node.id, node.depth)).toEqual(doors);
      }
    });
  }

  it('兩側免費路線可在下一層匯合，付費房也能接回主線', () => {
    const [left, right, paid] = routeDoors(0, 1).map(node => routeDoors(0, node.id));
    expect(left.map(door => door.reward)).toEqual(['gear', 'skill', 'shop']);
    expect(right.map(door => door.reward)).toEqual(['skill', 'boost', 'shop']);
    expect(left[1].id).toBe(right[0].id);
    expect(paid).toEqual(right);
    expect(routeDoors(1, 3).map(door => door.reward)).toEqual(['skill', 'material', 'shop']);
  });
});
