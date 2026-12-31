import type { Mesh } from 'three';
import type { BattleState } from '@game/presentation';
import { Masonry } from './room-gates';

/** 攤位及靶子使用本房格圖，模型只依房間原點定位，不跟隨角色。 */
type Room = NonNullable<BattleState['roomCombat']>;
/** 地毯刺繡、靶面與木紋共用房內局部座標。 */
type Point = readonly [number, number, number];

const GOLD = 0xd49a42;
const HONEY = 0xffdf8e;
const WALNUT = 0x62391f;
const OAK = 0xa96335;
const INK = 0x35201f;

/** 鋪設水平的色塊。低於角色腳底陰影的薄層不用建立側面。 */
function patch(m: Masonry, x: number, z: number, y: number, w: number, d: number, color: number): void {
  const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2;
  m.face(color, 1, [a, y, c], [b, y, c], [b, y, e], [a, y, e]);
}

/** 沿木板邊緣交錯排縫。所有鋪面高度介於地面與離地 0.5 的拾取物陰影之間。 */
function boards(m: Masonry, width: number, depth: number, cave: boolean): void {
  const tones = cave ? [0x805848, 0x855d4c, 0x916751, 0x815c4d] : [0xae754a, 0xaa6e41, 0xb47d4d, 0xb17a49];
  patch(m, 0, 0, .4, width, depth, WALNUT);
  const rows = Math.round(depth / 24);
  const strip = depth / rows;
  for (let j = 0; j < rows; j++) {
    const z = (j + .5) * strip - depth / 2;
    let start = -width / 2;
    for (let i = 0; start < width / 2; i++) {
      const seed = (j * 73 + i * 31 + j * i * 7) % 103;
      const size = Math.min(width / 2 - start, i === 0 ? 46 + seed : 122 + seed / 2);
      const x = start + size / 2;
      if (size > 4) {
        patch(m, x, z, .42, size - 1.5, strip - 1.4, tones[seed % tones.length]!);
        patch(m, x, z - strip / 2 + 1.6, .44, size - 3, 1.4, cave ? 0x9f7761 : 0xc89062);
        if (size > 30) {
          const line = z + seed % 9 - 3;
          m.face(WALNUT, 1.6, [start + 5, .44, line], [x, .44, line + 1.5], [x + size * .34, .44, line - 1]);
          patch(m, start + 5, z + 6, .44, 2, 2, WALNUT);
        }
      }
      start += size;
    }
  }
}

/** 編織深淺兩色的菱形紋飾。 */
function lozenge(m: Masonry, x: number, z: number, y: number, w: number, d: number, color: number): void {
  const a: Point = [x - w, y, z], b: Point = [x + w, y, z];
  m.face(color, 1.1, a, [x, y, z - d], b);
  m.face(color, .78, a, [x, y, z + d], b);
}

/** 以金線框住攤位，南北保留木地板作為入口與通往各門的橫向通道。 */
function carpet(m: Masonry): void {
  patch(m, 0, 0, .45, 394, 406, 0x592328);
  patch(m, 0, 0, .46, 390, 402, 0x912c3e);
  patch(m, 0, 0, .47, 346, 358, 0x7c2234);
  for (const sign of [-1, 1]) {
    for (const edge of [176, 191]) {
      patch(m, sign * edge, 0, .48, 3, 2 * (edge + 6), GOLD);
      patch(m, 0, sign * (edge + 6), .48, 2 * edge, 3, GOLD);
    }
    for (let i = -6; i <= 6; i++) {
      lozenge(m, sign * 184, i * 28, .48, 5, 9, HONEY);
      lozenge(m, i * 27, sign * 190, .48, 9, 5, HONEY);
    }
    for (let i = -23; i <= 23; i++) patch(m, i * 8, sign * 207, .46, 4, 9, GOLD);
    for (let i = -2; i <= 2; i++) {
      const z = sign * (150 - Math.abs(i) * 10);
      lozenge(m, i * 19, z, .48, 8, 16 - Math.abs(i) * 3, i === 0 ? GOLD : 0xc37145);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const radius = i % 2 ? 36 : 58;
    const tip: Point = [Math.sin(a) * radius, .48, Math.cos(a) * radius];
    for (const s of [-1, 1]) {
      m.face(0xc26447, s < 0 ? .86 : .66, tip, [0, .48, 0],
        [Math.sin(a + s * Math.PI / 8) * 18, .48, Math.cos(a + s * Math.PI / 8) * 18]);
    }
  }
  lozenge(m, 0, 0, .49, 11, 14, GOLD);
}

/** 台面中央為商品投影的基準。桌巾只垂在南側，避免遮住前後排商品。 */
function counter(m: Masonry): void {
  patch(m, 1, 3, .56, 82, 49, 0x521e2b);
  m.block(0, .6, 0, 76, 4, 42, INK, 1);
  m.block(0, 4, 0, 71, 12, 39, OAK, 1);
  for (const side of [-1, 1]) {
    m.block(side * 34, 2, 0, 6, 15, 42, WALNUT, 1);
    m.block(side * 34, 4, 20, 5, 4, 4, GOLD, 1);
    m.block(side * 34, 13, 20, 5, 4, 4, GOLD, 1);
  }
  m.block(0, 15, 0, 80, 6, 45, 0xce8650, 1.8);
  m.block(0, 16, 22, 77, 1.6, 2, GOLD, .3);
  patch(m, 0, 1, 21.1, 46, 44, 0x235890);
  patch(m, 0, 1, 21.2, 33, 44, 0x306aaa);
  for (const side of [-1, 1]) {
    patch(m, side * 19, 1, 21.3, 2.3, 44, HONEY);
    m.block(side * 19, 10, 23.8, 2.2, 11, 1, GOLD, .2);
  }
  m.face(0x204177, 1, [-23, 21.1, 23], [23, 21.1, 23], [23, 10, 23], [-23, 10, 23]);
  m.face(0x204177, 1, [-23, 10, 23], [23, 10, 23], [0, 3, 23]);
  m.jewel(0, 12, 23.7, 5, 6, GOLD);
}

/** 以草束、木樁與手繪同心圓呈現試打點。靶心略向上傾，俯視時仍能讀清各環。 */
function scarecrow(m: Masonry): void {
  m.lathe(0, 0, [[.5, 26, 0x583921], [5, 26, 0xac7843], [10, 22, 0x84502d]]);
  m.block(0, 8, 0, 11, 77, 12, WALNUT);
  m.block(0, 56, 0, 81, 9, 10, OAK);
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      const y = 60 + i * 1.6;
      m.face(i % 2 ? 0xe9ae42 : 0xffdc76, 1, [side * 28, y + 2, 6], [side * 28, y - 2, 6],
        [side * (41 + (i * i) % 7), y + i * 1.6 - 3, 7]);
    }
    m.block(side * 31, 51, 0, 5, 17, 15, 0xab3329, 1);
  }
  m.lathe(0, 0, [[25, 18, 0xbc8035], [58, 19, 0xe5a940], [68, 12, 0x922b27],
    [72, 12, 0xeac276], [78, 15, 0xf7d982], [89, 14, 0xe1b752], [94, 10, 0xbd8038]], 10);
  for (const side of [-1, 1]) m.block(side * 5, 78, 13, 3, 6, 3, INK, .6);
  m.lathe(0, 0, [[86, 23, 0xba7436], [89, 25, 0xf7c96a], [92, 15, 0x9c3927],
    [96, 15, 0xdba243], [103, 11, 0xffda70], [106, 4, 0xfad879]], 12);
  const colors = [0xbc2226, 0xffedc4, 0xc62a2a, 0xffedc4, 0x633720];
  /** 各環共用同一平面與分段，避免相鄰色帶閃爍。 */
  const point = (r: number, n: number): Point => {
    const a = n * Math.PI / 10;
    return [r * Math.cos(a), 48 + r * Math.sin(a) * .8, 30 - r * Math.sin(a) * .6];
  };
  for (let i = 0; i < 20; i++) {
    for (let band = 0; band < colors.length; band++) {
      const r = band * 5, outer = band === 4 ? 23 : r + 5;
      m.face(colors[band]!, 1, point(r, i), point(outer, i), point(outer, i + 1),
        band ? point(r, i + 1) : undefined);
    }
  }
}

/** 小桶放在商人外側，金屬鐵砧放在鐵匠近側，避開角色立繪和門前道路。 */
function workshops(m: Masonry): void {
  m.lathe(0, 0, [[.5, 20, WALNUT], [5, 22, 0x353543], [9, 23, 0xb16f38],
    [29, 23, 0x3e3e4b], [33, 22, 0xae713e], [38, 20, 0x77411e]], 10);
  m.lathe(0, 0, [[38, 16, 0xe5a336], [40, 15, 0xd89840]], 10);
  for (const [x, z] of [[-7, 5], [8, 0], [0, -6]] as const) m.lathe(x, z, [[40, 6, GOLD], [43, 5, HONEY]], 8);
  m.at(300, 142);
  m.block(0, .5, 0, 42, 6, 29, 0x333347);
  m.block(0, 6, 0, 25, 16, 19, 0x515267);
  m.block(4, 21, 0, 45, 12, 23, 0x79829a);
  m.face(0x969eb3, 1, [-19, 33, -11], [-19, 33, 11], [-41, 32, 0]);
  m.face(0x4e5266, 1, [-19, 21, 11], [-19, 33, 11], [-41, 32, 0]);
}

/** 依商店投影建立單一網格，位置相對房間中心。材質及幾何由掛載者在離房時釋放。 */
export function roomMarket(room: Room): Mesh {
  const m = new Masonry();
  const { layout, shop } = room;
  if (!shop) throw new Error('建立商店模型需要攤位與測試靶位置。');
  const t = layout.tileSize;
  boards(m, (layout.rows[0]!.length - 2) * t, (layout.rows.length - 2) * t, layout.theme === 'cave');
  carpet(m);
  for (const [x, z] of [[-2, -1], [0, -1], [2, -1], [-1, 1], [1, 1]] as const) {
    m.at(x * t, z * t);
    counter(m);
  }
  m.at(shop.dummy.x - room.centerX, shop.dummy.y - room.centerY);
  scarecrow(m);
  m.at(-299, 40);
  workshops(m);
  return m.finish('room-market');
}
