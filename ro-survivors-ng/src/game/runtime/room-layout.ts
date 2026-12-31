import { isWalkableCell, type WalkGrid } from '@engine';
import type { BattleMapBounds } from './battle-input';
import type { RoomCombatState, RoomLayout } from './room-combat-state';

const TILE_SIZE = 64;
const WORLD_SIZE = 4096;
const SUBDIVISIONS = 4;

/** 一段水平地板。長度為連續列數，半寬不含中央格，偏移以中軸為零。 */
type Band = readonly [length: number, halfWidth: number, offset?: number];

/** 由北至南拼接地板模組。柱與天井以中心格為原點，門廊另由出口數量決定。 */
interface Plan {
  readonly bands: readonly Band[];
  readonly columns: readonly (readonly [x: number, y: number])[];
  readonly courtyards?: boolean;
}

const landing = [[2, 6], [1, 5]] as const;
const gallery = [[1, 6], [1, 7], [1, 6]] as const;
const narrows = [[1, 2], [3, 1], [1, 2]] as const;
const steps = [[1, 4], [1, 3], [1, 2]] as const;
const cloister = [[-5, -5], [5, -5], [-5, 5], [5, 5]] as const;
const forecourt: Plan = {
  bands: [...landing, [2, 4], ...gallery, [2, 5], ...steps],
  columns: [[-3, -3], [3, -3], [-4, 2], [4, 2]],
};
// 天井外側多留兩格迴廊，中央橫向可走十九格，門廳維持原寬。
const twinAisles: Plan = {
  bands: [...landing, [1, 8], [9, 9], [1, 8], ...steps],
  columns: cloister, courtyards: true,
};
const pairedHalls: Plan = {
  bands: [...landing, [3, 5, 1], ...narrows, [4, 5, -1], [2, 3, -1]],
  columns: [[-3, -5], [5, -5], [-5, 5], [3, 5]],
};
const elbow: Plan = {
  bands: [...landing, [4, 3, -3], [3, 6], [4, 3, 3], [1, 2, 3]],
  columns: [[-5, -2], [-1, -4], [1, 4], [5, 2]],
};
// 兩段橋各增加三列，橋面中央留出會車空間。柱子保留在橋頭的寬地板上。
const span = [[1, 2], [2, 1], [2, 3], [2, 1], [1, 2]] as const;
const bridge: Plan = {
  bands: [...landing, [1, 4], ...span, [1, 3], ...span, [2, 5], [2, 3]],
  columns: [[-4, -9], [4, -9], [-4, 10], [4, 10]],
};
const crossing: Plan = {
  bands: [...landing, [3, 2], [1, 5], ...gallery, [1, 5], [3, 2], [3, 4]],
  columns: [[-4, -2], [4, -2], [-4, 2], [4, 2]],
};
const switchback: Plan = {
  bands: [...landing, [2, 5, 2], [2, 2, 3], [3, 5], [2, 2, -3], [3, 4, -2]],
  columns: [[-2, -4], [5, -4], [-4, 5], [1, 5]],
};
const pursuit: Plan = {
  bands: [...landing, [2, 2], [1, 4], [3, 6], [1, 4], [3, 2]],
  columns: [[-4, 0], [4, 0]],
};
const throne: Plan = {
  bands: [...landing, [1, 4], [2, 6], [7, 7], [2, 6], [1, 5], ...steps],
  columns: [...cloister, [-3, -6], [3, -6], [-3, 6], [3, 6]],
};

const field = [forecourt, twinAisles, pairedHalls, elbow, bridge, crossing, switchback];
const cave = [crossing, switchback, bridge, pairedHalls, twinAisles, elbow, forecourt];

/** 在石路兩側鋪設地面，依外輪廓補上牆與轉角。洞穴反轉轉角方向及柱列。 */
export function buildRoomLayout(
  theme: RoomLayout['theme'], kind: RoomCombatState['kind'], index: number, doors: number,
): RoomLayout {
  const plans = theme === 'field' ? field : cave;
  const plan = kind === 'boss' ? throne : kind === 'pursuit' ? pursuit : plans[index % plans.length]!;
  const bands = plan.bands.flatMap(band => Array<Band>(band[0]).fill(band));
  // 從南北兩側等量加深走廊與側室，保留中央戰鬥區、柱位及原本的室寬。
  const depth = bands.length >= 17 ? 3 : 2;
  const side = index % 2 ? 1 : -1;
  const entrance = bands.at(-1)?.[2] ?? 0;
  const north: Band = [1, 4, 2 * side];
  const south: Band = [1, 4, 2 * (Math.sign(entrance) || -side)];
  bands.splice(2, 0, [1, 2], ...Array<Band>(depth - 1).fill(north));
  bands.splice(-1, 0, ...Array<Band>(depth - 1).fill(south), [1, 2, entrance]);
  const half = Math.max(...bands.map(([, width, offset = 0]) => width + Math.abs(offset)));
  const width = half * 2 + 3;
  const height = bands.length + 2;
  const cx = half + 1;
  const cy = (height - 1) / 2;
  const cells = Array.from({ length: height }, () => Array<string>(width).fill(' '));
  const mirror = theme === 'field' ? 1 : -1;
  for (let i = 0; i < bands.length; i++) {
    const [, halfWidth, offset = 0] = bands[i]!;
    const middle = cx + mirror * offset;
    const row = cells[i + 1]!;
    row.fill('.', middle - halfWidth, middle + halfWidth + 1);
    // 石路在較寬的接縫橫向延伸，轉彎處不留對角斷點。
    for (const neighbor of [bands[i - 1], bands[i + 1]]) {
      const next = cx + mirror * (neighbor?.[2] ?? offset);
      if (Math.abs(next - middle) <= halfWidth) row.fill('P', Math.min(middle, next), Math.max(middle, next) + 1);
    }
  }
  if (plan.courtyards) {
    for (const y of [-4, 4]) {
      for (let dy = -1; dy <= 1; dy++) cells[cy + y + dy]!.fill(' ', cx - 2, cx + 3);
      for (let dy = -2; dy <= 2; dy++) {
        const row = cells[cy + y + dy]!;
        if (Math.abs(dy) === 2) row.fill('P', cx - 3, cx + 4);
        row[cx - 3] = row[cx + 3] = 'P';
      }
    }
  }
  const pillars: Plan['columns'] = theme === 'cave' ? [...plan.columns, [-2, -5], [2, -5]] : plan.columns;
  for (const [dx, dy] of pillars) {
    const row = cells[cy + dy]!;
    if (row[cx + dx * mirror] === '.') row[cx + dx * mirror] = 'O';
  }
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const cell = cells[y]![x];
      if (cell === ' ' || cell === '#') continue;
      for (let j = y - 1; j <= y + 1; j++) {
        for (let i = x - 1; i <= x + 1; i++) {
          if (cells[j]![i] === ' ') cells[j]![i] = '#';
        }
      }
    }
  }
  const exits = [[0], [-3, 3], [-4, 0, 4], [-6, -2, 2, 6]][doors - 1] ?? [0];
  for (const offset of exits) {
    cells[0]![cx + offset] = 'D';
    cells[1]![cx + offset] = 'P';
  }
  cells[2]!.fill('P', cx + exits[0]!, cx + exits.at(-1)! + 1);
  cells[height - 1]![cx + mirror * (bands.at(-1)?.[2] ?? 0)] = 'E';
  return { theme, tileSize: TILE_SIZE, rows: cells.map(row => row.join('')) };
}

/** 商店的南入口、中央通道與兩側攤位共用小房格圖，北門與一般房同列對齊。 */
export function shopLayout(theme: RoomLayout['theme'], doorCount: number): RoomLayout {
  const north = [...'#############'];
  const exits = doorCount === 1 ? [6] : doorCount === 2 ? [3, 9] : [2, 6, 10];
  for (const col of exits) north[col] = 'D';
  return {
    theme, tileSize: TILE_SIZE,
    rows: [
      north.join(''), '#.PPPPPPPPP.#', '#.....P.....#', '#.....P.....#', '#.....P.....#',
      '#.PPPPP.....#', '#.....PPPPP.#', '#.....P.....#', '#.....P.....#', '#.....P.....#',
      '######E######',
    ],
  };
}

/** 把地板細分為 16 單位的行走格，保留一格碰撞半徑，供玩家、怪物與點地尋路共用。 */
export function roomBounds(layout: RoomLayout): BattleMapBounds {
  const { rows, tileSize } = layout;
  const width = rows[0]!.length * SUBDIVISIONS;
  const height = rows.length * SUBDIVISIONS;
  const mask = new Uint8Array(width * height);
  const cellSize = tileSize / SUBDIVISIONS;
  const grid: WalkGrid = {
    width, height, cellSize, mask,
    originX: (WORLD_SIZE - width * cellSize) / 2, originY: (WORLD_SIZE - height * cellSize) / 2,
  };
  // 角色中心到牆至少要留 16 單位。八鄰格都要可走，避免斜切柱角或門框。
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let open = true;
      for (let j = y - 1; open && j <= y + 1; j++) {
        const row = rows[Math.floor(j / SUBDIVISIONS)]!;
        for (let i = x - 1; i <= x + 1; i++) {
          const tile = row[Math.floor(i / SUBDIVISIONS)];
          if (tile !== '.' && tile !== 'P') {
            open = false;
            break;
          }
        }
      }
      if (open) mask[y * width + x] = 1;
    }
  }
  return {
    width: WORLD_SIZE, height: WORLD_SIZE, spawnX: WORLD_SIZE / 2, spawnY: WORLD_SIZE / 2,
    walkGrid: grid, walkCells: grid, isWalkable: (x, y) => isWalkableCell(grid, x, y),
  };
}
