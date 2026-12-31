import { createMulberry32, isWalkableCell, type WalkGrid } from '@engine';
import type { BattleMapBounds } from './battle-input';
import type { RoomCombatState, RoomLayout } from './room-combat-state';

const TILE_SIZE = 64;
const WORLD_SIZE = 4096;
// 一般房使用奇數寬對齊中央門，偶數深度讓側室分列出生點兩側。
const floorPlans = {
  court: [29, 24], pursuit: [27, 22], gallery: [31, 22], halls: [29, 26],
  switchback: [27, 26], fork: [31, 26], cloister: [43, 39], bridge: [35, 49], boss: [39, 39],
} as const;
const SUBDIVISIONS = 4;

/** 兩區保留各自的寬房與長橋，其他房型由本趟種子交錯安排。 */
const variants = ['gallery', 'cloister', 'bridge', 'switchback', 'fork', 'halls'] as const;

/** 兩側各有一條獨立岔路。座標為相對中心的格距，可在不消耗戰鬥亂數的情況下重建。 */
export function sidePassages(seed: number, theme: RoomLayout['theme'], index: number, width: number) {
  const random = createMulberry32(seed ^ Math.imul(index + 1, 0x6d2b79f5) ^ (theme === 'cave' ? 0xb5297a4d : 0x68e31da4));
  const north = random() < .5 ? 1 : -1;
  return [-1, 1].map(side => ({
    x: side * ((width - 1) / 2 - 3),
    y: north * side * (width < 35 ? 4.5 + Math.floor(random() * 4) : 5 + Math.floor(random() * 6)),
  }));
}

/**
 * 以樓層、戰鬥房序、區域和場次種子組裝地形。先鋪設有重疊的連續通道，再挖支路與天井。
 * 第一層首房、追兵和王房各自固定。牆與柱不得遮斷出生點、門廳及通往側室的石路。
 */
export function buildRoomLayout(
  theme: RoomLayout['theme'], kind: RoomCombatState['kind'], index: number, doors: number, seed = 0, floor = 1,
): RoomLayout {
  const cave = theme === 'cave';
  const variable = kind === 'fight' && (index > 0 || floor > 1);
  const roomSeed = (variable ? seed ^ Math.imul(floor, 0x27d4eb2d) : 0) ^ (cave ? 0x243f6a88 : 0x85a308d3);
  const random = createMulberry32(roomSeed ^ Math.imul(index + 1, 0x9e3779b1));
  // 同層只抽一次起點，短路線的相鄰戰鬥房也能保有不同輪廓。
  const first = Math.floor(createMulberry32(roomSeed)() * variants.length);
  const style = kind !== 'fight' ? kind : variable ? variants[(index + first) % variants.length]! : 'court';
  const wide = style === 'cloister';
  const [width, height] = floorPlans[style];
  // 偶數深度的中心落在兩列之間，支路位置仍以幾何中心為準。
  const centerX = (width - 1) / 2, centerY = (height - 1) / 2;
  const cx = Math.floor(centerX), cy = Math.floor(centerY);
  const cells = Array.from({ length: height }, () => Array<string>(width).fill(' '));
  const mirror = random() < .5 ? -1 : 1;
  const turn = 2 + Math.floor(random() * 3);
  const passage: number[] = [];

  // 每列至少保留五格寬，轉角以石路串起相鄰兩列中心，八鄰碰撞收邊後仍可通行。
  for (let y = 1; y < height - 1; y++) {
    const dy = y - cy, depth = Math.abs(dy), nearGate = Math.min(y, height - 1 - y);
    const phase = depth / cy;
    let shift = 0;
    let span: number;
    switch (style) {
      case 'cloister': span = depth < 3 ? cx - 1 : depth <= 11 ? 13 : 9; break;
      case 'bridge': span = depth < 5 ? 10 - depth : depth <= 14 ? 2 : 10; break;
      case 'pursuit': span = Math.round(cx - 1 - 7 * phase ** 2); break;
      case 'boss': span = Math.round(17 - 10 * phase ** 2); break;
      case 'fork': span = Math.round(14 - 6 * phase); break;
      case 'halls': span = depth <= 4 ? 13 - Math.floor(depth / 2) : depth <= 7 ? 6 : 11 - Math.abs(depth - 9); break;
      case 'gallery': span = 11 + Math.round(3 * Math.cos(depth * .55)); break;
      case 'switchback': span = Math.max(7, 13 - depth); break;
      default: span = Math.round(cx - 1 - (cx - 8) * phase ** 2);
    }
    if (variable && !wide) {
      const bend = style === 'switchback' ? 6 : turn;
      shift = mirror * Math.sign(dy) * Math.min(bend, Math.max(0, depth - 3), nearGate - 1);
      if (span > 4 && depth > 3) span += Math.floor(random() * 3) - 1;
      // 寬段先收回彎道，避免沿著外框裁掉整段弧線。
      if (style !== 'bridge') {
        span = Math.min(span, cx - 1);
        shift = Math.sign(shift) * Math.min(Math.abs(shift), cx - 1 - span);
      }
    }
    if (y <= 3) span = Math.max(7, span);
    if (y === height - 2) span = 5;
    const row = cells[y]!;
    const middle = cx + shift;
    row.fill('.', Math.max(1, middle - span), Math.min(width - 1, middle + span + 1));
    const previous = passage[y - 1] ?? middle;
    row.fill('P', Math.min(previous, middle), Math.max(previous, middle) + 1);
    passage[y] = middle;
  }

  if (variable) {
    for (const wing of sidePassages(seed, theme, index, width)) {
      const x = centerX + wing.x, y = centerY + wing.y;
      // 側室的走道從主石路開始，兩端各留一圈落腳空間。支線不改變房間出口。
      for (let j = y - 2; j <= y + 2; j++) {
        const radius = Math.abs(j - y) === 2 ? 1 : 2;
        const row = cells[j]!;
        for (let i = x - radius; i <= x + radius; i++) row[i] = '.';
        if (Math.abs(j - y) <= 1) {
          const lo = Math.min(x, passage[j]!), hi = Math.max(x, passage[j]!);
          for (let i = lo; i <= hi; i++) if (j === y || row[i] === ' ') row[i] = j === y ? 'P' : '.';
        }
      }
    }
  }

  if (wide || style === 'fork') {
    // 完整迴廊包圍天井，無論支路位於哪一側都不會形成孤島。
    // 分岔房北側需保留兩列完整門廳，天井外圈不得侵入。
    const radius = wide ? 3 : 2;
    for (const offset of wide ? [-7, 7] : [-6, 7]) {
      const x = wide ? cx : Math.max(9, Math.min(width - 10, passage[cy + offset]!));
      for (let dy = -radius; dy <= radius; dy++) {
        const row = cells[cy + offset + dy]!;
        row.fill('P', x - 4, x + 5);
        if (Math.abs(dy) < radius) row.fill(' ', x - 3, x + 4);
      }
    }
  }

  // 柱子僅置於完整的開闊區，保留周圍八格可走、中心起步區與北門橫向石路。
  const attempts = kind === 'boss' ? 24 : kind === 'pursuit' ? 14 : width < 35 ? 22 : 48;
  for (let n = 0; n < attempts; n++) {
    const x = 2 + Math.floor(random() * (width - 4)), y = 4 + Math.floor(random() * (height - 7));
    if (Math.abs(y - cy) <= 2 || Math.hypot(x - cx, y - cy) < (kind === 'boss' ? 8 : 5)) continue;
    if ([-1, 0, 1].every(dy => cells[y + dy]!.slice(x - 1, x + 2).every(cell => cell === '.'))) cells[y]![x] = 'O';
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
  cells[height - 1]![cx] = 'E';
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
