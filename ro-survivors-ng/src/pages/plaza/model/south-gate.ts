import { cellCenter, type WalkGrid } from '@shared/lib/walk-grid';
import { PLAZA_NPCS, type PlazaNpc } from './npc-registry';

const CELL_SIZE = 32;
const WORLD_SIZE = 200 * CELL_SIZE * 2;
// 碰撞網格座標。開放城門前的連通區，避免走進原野。
const BOUNDS = { left: 130, top: 18, right: 235, bottom: 115 };
const GATE_LINE = 170;
const SPAWN_ROW = 48.5;
const WALK_STEPS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

/** 南門 Three.js 場景尺寸、無人出入口與點擊移動的範圍。 */
export const SOUTH_GATE = {
  mapId: 'prt_fild08',
  worldWidth: WORLD_SIZE,
  worldHeight: WORLD_SIZE,
  start: { x: GATE_LINE * CELL_SIZE, y: (SPAWN_ROW - 8.5) * CELL_SIZE },
  movement: {
    center: { x: (BOUNDS.left + BOUNDS.right) * CELL_SIZE / 2, y: (BOUNDS.top + BOUNDS.bottom) * CELL_SIZE / 2 },
    radius: Math.hypot(BOUNDS.right - BOUNDS.left, BOUNDS.bottom - BOUNDS.top) * CELL_SIZE / 2,
  },
} as const;

// 左右兩列服務沿城門通道排列，保留通往城門的空間。
const NPC_SLOTS: ReadonlyArray<readonly [id: string, dx: number, dy: number, facing: number]> = [
  ['special', 0, -15, 0],
  ['festival', 7, -18, 1],
  ['chronicle', -4, -15, 7],
  ['captain', 4, -15, 0],
  ['petkeeper', -9, -14, 7],
  ['smith', 9, -14, 1],
  ['stylist', -11, -9, 6],
  ['jeweler', 11, -9, 2],
  ['kafra', -9, -4, 5],
  ['vendor', 9, -4, 3],
  ['librarian', -4, -1, 5],
  ['armory', 4, -1, 3],
];

/** 使用廣場既有服務與語系鍵。無盡之塔的管理員留在中心廣場。 */
export const SOUTH_GATE_NPCS: readonly PlazaNpc[] = NPC_SLOTS.flatMap(([id, dx, dy, direction]) => {
  const npc = PLAZA_NPCS.find((entry) => entry.id === id);
  return npc ? [{
    ...npc,
    roX: (GATE_LINE + dx) * CELL_SIZE - WORLD_SIZE / 2,
    roZ: (SPAWN_ROW + dy) * CELL_SIZE - WORLD_SIZE / 2,
    direction,
  }] : [];
});

/** 裁切南門碰撞網格，只保留可從據點入口步行抵達的格子。 */
export function southGateWalkGrid(source: WalkGrid): WalkGrid {
  const { left, top, right, bottom } = BOUNDS;
  if (source.width < right || source.height < bottom || source.cellSize !== CELL_SIZE ||
      source.mask.length !== source.width * source.height) {
    throw new Error('南門碰撞資料與地圖尺寸不符。');
  }
  const width = right - left;
  const height = bottom - top;
  const size = width * height;
  const mask = new Uint8Array(size);
  const grid = {
    width, height, cellSize: source.cellSize, mask,
    originX: (source.originX ?? 0) + left * CELL_SIZE,
    originY: (source.originY ?? 0) + top * CELL_SIZE,
  };

  let seed = -1;
  let closest = Infinity;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (source.mask[(y + top) * source.width + x + left] !== 1) continue;
      const cell = y * width + x;
      const position = cellCenter(grid, cell);
      const distance = Math.hypot(position.x - SOUTH_GATE.start.x, position.y - SOUTH_GATE.start.y);
      if (distance < closest) {
        seed = cell;
        closest = distance;
      }
    }
  }
  if (seed < 0) throw new Error('南門碰撞資料沒有可行走的入口。');

  const queue = [seed];
  mask[seed] = 1;
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const cell = queue[cursor];
    const x = cell % width;
    const y = Math.floor(cell / width);
    for (const [dx, dy] of WALK_STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      const next = ny * width + nx;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height ||
          mask[next] || source.mask[(ny + top) * source.width + nx + left] !== 1) continue;
      mask[next] = 1;
      queue.push(next);
    }
  }
  return grid;
}
