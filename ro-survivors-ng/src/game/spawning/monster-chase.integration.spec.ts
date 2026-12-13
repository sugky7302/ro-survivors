import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { JobId } from '../jobs/job.constants';
import { cellCenter, isWalkableCell, type Point, type WalkGrid, createMulberry32 } from '@engine';
import { DefaultBattleSimulator } from '../runtime/battle-simulator';

const STEP_MS = 1000 / 60;

/** 使用相同種子和固定行走遮罩。保留正式追擊、擊退和分離更新。 */
function startBattle(grid: WalkGrid, from: Point, target: Point, useLoadedGrid = true) {
  const character = createCharacter({
    name: 'Chase', job: JobId.Swordsman, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'monster-chase', createdAt: 1, characters: [] });
  const sim = new DefaultBattleSimulator();
  const isWalkable = (x: number, y: number) => isWalkableCell(grid, x, y);
  sim.init({
    character, stash: normalizeAccountStash({ inventory: [] }), stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY, isStory: true, seed: 241, rng: createMulberry32(241), testInitialSkills: [],
    mapBounds: {
      width: (grid.originX ?? 0) + grid.width * grid.cellSize,
      height: (grid.originY ?? 0) + grid.height * grid.cellSize,
      spawnX: target.x, spawnY: target.y, isWalkable, walkCells: grid,
      ...(useLoadedGrid && { walkGrid: grid }),
    },
  });
  const id = sim.spawnTestMonster({ defId: 'poring', ...from, hp: 100_000 })!;
  /** 讀取指定怪物目前的公開位置。 */
  const actor = () => sim.getState().monsters.find((monster) => monster.id === id)!;
  /** 推進正式固定步，驗證每一幀都在可走格內。 */
  const chase = (maxSteps: number, move: Point = { x: 0, y: 0 }) => {
    let steps = 0;
    for (; steps < maxSteps; steps++) {
      const state = sim.step(STEP_MS, { moveX: move.x, moveY: move.y });
      const monster = actor();
      expect(isWalkable(monster.x, monster.y)).toBe(true);
      if (Math.hypot(monster.x - state.player.x, monster.y - state.player.y) < 30) break;
    }
    return steps;
  };
  return { sim, actor, chase, id };
}

/** 建立帶外圈護欄的 32 單位行走格。支援不在地圖原點的遮罩。 */
function makeGrid(blocked: (x: number, y: number) => boolean, originX = 0, originY = 0): WalkGrid {
  const w = 13;
  return {
    width: w, height: w, cellSize: 32, originX, originY,
    mask: Uint8Array.from({ length: w * w }, (_, i) => {
      const x = i % w;
      const y = Math.floor(i / w);
      return x > 0 && x < w - 1 && y > 0 && y < w - 1 && !blocked(x, y) ? 1 : 0;
    }),
  };
}

describe('怪物追擊與碰撞格', () => {
  it.each([
    ['直牆', (x: number, y: number) => x === 6 && y >= 4 && y <= 9, 0, true],
    ['L 形牆角', (x: number, y: number) => (x === 6 && y >= 3 && y <= 8) || (y === 8 && x >= 6 && x <= 9), 0, true],
    ['帶原點偏移的崖壁', (x: number, y: number) => x === 6 && y >= 2 && y <= 8, 64, true],
    ['回呼提供的牆面', (x: number, y: number) => x === 6 && y >= 2 && y <= 8, 64, false],
  ] as const)('在%s繞到角色附近', (_name, blocked, origin, useLoadedGrid) => {
    const grid = makeGrid(blocked, origin, origin);
    const from = cellCenter(grid, 6 * grid.width + 3);
    const target = cellCenter(grid, 6 * grid.width + 8);
    expect(startBattle(grid, from, target, useLoadedGrid).chase(300)).toBeLessThan(300);
  });

  it('角色換格後會改追新位置，已知的舊通路不會卡住怪物', () => {
    const grid = makeGrid((x, y) => x === 6 && y >= 3 && y <= 8);
    const from = cellCenter(grid, 6 * grid.width + 3);
    const target = cellCenter(grid, 6 * grid.width + 8);
    const { chase, sim } = startBattle(grid, from, target);
    chase(24, { x: 0, y: 1 });
    expect(sim.getState().player.y).toBeGreaterThan(target.y + 32);
    expect(chase(300)).toBeLessThan(300);
  });

  it('擊退和怪物互推不會穿牆，舊座標落入牆內時能回到最近可走格', () => {
    const grid = makeGrid((x, y) => x === 6 && y >= 3 && y <= 9);
    const from = { x: 191, y: 207 };
    const target = cellCenter(grid, 6 * grid.width + 8);
    const { chase, sim, id, actor } = startBattle(grid, from, target);
    sim.spawnTestMonster({ defId: 'poring', x: from.x - 5, y: from.y, hp: 100_000 });
    const runtime = sim['monsters'].find((monster) => monster.id === id)!;
    runtime.kx = 800;
    sim.step(STEP_MS, { moveX: 0, moveY: 0 });
    expect(actor().x).toBeLessThan(192);
    runtime.x = 194;
    runtime.kx = 0;
    sim.step(STEP_MS, { moveX: 0, moveY: 0 });
    expect(isWalkableCell(grid, actor().x, actor().y)).toBe(true);
    expect(chase(360)).toBeLessThan(360);
  });

  it('密集怪群跨越多個索引區段時，推擠後仍留在牆面同側', () => {
    const grid = makeGrid(x => x === 6);
    const { sim } = startBattle(grid, { x: 191, y: 207 }, { x: 260, y: 207 });
    for (let i = 0; i < 96; i++) {
      sim.spawnTestMonster({
        defId: 'poring', x: 191 - i % 8, y: 201 + Math.floor(i / 8), hp: 100_000,
      });
    }
    for (let tick = 0; tick < 10; tick++) {
      const state = sim.step(STEP_MS, { moveX: 0, moveY: 0 });
      expect(state.monsters.length).toBe(97);
      expect(state.monsters.every(m => m.x < 192 && isWalkableCell(grid, m.x, m.y))).toBe(true);
    }
  });

  it('完全沒有通路時停在障礙邊，回報實際速度為零', () => {
    const grid = makeGrid((x) => x === 6);
    const { actor, chase } = startBattle(grid, cellCenter(grid, 6 * grid.width + 3),
      cellCenter(grid, 6 * grid.width + 8));
    expect(chase(180)).toBe(180);
    expect(actor().x).toBeLessThan(192);
    expect(actor().vx).toBe(0);
  });
});
