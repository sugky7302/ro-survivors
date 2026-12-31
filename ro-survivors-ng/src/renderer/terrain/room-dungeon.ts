import * as THREE from 'three';
import type { BattleState } from '@game/presentation';
import { roomFloor, type DungeonLayout } from './room-floor';

/** 房間只依地圖與清場狀態組裝，移動與剩餘敵人數不會重建幾何。 */
type Room = NonNullable<BattleState['roomCombat']>;
/** 同一種幾何的各個擺放位置、方向與顏色，集中成一次繪圖呼叫。 */
type Piece = readonly [matrix: THREE.Matrix4, color: THREE.Color];
/** 共用方磚、石材、葉冠、晶簇與自發光的建築零件。 */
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

/** 用錯縫石磚組合相連的牆段，垂直牆與轉角共用同一座標網格。 */
function wall(p: Parts, x: number, z: number, vertical: boolean, near: boolean, cave: boolean, variation: number): void {
  const y = near ? 30 : 61;
  const colors = cave ? [0x555573, 0x494c67, 0x535e79, 0x646481] : [0x998b83, 0xb3a28e, 0xa29484, 0xb7a797];
  const axis = vertical ? Math.PI / 2 : 0;
  put(p.stone, cave ? 0x262c40 : 0x534d54, x, y / 2 - 16, z, 64, y + 28, 64);
  put(p.stone, cave ? 0x222436 : 0x383944, x, -38, z, 60, 34 + 7 * (variation % 3), 60);
  for (let row = 0; row < (near ? 2 : 4); row++) {
    const size = row % 2 ? 41 : 23;
    for (const sign of [-1, 1]) {
      const center = sign < 0 ? size / 2 - 32 : size / 2;
      put(p.stone, colors[(variation + row + sign + 4) % 4]!,
        x + (vertical ? 0 : center), 7.5 + 15 * row, z + (vertical ? center : 0),
        (sign < 0 ? size : 64 - size) - 1, 13.8, 66, axis);
    }
  }
  put(p.stone, cave ? 0x393b55 : 0x71675d, x, y, z, 69, 5, 69);
  put(p.stone, cave ? 0x81829b : 0xd3c7ab, x, y + 6, z, 63, 8, 63);
  put(p.stone, cave ? 0x696c8b : 0xbcb299, x, y + 11, z, 53, 3, 53);
  if (variation % 4 === 0) {
    put(p.stone, cave ? 0x475771 : 0x697e40, x - 8, y + 12, z + 14, 37, 5, 22);
    put(p.stone, cave ? 0x526782 : 0x8ea84e, x + 8, y + 13, z + 16, 20, 6, 16);
  }
}

/** 立柱與牆角各放置短松、碎岩或晶礦，讓相同房型在兩區也能辨認。 */
function ornament(p: Parts, x: number, y: number, z: number, cave: boolean, seed: number): void {
  if (cave) {
    for (let i = -1; i <= 1; i++) {
      const h = i ? 28 + seed % 17 : 59;
      put(p.crystal, i < 0 ? 0x6686ca : i > 0 ? 0x47b4c2 : 0x90e9f5,
        x + i * 11, y + h * .39, z + i * 7, 20, h, 19, seed + i, -i * .38);
    }
    put(p.glow, 0x3692be, x, y + 18, z + 19, 110, 105, 1);
    return;
  }
  if (seed % 3 !== 1) {
    put(p.stone, 0x805134, x, y + 15, z, 12, 30, 12);
    const leaves = [0x225447, 0x347652, 0x609756, 0x96b95b];
    leaves.forEach((color, i) => {
      const w = 63 - i * 11;
      put(p.pine, color, x, y + 27 + i * 16, z, w, 44 - 2 * i, w, i + seed);
    });
  } else {
    for (let i = -1; i < 2; i++) {
      put(p.rock, i ? 0x409554 : 0x78aa4d, x + i * 17, y + 10, z + 10 * i, 38, 40, 41, i);
      put(p.rock, i ? 0xffdd8c : 0xff94be, x + i * 12, y + 25, z + 13, 9, 8, 9, i);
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

/** 建立地面、立體邊界和門。所有格子與玩法採用相同的中心座標與步長。 */
function assemble(layout: DungeonLayout, cleared: boolean): Parts {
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
      if (ch === 'D') {
        portal(p, x, z, cleared, cave);
      } else if (ch === 'E') {
        for (let n = 0; n < 4; n++) put(p.stone, cave ? 0x64708b : 0xbbaa8b, x, -3 * n, z + n * 18 - 24, 60, 7, 18);
      } else if (ch === '#') {
        const left = rows[j]![i - 1], right = rows[j]![i + 1];
        const vertical = left !== '#' && right !== '#';
        wall(p, x, z, vertical, j >= height / 2, cave, seed);
        const besideDoor = left === 'D' || right === 'D';
        if (seed % 5 === 0 && !besideDoor && j < height - 2) {
          ornament(p, x, (j < height / 2 ? 72 : 41), z, cave, seed);
        }
        if ((seed % 7 === 0 || j === 0 && (i === 1 || i === width - 2)) && !besideDoor) {
          const y = j < height / 2 ? 77 : 46;
          put(p.stone, 0x4d3851, x, y + 10, z, 21, 29, 21);
          put(p.light, 0xffd46f, x, y + 20, z, 19, 21, 19);
          put(p.stone, 0x896244, x, y + 33, z, 25, 5, 25);
          put(p.glow, 0xff9c35, x, y + 18, z + 18, 110, 118, 1);
        }
      } else if (ch === 'O') {
        put(p.stone, 0x393e54, x, 4, z, 62, 9, 62);
        put(p.stone, cave ? 0x667286 : 0xb4ab92, x, 17, z, 51, 19, 51);
        put(p.stone, cave ? 0x93a0b5 : 0xd6cbab, x, 28, z, 57, 6, 57);
        ornament(p, x, 31, z, cave, seed);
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

  /** 將房間掛在既有場景上，生命週期由 BattleViewport 管理。 */
  constructor(scene: THREE.Scene) {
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

  /** 套用佈局與門狀態。清房後方顯示亮起的出口。 */
  update(room: Room): void {
    if (!room.layout || (this.layout === room.layout && this.open === room.cleared)) return;
    this.clear();
    this.layout = room.layout;
    this.open = room.cleared;
    this.group.position.set(room.centerX, 0, room.centerY);
    const size = room.layout.tileSize;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(size * room.layout.rows[0]!.length, size * room.layout.rows.length),
      new THREE.MeshBasicMaterial({ map: roomFloor(room.layout), alphaTest: 0.5 }),
    );
    ground.rotation.x = -Math.PI / 2;
    this.group.add(ground);
    const parts = assemble(room.layout, room.cleared && room.kind !== 'boss');
    this.batch(parts.stone, new THREE.BoxGeometry(), new THREE.MeshLambertMaterial());
    this.batch(parts.rock, new THREE.IcosahedronGeometry(.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }));
    this.batch(parts.pine, new THREE.ConeGeometry(.5, 1, 7), new THREE.MeshLambertMaterial({ flatShading: true }));
    this.batch(parts.crystal, new THREE.OctahedronGeometry(.5), new THREE.MeshLambertMaterial({ flatShading: true, emissive: 0x103952 }));
    this.batch(parts.light, new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    if (parts.glow.length) this.batch(parts.glow, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
      map: lightMap(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
  }

  /** 釋放每個批次自有的幾何、材質與紋理。 */
  private clear(): void {
    for (const mesh of this.group.children) {
      if (!(mesh instanceof THREE.Mesh)) continue;
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      mesh.material.dispose();
    }
    this.group.clear();
  }

  /** 解除場景掛載，重複呼叫也安全。 */
  dispose(): void {
    this.clear();
    this.group.removeFromParent();
    this.layout = undefined;
  }
}
