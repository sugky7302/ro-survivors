import * as THREE from 'three';
import type { BattleState } from '@game/presentation';
import { roomFloor, type DungeonLayout } from './room-floor';
import { cliffHeight, roomCliffs } from './room-cliffs';

/** 房間只依地圖與清場狀態組裝，移動與剩餘敵人數不會重建幾何。 */
type Room = NonNullable<BattleState['roomCombat']>;
/** 同一種幾何的各個擺放位置、方向與顏色，集中成一次繪圖呼叫。 */
type Piece = readonly [matrix: THREE.Matrix4, color: THREE.Color];
/** 以幾何及材質分類門框、散岩、葉冠、晶簇與光暈。 */
interface Parts {
  stone: Piece[];
  rock: Piece[];
  pine: Piece[];
  crystal: Piece[];
  light: Piece[];
  glow: Piece[];
}

/** 建立不使用燈光運算的局部柔光，黑色邊緣以加法混色消失。 */
function lightMap(): THREE.DataTexture {
  const bytes = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const power = Math.max(0, 1 - Math.hypot(x - 31.5, y - 31.5) / 32);
      bytes.set([255, 255, 255, Math.round(230 * power ** 2)], (y * 64 + x) * 4);
    }
  }
  const map = new THREE.DataTexture(bytes, 64, 64);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** 各模組以中心定位。所有顏色為 sRGB，材質只在批次完成後建立。 */
function put(parts: Piece[], color: number, x: number, y: number, z: number,
  w: number, h: number, d: number, yaw = 0, tilt = 0): void {
  parts.push([new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt)),
    new THREE.Vector3(w, h, d),
  ), new THREE.Color(color)]);
}

/** 在山脊配置不等高的碎岩、低矮植被與礦脈，不改變可走區。 */
function outcrop(p: Parts, x: number, y: number, z: number, cave: boolean, seed: number, pillar: boolean): void {
  const basalt = cave ? [0x616986, 0x7a86ab, 0x4f576c] : [0x77796c, 0x918c79, 0x898775];
  const angle = seed * 2.39996;
  const lean = Math.sin(angle);
  for (let k = 0; k < 2 + seed % 3; k++) {
    const a = angle + k * 2.54;
    const w = 16 + (seed + k * 11) % 21;
    const h = cave ? w * (1.58 + .35 * lean) : w * .83;
    put(p.rock, basalt[k % 3]!, x + Math.sin(a) * 14, y - 9, z + Math.cos(a) * 13,
      w, h, .88 * w, a, lean * .32);
  }
  if (!pillar && seed % 5 > 1) return;
  if (cave) {
    const colors = [0x3d80aa, 0x65d2ef, 0x5195dd, 0xa8f9fa];
    for (let i = 0; i < 3 + seed % 3; i++) {
      const h = (i ? 20 : 47) + (seed * (i + 1)) % 19;
      const a = angle + i * 1.76;
      put(p.crystal, colors[(i + seed) % 4]!, x + Math.sin(a) * 13, y + h * .25, z + Math.cos(a) * 11,
        14 + i, h, 13 + i, a, .13 + .14 * i);
    }
    put(p.glow, 0x298fc4, x, y + 24, z + 17, 97, 92, 1);
  } else if (seed % 3 === 0 || pillar && seed % 2 === 0) {
    const size = .66 + (seed % 37) * .011;
    put(p.rock, 0x624530, x, y + 7, z, 14, 55, 16, angle);
    const leaves = [0x24533a, 0x3d7240, 0x639340, 0x97b64d];
    leaves.forEach((color, i) => {
      const w = (65 - i * 11) * size;
      put(p.pine, color, x + lean * i, y + (21 + i * 16) * size, z, w, (43 - 2 * i) * size, w, angle + i, -.06 * lean);
    });
  } else {
    for (let i = 0; i < 5; i++) {
      const a = angle + i * 2.2;
      const w = 21 + (seed * (i + 1)) % 19;
      put(p.rock, [0x517732, 0x397447, 0x75a844][i % 3]!,
        x + Math.sin(a) * 14, y + 7, z + Math.cos(a) * 12, w, w * .83, w, a, .2);
      if (i % 2 === 0) put(p.rock, i ? 0xffdf81 : 0xffadd5,
        x + Math.sin(a) * 15, y + w * .44 + 6, z + Math.cos(a) * 16, 7, 7, 8, a);
    }
  }
}

/** 各門洞保留深色內壁。清房後同時點亮門楣、兩側銘文和前方石階。 */
function portal(p: Parts, x: number, z: number, open: boolean, cave: boolean): void {
  const tint = open ? 0x41ceff : 0x626888;
  const edge = open ? 0xd5faff : 0xae9e82;
  const frame = cave ? 0x676b91 : 0xb6a38a;
  put(p.stone, 0x232a47, x, 55, z, 101, 116, 39);
  put(p.light, open ? 0x153897 : 0x2f3550, x, 55, z + 21, 79, 108, 3);
  if (!open) {
    for (let i = -3; i <= 3; i++) put(p.stone, 0x544649, x + i * 11, 50, z + 24, 8, 101, 5);
    for (const y of [22, 73]) put(p.stone, 0x353943, x, y, z + 28, 78, 7, 6);
  }
  for (const sign of [-1, 1]) {
    const side = x + 47 * sign;
    for (let i = 0; i < 5; i++) put(p.stone, frame, side, 11 + 22 * i, z + 4, 22, 21, 48);
    for (const y of [5, 98, 108]) put(p.stone, 0x50516a, side, y, z + 4, 29, 8, 52);
    put(p.light, tint, x + sign * 37, 54, z + 31, 8, 108, 6);
    put(p.light, edge, x + sign * 35, 54, z + 34, 2.5, 108, 2);
    put(p.crystal, edge, side, 123, z + 5, 15, 32, 15);
    if (open) put(p.glow, tint, x + sign * 35, 57, z + 40, 92, 187, 1);
  }
  put(p.stone, frame, x, 115, z + 4, 116, 13, 53);
  put(p.stone, 0x373b5c, x, 124, z + 4, 124, 6, 57);
  put(p.light, tint, x, 107, z + 31, 79, 9, 7);
  put(p.light, edge, x, 103, z + 35, 72, 3, 2);
  put(p.light, edge, x, 120, z + 34, 15, 15, 6, 0, Math.PI * .25);
  put(p.stone, frame, x, 1, z + 22, 115, 5, 33);
  if (open) {
    put(p.light, tint, x, 5, z + 19, 77, 3, 37);
    put(p.glow, 0x46d8ff, x, 42, z + 52, 155, 138, 1);
  }
}

/** 靜態景物與會開合的出口分批組裝。兩者都用玩法格心對齊地面。 */
function assemble(layout: DungeonLayout, exits?: { open: boolean }): Parts {
  const { rows, tileSize } = layout;
  const p: Parts = { stone: [], rock: [], crystal: [], pine: [], light: [], glow: [] };
  const cave = layout.theme === 'cave';
  const height = rows.length;
  const width = rows[0]!.length;
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const ch = rows[j]![i];
      const x = (i - (width - 1) / 2) * tileSize;
      const z = (j - (height - 1) / 2) * tileSize;
      const seed = (i * 71 + j * 37 + i * j * 13) % 101;
      if (exits) {
        if (ch === 'D') portal(p, x, z, exits.open, cave);
      } else if (ch === 'E') {
        const steps = cave ? [0x96a1bd, 0x727e98, 0x646e88, 0x4e576e] : [0xc4bca6, 0xac9a83, 0x897d69, 0x6c6254];
        steps.forEach((color, n) => {
          put(p.stone, color, x, -4 * n - 3, z + n * 17 - 24, 74 - n * 2, 8, 18);
        });
      } else if (ch === '#' || ch === 'O') {
        if (rows[j]![i - 1] === 'D' || rows[j]![i + 1] === 'D') continue;
        if (ch === '#' && (seed % 3 === 0 || j === height - 1)) continue;
        const u = i + Math.sin(seed * 1.44) * .17, v = j + Math.cos(seed * 3.81) * .15;
        outcrop(p, x + (u - i) * tileSize, cliffHeight(layout, u, v) - 4,
          z + (v - j) * tileSize, cave, seed, ch === 'O');
      }
    }
  }
  return p;
}

/** 試玩戰鬥場景只持有當前房型的批次網格。換房、退出和回城時釋放材質及顯示卡緩衝。 */
export class RoomDungeon {
  private readonly group = new THREE.Group();
  private layout?: DungeonLayout;
  private open = false;
  private staticCount = 0;

  /** 掛載房間並借用地圖圖集。生命週期由 BattleViewport 管理，離場不釋放原地圖貼圖。 */
  constructor(scene: THREE.Scene, private readonly atlas?: THREE.Texture) {
    scene.add(this.group);
  }

  /** 將外觀一致的零件合成單一批次，不在逐幀迴圈建立個別場景物件。 */
  private batch(parts: Piece[], geometry: THREE.BufferGeometry, material: THREE.Material): void {
    if (!parts.length) {
      geometry.dispose();
      material.dispose();
      return;
    }
    const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
    parts.forEach(([m, color], i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color);
    });
    this.group.add(mesh);
  }

  /** 只在換房時重建地表與山壁。清房僅替換出口，避免重新取樣整張地圖。 */
  update(room: Room): void {
    if (!room.layout || (this.layout === room.layout && this.open === room.cleared)) return;
    if (this.layout !== room.layout) {
      this.clear();
      this.layout = room.layout;
      this.group.position.set(room.centerX, 0, room.centerY);
      const size = room.layout.tileSize;
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(size * room.layout.rows[0]!.length, size * room.layout.rows.length),
        new THREE.MeshBasicMaterial({ map: roomFloor(room.layout), alphaTest: 0.5 }),
      );
      ground.rotation.x = -Math.PI / 2;
      this.group.add(ground, roomCliffs(room.layout, this.atlas));
      this.mount(assemble(room.layout));
      this.staticCount = this.group.children.length;
    } else {
      this.clear(this.staticCount);
    }
    this.open = room.cleared;
    this.mount(assemble(room.layout, { open: room.cleared && room.kind !== 'boss' }));
  }

  /** 同材質的零件共用幾何與一次繪製。 */
  private mount(parts: Parts): void {
    this.batch(parts.stone, new THREE.BoxGeometry(), new THREE.MeshLambertMaterial());
    this.batch(parts.rock, new THREE.IcosahedronGeometry(.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }));
    this.batch(parts.pine, new THREE.ConeGeometry(.5, 1, 7), new THREE.MeshLambertMaterial({ flatShading: true }));
    this.batch(parts.crystal, new THREE.OctahedronGeometry(.5), new THREE.MeshLambertMaterial({ flatShading: true, emissive: 0x103952 }));
    this.batch(parts.light, new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    if (parts.glow.length) this.batch(parts.glow, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
      map: lightMap(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
  }

  /** 釋放指定範圍內各批次自有的幾何、材質及光暈，保留山壁借用的地圖圖集。 */
  private clear(start = 0): void {
    for (const mesh of this.group.children.slice(start)) {
      if (!(mesh instanceof THREE.Mesh)) continue;
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      mesh.material.dispose();
      mesh.removeFromParent();
    }
  }

  /** 解除場景掛載，重複呼叫也安全。 */
  dispose(): void {
    this.clear();
    this.group.removeFromParent();
    this.layout = undefined;
  }
}
