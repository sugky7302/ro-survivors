import { describe, expect, it } from 'vitest';
import { isWalkableCell } from '@shared/lib/walk-grid';
import { NPC_INTERACTION_DISTANCE, PLAZA_NPCS } from './npc-registry';
import { SOUTH_GATE, SOUTH_GATE_NPCS, southGateWalkGrid } from './south-gate';
import { TownEngine } from './town-engine';

describe('南門據點', () => {
  it('從原本的 NPC 取得九個共用服務及三個出發窗口，並保留中心廣場的塔樓入口', () => {
    expect(SOUTH_GATE_NPCS.map(({ id }) => id).sort()).toEqual(
      PLAZA_NPCS.filter(({ id }) => id !== 'tower').map(({ id }) => id).sort(),
    );
    const engine = new TownEngine(SOUTH_GATE.worldWidth, SOUTH_GATE.worldHeight, SOUTH_GATE_NPCS,
      () => true, SOUTH_GATE.movement);
    expect(engine.nearNpc(SOUTH_GATE.start)).toBeUndefined();
    for (const npc of engine.npcWorlds) {
      const distance = Math.hypot(npc.x - SOUTH_GATE.start.x, npc.y - SOUTH_GATE.start.y);
      expect(distance).toBeGreaterThan(NPC_INTERACTION_DISTANCE);
    }
  });

  it('保留與入口連通的碰撞格，排除孤立區及據點外部', () => {
    const width = 400;
    const height = 400;
    const cellSize = 32;
    const mask = new Uint8Array(width * height);
    const row = 40;
    for (const x of [169, 170, 171, 235]) mask[row * width + x] = 1;
    mask[(row + 2) * width + 170] = 1;

    const grid = southGateWalkGrid({ width, height, cellSize, mask });
    expect(isWalkableCell(grid, SOUTH_GATE.start.x, SOUTH_GATE.start.y)).toBe(true);
    expect(isWalkableCell(grid, SOUTH_GATE.start.x + 32, SOUTH_GATE.start.y)).toBe(true);
    expect(isWalkableCell(grid, SOUTH_GATE.start.x, SOUTH_GATE.start.y + 64)).toBe(false);
    expect(isWalkableCell(grid, 235 * cellSize, SOUTH_GATE.start.y)).toBe(false);
    expect(mask[(row + 2) * width + 170]).toBe(1);
  });
});
