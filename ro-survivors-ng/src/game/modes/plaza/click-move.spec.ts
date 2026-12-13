import { describe, expect, it } from 'vitest';
import {
  CLICK_ARRIVE_RADIUS,
  CLICK_NPC_RADIUS,
  computeClickPath,
  computeClickTarget,
} from './click-move';
import { advanceClickPath, stepMouseFollow } from '@engine';
import { PLAZA_MOVE_RADIUS } from './town-movement';
import { NPC_INTERACTION_DISTANCE } from './npc-registry';

const center = { x: 2048, y: 2048 };
const player = { x: 2048, y: 2048 };

describe('廣場點擊移動', () => {
  it('點地面：目標即點擊點（夾在廣場內）', () => {
    const r = computeClickTarget({
      click: { x: 2100, y: 2100 },
      player,
      npcs: [],
      center,
      radius: PLAZA_MOVE_RADIUS,
      npcTalkDistance: NPC_INTERACTION_DISTANCE,
      grid: null,
    });
    expect(r.target).toEqual({ x: 2100, y: 2100 });
    expect(r.talkToId).toBeNull();
  });

  it('點 NPC（<60px）：走到離 NPC 0.6×交談距離處並交談', () => {
    const npc = { id: 'kafra', x: 2200, y: 2048 };
    const r = computeClickTarget({
      click: { x: npc.x, y: npc.y },
      player,
      npcs: [npc],
      center,
      radius: PLAZA_MOVE_RADIUS,
      npcTalkDistance: NPC_INTERACTION_DISTANCE,
      grid: null,
    });
    expect(r.talkToId).toBe('kafra');
    expect(Math.hypot(r.target.x - npc.x, r.target.y - npc.y)).toBeCloseTo(NPC_INTERACTION_DISTANCE * 0.6);
  });

  it('點不可行走處：找最近可行走格', () => {
    // 4×4 格、cellSize 32；cell (3,3) 不可走，cell (2,3) 可走。
    const mask = new Uint8Array(16);
    mask[2 * 4 + 3] = 1;
    const grid = { width: 4, height: 4, cellSize: 32, mask };
    const r = computeClickTarget({
      click: { x: 100, y: 100 }, // cell (3,3)
      player: { x: 0, y: 0 },
      npcs: [],
      center: { x: 0, y: 0 },
      radius: 100000,
      npcTalkDistance: NPC_INTERACTION_DISTANCE,
      grid,
    });
    expect(r.target).toEqual({ x: 112, y: 80 });
  });

  it('抵達半徑為 6（原作 <6）', () => {
    expect(CLICK_ARRIVE_RADIUS).toBe(6);
    expect(CLICK_NPC_RADIUS).toBe(60);
  });

  it('computeClickPath：無 grid 回傳單一目標點，有 grid 走 pathTo', () => {
    const player = { x: 16, y: 16 };
    const target = { x: 80, y: 16 };
    expect(computeClickPath(null, player, target)).toEqual([target]);

    const mask = new Uint8Array(9).fill(1);
    const grid = { width: 3, height: 3, cellSize: 32, mask };
    const path = computeClickPath(grid, player, target);
    expect(path).not.toBeNull();
    expect(path![path!.length - 1]).toEqual({ x: 80, y: 16 });
  });

  it('advanceClickPath：<6 的路徑點會被移除，全移除表示抵達', () => {
    const player = { x: 0, y: 0 };
    const near = { x: 5, y: 0 };
    const far = { x: 100, y: 0 };
    const r = advanceClickPath(player, [near, far]);
    expect(r.waypoints).toEqual([far]);
    expect(r.arrived).toBe(false);
    expect(advanceClickPath(player, [near]).arrived).toBe(true);
  });

  it('stepMouseFollow：每 0.12s 觸發一次重新取點', () => {
    let s = stepMouseFollow(0, 0.016, 0.12);
    expect(s.refire).toBe(true);
    expect(s.accum).toBe(0.12);
    s = stepMouseFollow(s.accum, 0.016, 0.12);
    expect(s.refire).toBe(false);
    s = stepMouseFollow(s.accum, 0.2, 0.12);
    expect(s.refire).toBe(true);
    expect(s.accum).toBe(0.12);
  });
});
