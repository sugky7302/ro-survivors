import * as THREE from 'three';
import type { BattleState } from '@game/presentation';
import { BossWarningMaterial } from '../effects/encounters/boss-warning-material';
import { roomFloor, type DungeonLayout } from './room-floor';
import { roomGateModels } from './room-gates';
import { roomWarp } from './room-warp';
import { roomMarket } from './room-market';
import { healingPlate } from './room-healing-plate';
import { roomTrees } from './room-trees';
import { cliffHeight, roomCliffs } from './room-cliffs';

/** 房間只依地圖與清場狀態組裝，移動與剩餘敵人數不會重建幾何。 */
type Room = NonNullable<BattleState['roomCombat']>;
/** 同一種幾何的各個擺放位置、方向與顏色，集中成一次繪圖呼叫。 */
type Piece = readonly [matrix: THREE.Matrix4, color: THREE.Color];
/** 以幾何及材質分類散岩、樹木、晶簇與光暈。 */
interface Parts {
  rock: Piece[];
  trees: { x: number; y: number; z: number; seed: number }[];
  crystal: Piece[];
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

/** 在洞穴岩脊配置碎岩與礦脈，石柱固定帶有水晶。 */
function caveOutcrop(p: Parts, x: number, y: number, z: number, seed: number, pillar: boolean): void {
  const basalt = [0x616986, 0x7a86ab, 0x4f576c];
  const angle = seed * 2.39996;
  const lean = Math.sin(angle);
  for (let k = 0; k < 2 + seed % 3; k++) {
    const a = angle + k * 2.54;
    const w = 16 + (seed + k * 11) % 21;
    const h = w * (1.58 + .35 * lean);
    put(p.rock, basalt[k % 3]!, x + Math.sin(a) * 14, y - 9, z + Math.cos(a) * 13,
      w, h, .88 * w, a, lean * .32);
  }
  if (!pillar && seed % 5 > 1) return;
  const colors = [0x3d80aa, 0x65d2ef, 0x5195dd, 0xa8f9fa];
  for (let i = 0; i < 3 + seed % 3; i++) {
    const h = (i ? 20 : 47) + (seed * (i + 1)) % 19;
    const a = angle + i * 1.76;
    put(p.crystal, colors[(i + seed) % 4]!, x + Math.sin(a) * 13, y + h * .25, z + Math.cos(a) * 11,
      14 + i, h, 13 + i, a, .13 + .14 * i);
  }
  put(p.glow, 0x298fc4, x, y + 24, z + 17, 97, 92, 1);
}

/** 只為岩壁和石柱安排景物。兩側門柱留出空間，不用植被覆蓋入口。 */
function assemble(layout: DungeonLayout): Parts {
  const { rows, tileSize } = layout;
  const p: Parts = { rock: [], crystal: [], trees: [], glow: [] };
  const cave = layout.theme === 'cave';
  const height = rows.length;
  const width = rows[0]!.length;
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const ch = rows[j]![i];
      const x = (i - (width - 1) / 2) * tileSize;
      const z = (j - (height - 1) / 2) * tileSize;
      const seed = (i * 71 + j * 37 + i * j * 13) % 101;
      if (ch === '#' || ch === 'O') {
        if (/[DE]/.test(rows[j]!.slice(Math.max(0, i - 1), i + 2))) continue;
        if (ch === '#' && (seed % 3 === 0 || j === height - 1)) continue;
        // 原野的岩面與草皮由山壁貼圖呈現，僅保留原有的樹木位置。
        const pillar = ch === 'O';
        if (!cave && !pillar) continue;
        if (!cave && seed % 3 !== 0 && seed % 2 !== 0) continue;
        const u = i + Math.sin(seed * 1.44) * .17, v = j + Math.cos(seed * 3.81) * .15;
        const px = x + (u - i) * tileSize, py = cliffHeight(layout, u, v) - 4, pz = z + (v - j) * tileSize;
        if (cave) caveOutcrop(p, px, py, pz, seed, pillar);
        else p.trees.push({ x: px, y: py, z: pz, seed });
      }
    }
  }
  // 大房沿整圈山脊均勻取樣，避免樹冠三角形數隨外牆長度增加。
  if (p.trees.length > 16) {
    const stride = p.trees.length / 16;
    p.trees = Array.from({ length: 16 }, (_, i) => p.trees[Math.floor(i * stride)]!);
  }
  return p;
}

/** 試玩戰鬥場景只持有當前房型的批次網格。換房、退出和回城時釋放材質及顯示卡緩衝。 */
export class RoomDungeon {
  private readonly group = new THREE.Group();
  private layout?: DungeonLayout;
  private open = false;
  private gates?: ReturnType<typeof roomGateModels>;
  private warp?: ReturnType<typeof roomWarp>;
  private plate?: ReturnType<typeof healingPlate>;
  private openedAt = 0;
  private warning?: THREE.Mesh<THREE.CircleGeometry, BossWarningMaterial>;
  // 材質依局部座標判斷圓邊，網格和著色器共用基準半徑。世界半徑只縮放網格。
  private readonly circle = { id: 0, kind: 'circle' as const, fx: 'room', x: 0, y: 0, radius: 64, totalMs: 0, remainingMs: 0 };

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

  /** 換房才重建地形。傳送光使用畫面時鐘，符印依玩家位置變色並使用戰鬥倒數。 */
  update(room: Room, visualTimeMs = 0, reducedMotion = false, player?: Pick<BattleState['player'], 'x' | 'y'>): void {
    if (!room.layout) return;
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
      if (room.shop) this.group.add(roomMarket(room));
      if (room.plate) {
        this.plate = healingPlate(room.plate.x - room.centerX, room.plate.y - room.centerY);
        this.group.add(...this.plate.meshes);
      }
      this.gates = roomGateModels(room.layout);
      this.warp = roomWarp(room.layout);
      this.group.add(this.gates.frame, this.gates.doors, this.warp);
      this.open = false;
    }
    this.syncWarning(room, player);
    if (room.plate) this.plate?.update(room.plate);
    const open = room.cleared && room.kind !== 'boss';
    if (open && !this.open) this.openedAt = visualTimeMs;
    this.open = open;
    this.gates!.doors.visible = !open;
    const uniforms = this.warp!.material.uniforms;
    uniforms['seconds']!.value = reducedMotion ? 0 : (visualTimeMs / 1000) % 3600;
    uniforms['unlocked']!.value = open ? (reducedMotion ? 1 : Math.min(1, (visualTimeMs - this.openedAt) / 260)) : 0;
  }

  /** 同房共用一個貼地圓。預警結束時隱藏，換房或離場時隨地形釋放。 */
  private syncWarning(room: Room, player?: Pick<BattleState['player'], 'x' | 'y'>): void {
    const area = room.warning;
    if (!area || area.remainingMs <= 0 || room.cleared) {
      if (this.warning) this.warning.visible = false;
      return;
    }
    if (!this.warning) {
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(this.circle.radius, 64), new BossWarningMaterial());
      mesh.name = 'room-warning';
      mesh.rotation.x = -Math.PI / 2;
      // 先繪製地板，再繪製預警，最後由第 2 層以上的怪物與角色精靈遮擋。
      mesh.renderOrder = 1;
      mesh.material.depthTest = true;
      mesh.material.forceSinglePass = true;
      this.group.add(mesh);
      this.warning = mesh;
    }
    const mesh = this.warning;
    mesh.visible = true;
    mesh.position.set(area.x - room.centerX, 1.5, area.y - room.centerY);
    mesh.scale.setScalar(area.radius / this.circle.radius);
    this.circle.totalMs = area.durationMs;
    this.circle.remainingMs = area.remainingMs;
    mesh.material.update(this.circle);
    if (room.layout.theme === 'cave') {
      const inside = player && Math.hypot(player.x - area.x, player.y - area.y) <= area.radius;
      mesh.material.color.setHex(inside ? 0x5ff391 : 0x3aabff);
    }
  }

  /** 同材質的零件共用幾何與一次繪製。 */
  private mount(parts: Parts): void {
    if (parts.rock.length) this.batch(parts.rock, new THREE.IcosahedronGeometry(.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }));
    if (parts.trees.length) this.group.add(roomTrees(parts.trees));
    this.batch(parts.crystal, new THREE.OctahedronGeometry(.5), new THREE.MeshLambertMaterial({ flatShading: true, emissive: 0x103952 }));
    if (parts.glow.length) this.batch(parts.glow, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
      map: lightMap(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
  }

  /** 釋放指定範圍內各批次自有的幾何、材質及光暈，保留山壁借用的地圖圖集。 */
  private clear(): void {
    this.gates = undefined;
    this.warp = undefined;
    this.plate = undefined;
    this.warning = undefined;
    for (const mesh of this.group.children.slice()) {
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
