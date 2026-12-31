import * as THREE from 'three';
import type { DungeonLayout } from './room-floor';

/** 門洞局部座標。北牆朝正 Z，Y 為離地高度。 */
type Point = readonly [number, number, number];

/** 將整排門的石材、木構與雕飾烘成同一份頂點色網格，不持有外部模型或材質。 */
export class Masonry {
  private readonly vertices: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  private readonly paint = new THREE.Color();

  private x = 0;
  private z = 0;

  /** 切換到下一個門口，保留已建立的面。 */
  at(x: number, z: number): void {
    this.x = x;
    this.z = z;
  }

  /** 以每面獨立的色階模擬手繪受光面，避免頂點法線跨越石縫。 */
  face(color: number, light: number, a: Point, b: Point, c: Point, d?: Point): void {
    this.paint.setHex(color).multiplyScalar(light);
    const start = this.vertices.length / 3;
    for (const [x, y, z] of d ? [a, b, c, d] : [a, b, c]) {
      this.vertices.push(x + this.x, y, z + this.z);
      this.colors.push(this.paint.r, this.paint.g, this.paint.b);
    }
    this.indices.push(start, start + 1, start + 2);
    if (d) this.indices.push(start, start + 2, start + 3);
  }

  /** 沿一圈斷面往上收邊，適用於八角石柱、燈籠、台座與晶石。 */
  lathe(x: number, z: number, profile: readonly (readonly [number, number, number])[], sides = 8): void {
    const arc = (Math.PI * 2) / sides;
    /** 使用半段偏移，正面保留完整的平面。 */
    const pt = (layer: number, segment: number): Point => {
      const [y, radius] = profile[layer]!;
      const angle = (segment - 0.5) * arc;
      return [x + Math.sin(angle) * radius, y, z + Math.cos(angle) * radius];
    };
    for (let j = 1; j < profile.length; j++) {
      const [y, radius] = profile[j]!;
      const [, prev, color] = profile[j - 1]!;
      for (let i = 0; i < sides; i++) {
        const light = 0.68 + 0.31 * Math.cos(i * arc + 0.7);
        const tone = radius < prev ? light + 0.3 : radius > prev ? 0.46 : light;
        this.face(color, tone, pt(j - 1, i), pt(j - 1, i + 1), pt(j, i + 1), pt(j, i));
      }
      if (j === profile.length - 1 && radius > 0) {
        for (let i = 0; i < sides; i++) this.face(profile[j]![2], 1.15, pt(j, i), pt(j, i + 1), [x, y, z]);
      }
    }
  }

  /** 建立有厚度和磨邊的花崗石、台階或木樑。 */
  block(x: number, y: number, z: number, w: number, h: number, d: number, color: number, bevel = 2): void {
    const k = Math.min(bevel, h * 0.4, d * 0.25, w * 0.25);
    const a = x - w / 2,
      b = x + w / 2,
      c = z - d / 2,
      f = z + d / 2;
    const top = y + h,
      t = top - k;
    this.face(color, 0.74, [a, y, f], [b, y, f], [b, t, f], [a, t, f]);
    this.face(color, 0.4, [a, y, c], [b, y, c], [b, t, c], [a, t, c]);
    this.face(color, 0.64, [a, y, c], [a, y, f], [a, t, f], [a, t, c]);
    this.face(color, 0.44, [b, y, c], [b, y, f], [b, t, f], [b, t, c]);
    this.face(color, 1.36, [a, t, f], [b, t, f], [b - k, top, f - k], [a + k, top, f - k]);
    this.face(color, 0.86, [a, t, c], [b, t, c], [b - k, top, c + k], [a + k, top, c + k]);
    this.face(color, 1.06, [a, t, f], [a, t, c], [a + k, top, c + k], [a + k, top, f - k]);
    this.face(color, 0.72, [b, t, f], [b, t, c], [b - k, top, c + k], [b - k, top, f - k]);
    this.face(color, 1, [a + k, top, c + k], [b - k, top, c + k], [b - k, top, f - k], [a + k, top, f - k]);
  }

  /** 將金屬菱飾切成明暗不同的四個面。 */
  jewel(x: number, y: number, z: number, w: number, h: number, color: number): void {
    const top: Point = [x, y + h, z],
      low: Point = [x, y - h, z],
      center: Point = [x, y, z + w * 0.6];
    for (const side of [-1, 1]) {
      const tip: Point = [x + side * w, y, z];
      this.face(color, side < 0 ? 1.9 : 1.1, center, top, tip);
      this.face(color, side < 0 ? 0.78 : 0.41, center, tip, low);
    }
  }

  /** 產生一個雙面繪製批次，供鏡頭從房內外任一方向觀看。 */
  finish(name: string): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    mesh.name = name;
    return mesh;
  }
}

const GOLD = 0xe2a951;
const HONEY = 0xffdf91;
const BRONZE = 0x704122;

/** 在門頂嵌入雙翼與藍晶石。羽片以重疊的獨立切面表現，從斜上方仍能辨識。 */
function crest(m: Masonry, y: number, z: number, royal: boolean): void {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const a: Point = [side * 5, y - 1 - i * 3, z + i];
      const b: Point = [side * 18, y + 4 - i * 4, z + i + 3];
      const c: Point = [side * (36 - i * 6), y + 14 - i * 7, z - 2 + i];
      const d: Point = [side * (22 - i * 4), y + 2 - i * 5, z + 4 + i];
      m.face(royal ? GOLD : 0xa99565, 0.88, a, c, d);
      m.face(royal ? HONEY : 0xfff3cf, 1.05, a, b, c);
      m.face(royal ? GOLD : 0xd5c6a7, 1, a, b, d);
    }
  }
  m.jewel(0, y, z + 6, 13, 17, BRONZE);
  m.jewel(0, y, z + 8, 11, 15, GOLD);
  m.jewel(0, y, z + 11, 7.5, 10, royal ? 0xf43532 : 0x20b4ea);
}

/** 原野城門的拱券用放射狀楔石咬合，深色門洞內緣保留金色鑲邊。 */
function fieldArch(m: Masonry, royal: boolean): void {
  const stones = [0xc7b08a, 0xf4dfb4, 0xe3cca5, 0xd2bf9d];
  for (const s of [-1, 1]) {
    m.block(s * 53, -29, 3, 31, 47, 55, 0x887767);
    for (let j = 0; j < 3; j++) m.block(s * 51, 17 + j * 15, 4, 24, 14.6, 46, stones[j + 1]!);
    m.block(s * 51, 58, 4, 31, 7, 53, 0xb49161);
    m.block(s * 51, 64, 4, 33, 5, 54, 0xffebb8);
    m.block(s * 53, 3, 27, 22, 9, 15, 0x97815f);
    m.lathe(s * 53, 28, [
      [11, 10, 0xc3a079],
      [17, 8, 0xe7d4ae],
      [48, 7, 0x997142],
      [51, 10, GOLD],
      [56, 10, 0xeed6ab],
    ]);
    m.jewel(s * 53, 33, 37, 6, 10, 0x4b7783);
    m.jewel(s * 53, 33, 39, 4, 7, 0x89cfdf);
  }
  /** 求拱券在同一石縫的內外緣座標。 */
  const arc = (angle: number, r: number, depth: number): Point => [
    Math.cos(angle) * r,
    62 + Math.sin(angle) * r,
    depth,
  ];
  for (let i = 0; i < 13; i++) {
    const a = (i * Math.PI) / 13 + 0.004,
      b = ((i + 1) * Math.PI) / 13 - 0.004;
    m.face(0x182544, 1, [0, 62, 6], arc(a - 0.005, 42, 6), arc(b + 0.005, 42, 6));
    const color = stones[(i * 3 + 1) % 4]!;
    const r = i === 6 ? 67 : 62 + (i % 2);
    const front = i === 6 ? 31 : 25 + (i % 3);
    m.face(color, 1, arc(a, 41, front), arc(b, 41, front), arc(b, r - 3, front), arc(a, r - 3, front));
    m.face(color, 0.47, arc(a, 40, -20), arc(b, 40, -20), arc(b, 41, front), arc(a, 41, front));
    m.face(color, 1.3, arc(a, r - 3, front), arc(b, r - 3, front), arc(b, r, front - 4), arc(a, r, front - 4));
    m.face(
      color,
      0.8 - 0.26 * Math.cos(a),
      arc(a, r, front - 4),
      arc(b, r, front - 4),
      arc(b, r, -20),
      arc(a, r, -20),
    );
    for (const [radius, tint] of [
      [37, BRONZE],
      [39, GOLD],
      [42, HONEY],
    ] as const) {
      m.face(
        tint,
        1,
        arc(a, radius, front + 1),
        arc(b, radius, front + 1),
        arc(b, radius + 3, front + 1),
        arc(a, radius + 3, front + 1),
      );
    }
    // 填滿石縫的背襯，保留正面可見的暗線。
    m.face(
      0x574435,
      1,
      arc(a - 0.005, 40, 19),
      arc(b + 0.005, 40, 19),
      arc(b + 0.005, 61, 19),
      arc(a - 0.005, 61, 19),
    );
  }
  crest(m, 118, 32, royal);
}

/** 以分節木柱、朱紅燈籠和上翹的瓦面構成洞穴入口。 */
function caveShrine(m: Masonry, royal: boolean): void {
  for (const s of [-1, 1]) {
    m.block(s * 49, -28, 5, 30, 44, 50, 0x606882);
    m.lathe(s * 49, 12, [
      [11, 16, 0x85869a],
      [21, 15, 0x424155],
      [25, 13, BRONZE],
      [29, 11, 0xbd4b35],
      [77, 11, 0x643131],
      [80, 13, GOLD],
      [84, 14, 0x923525],
    ]);
    m.block(s * 49, 83, 9, 32, 9, 54, 0x843826);
    m.block(s * 60, 76, 27, 5, 14, 6, 0x562d24);
    m.lathe(s * 60, 29, [
      [36, 2, GOLD],
      [48, 2, 0x55313a],
      [52, 7, 0xcf352a],
      [60, 10, 0xff9334],
      [68, 10, 0xe84e29],
      [75, 6, 0x743222],
      [78, 6, HONEY],
    ]);
  }
  m.block(0, 87, 4, 126, 12, 43, 0x913724);
  m.block(0, 90, 26, 118, 4, 4, GOLD);
  // 每列瓦溝沿簷角逐漸抬高。屋脊和前後坡皆封口，容許旋轉視角。
  for (const side of [-1, 1]) {
    for (let i = -9; i < 9; i++) {
      /** 簷口兩端抬高，近邊瓦片比屋脊寬。 */
      const roof = (t: number, edge: boolean, dy: number): Point => {
        const u = t / 9;
        return [u * (edge ? 71 : 56), (edge ? 94 : 124) + u ** 4 * (edge ? 17 : 8) + dy, 4 + (edge ? 35 : 0) * side];
      };
      m.face(0x3a2941, 0.78, roof(i, true, -6), roof(i + 1, true, -6), roof(i + 1, true, 0), roof(i, true, 0));
      m.face(GOLD, 0.94, roof(i, true, -3), roof(i + 1, true, -3), roof(i + 1, true, -1), roof(i, true, -1));
      m.face(0x30445e, 1, roof(i, false, 0), roof(i + 1, false, 0), roof(i + 1, true, 0), roof(i, true, 0));
      m.face(0x738497, 1, roof(i, false, 2), roof(i + 0.29, false, 1), roof(i + 0.29, true, 1), roof(i, true, 2));
    }
  }
  m.block(0, 123, 4, 118, 6, 9, 0x82756a);
  for (const s of [-1, 1]) m.jewel(s * 57, 132, 4, 6, 10, GOLD);
  crest(m, 96, 41, royal);
}

/** 木門沿拱口收頭，兩面門板各有一副銅箍與把手。 */
function shutters(m: Masonry, cave: boolean): void {
  for (let i = -4; i < 4; i++) {
    const x = (i + 0.5) * 10;
    const h = cave ? 90 : 62 + Math.sqrt(42 * 42 - x * x);
    const color = cave ? [0x884330, 0xa25436] : [0xad683c, 0x8f502d];
    m.block(x, 1, 13, 9.6, h, 9, color[Math.abs(i) % 2]!, 1);
    m.block(x - 3, 6, 17.7, 1, h - 10, 1, 0xdd9356, 0);
  }
  for (const s of [-1, 1]) {
    for (const y of [20, 65]) {
      m.block(s * 24, y, 19, 31, 6, 4, 0x483333, 1);
      m.jewel(s * 13, y + 3, 22, 3, 3, GOLD);
      m.jewel(s * 33, y + 3, 22, 3, 3, GOLD);
    }
    m.jewel(s * 9, 44, 19, 6.5, 10, BRONZE);
    m.jewel(s * 9, 44, 22, 4.5, 6, GOLD);
  }
}

/** 南側用矮路標和下行踏步標出來路。中央不立高門，前景不會遮住玩家。 */
function arrival(m: Masonry, cave: boolean): void {
  const stone = cave ? 0x8586a0 : 0xd2bd94;
  for (let i = 0; i < 6; i++) {
    const base = i < 2 ? 2 : 2 - (i - 1) * 6;
    const z = -26 + i * 13;
    const w = 85 - i * 3;
    m.block(0, base - 12, z, w, 12, 14, i % 2 ? (cave ? 0x63667e : 0xb09b78) : stone, 1.5);
    for (const s of [-1, 1]) m.block(s * (w / 2 + 5), base - 13, z, 10, 19, 14, stone, 2);
  }
  for (const s of [-1, 1]) {
    m.block(s * 52, -28, -10, 26, 39, 31, stone);
    m.lathe(s * 52, -11, [
      [10, 17, 0x54505b],
      [15, 15, stone],
      [36, 12, BRONZE],
      [40, 16, GOLD],
      [44, 15, stone],
    ]);
    if (cave) {
      m.lathe(s * 52, -11, [
        [44, 8, 0xe97330],
        [58, 9, 0xffc44b],
        [60, 15, 0x373b54],
        [64, 14, 0x636784],
        [73, 4, GOLD],
        [78, 0, GOLD],
      ]);
    } else {
      m.lathe(
        s * 52,
        -11,
        [
          [43, 8, 0x14689b],
          [53, 11, 0x50c5ff],
          [71, 0, 0xabeaff],
        ],
        6,
      );
    }
  }
}

/** 固定門框與來路只建一次。封門的木扉另分一批，清房後不再顯示。 */
export function roomGateModels(layout: DungeonLayout): { frame: THREE.Mesh; doors: THREE.Mesh } {
  const frame = new Masonry(),
    doors = new Masonry();
  const { rows, tileSize } = layout;
  const cave = layout.theme === 'cave';
  const royal = rows[0]!.split('D').length === 2;
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== 'D' && row[i] !== 'E') continue;
      const x = (i - (row.length - 1) / 2) * tileSize,
        z = (j - (rows.length - 1) / 2) * tileSize;
      frame.at(x, z);
      if (row[i] === 'E') {
        arrival(frame, cave);
        continue;
      }
      frame.block(0, -18, 11, 102, 24, 56, cave ? 0x767796 : 0xaa997f);
      frame.block(0, 0, 34, 85, 4, 14, cave ? 0x939ab3 : 0xd8c7ab);
      frame.block(0, 0, 1, 83, 76, 14, 0x17162b);
      if (cave) caveShrine(frame, royal);
      else fieldArch(frame, royal);
      doors.at(x, z);
      shutters(doors, cave);
    }
  });
  return { frame: frame.finish('room-gate-frames'), doors: doors.finish('room-gate-doors') };
}
