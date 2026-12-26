import * as THREE from 'three';
import { MONSTER_HIT_COLOR } from '../effects/hit-feedback/battle-hit-sparks';

// WebGL 2 至少提供 16 個片段貼圖單位。保留一半給渲染器與其他圖層。
const TEXTURES_PER_DRAW = 8;

const SpriteKind = {
  Monster: 'monster',
  Number: 'number',
} as const;

/** 怪物要做地形深度測試。浮字沿用不做深度測試的相機平面。 */
type SpriteKind = (typeof SpriteKind)[keyof typeof SpriteKind];

/** 由原本的精靈維護動畫、材質及位置。批次只讀取繪製資料。 */
interface SpriteSource {
  readonly kind: SpriteKind;
  readonly object: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | THREE.Sprite;
  readonly flash?: { readonly value: number };
  readonly transform?: MonsterTransform;
}

/** 只在根層怪物的朝向或比例改變時重算基底。 */
class MonsterTransform {
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private initialized = false;

  /** 同步局部矩陣。平移不會改變基底，可以直接填入矩陣。 */
  sync(object: THREE.Object3D): void {
    if (!this.initialized || !this.quaternion.equals(object.quaternion) || !this.scale.equals(object.scale)) {
      this.initialized = true;
      this.quaternion.copy(object.quaternion);
      this.scale.copy(object.scale);
      object.updateMatrix();
      return;
    }
    const { x, y, z } = object.position;
    const matrix = object.matrix.elements;
    if (matrix[12] !== x || matrix[13] !== y || matrix[14] !== z) {
      matrix[12] = x;
      matrix[13] = y;
      matrix[14] = z;
    }
  }
}

/** Three.js 用於透明圖層的深度與同深度順序。 */
interface DrawPosition {
  readonly id: number;
  z: number;
}

/** 同一個排序項目是批次精靈，或不能被跨越的既有透明物件。 */
interface DrawEntry extends DrawPosition {
  readonly order: number;
  readonly source?: SpriteSource;
}

/** 傳給 Three.js 透明排序回呼的欄位。 */
interface TransparentItem extends DrawPosition {
  readonly object: THREE.Object3D;
  readonly groupOrder: number;
  readonly renderOrder: number;
}

const SAMPLE_TEXTURE = Array.from({ length: TEXTURES_PER_DRAW - 1 }, (_, i) =>
  'if (vTexture < ' + (i + 0.5) + ') return texture2D(atlases[' + i + '], vUv);',
).join('\n');

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 spriteOrigin;
  attribute vec3 spriteRight;
  attribute vec3 spriteUp;
  attribute vec4 spriteBounds;
  attribute vec4 spriteUv;
  attribute vec4 spriteTint;
  attribute vec2 spriteEffect;
  varying vec2 vUv;
  varying vec4 vTint;
  varying float vTexture;
  varying float vFlash;

  void main() {
    vec2 local = mix(spriteBounds.xy, spriteBounds.zw, position.xy);
    vUv = mix(spriteUv.xy, spriteUv.zw, position.xy);
    vTint = spriteTint;
    vTexture = spriteEffect.x;
    vFlash = spriteEffect.y;
    #ifdef NUMBER_SPRITE
      vec4 viewPosition = viewMatrix * vec4(spriteOrigin, 1.0);
      viewPosition.xy += local;
      gl_Position = projectionMatrix * viewPosition;
    #else
      vec3 world = spriteOrigin + spriteRight * local.x + spriteUp * local.y;
      gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    #endif
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D atlases[${TEXTURES_PER_DRAW}];
  varying vec2 vUv;
  varying vec4 vTint;
  varying float vTexture;
  varying float vFlash;

  ${MONSTER_HIT_COLOR}

  vec4 sampleAtlas() {
    ${SAMPLE_TEXTURE}
    return texture2D(atlases[${TEXTURES_PER_DRAW - 1}], vUv);
  }

  void main() {
    vec4 color = sampleAtlas() * vTint;
    #ifdef NUMBER_SPRITE
      gl_FragColor = color;
      #include <colorspace_fragment>
    #else
      color.rgb = monsterHitColor(color, vFlash);
      if (color.a < 0.05) discard;
      gl_FragColor = color;
    #endif
  }
`;

const ORIGIN = 0;
const RIGHT = ORIGIN + 3;
const UP = RIGHT + 3;
const BOUNDS = UP + 3;
const UV = BOUNDS + 4;
const TINT = UV + 4;
const EFFECT = TINT + 4;
const INSTANCE_STRIDE = EFFECT + 2;

const INSTANCE_LAYOUT = [
  ['spriteOrigin', 3, ORIGIN],
  ['spriteRight', 3, RIGHT],
  ['spriteUp', 3, UP],
  ['spriteBounds', 4, BOUNDS],
  ['spriteUv', 4, UV],
  ['spriteTint', 4, TINT],
  ['spriteEffect', 2, EFFECT],
] as const;

/** 保留一批相鄰精靈的 GPU 緩衝區。下一幀重用容量，僅上傳已寫入的區段。 */
class SpriteDraw {
  private readonly material: THREE.ShaderMaterial;
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private capacity = 0;
  private instances!: THREE.InstancedInterleavedBuffer;
  private readonly row = new Float32Array(INSTANCE_STRIDE);

  /** 建立一個透明圖層的提交。材質與幾何由本批所有。 */
  constructor(kind: SpriteKind) {
    this.material = new THREE.ShaderMaterial({
      uniforms: { atlases: { value: [] as THREE.Texture[] } },
      defines: kind === SpriteKind.Number ? { NUMBER_SPRITE: 1 } : {},
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: kind === SpriteKind.Monster,
      toneMapped: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    this.mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), this.material);
    this.mesh.name = 'battle-' + kind + '-batch';
    this.mesh.frustumCulled = false;
  }

  /** 寫入一段已排好序且貼圖可同時綁定的精靈。 */
  upload(sources: readonly SpriteSource[], textures: ReadonlyMap<THREE.Texture, number>, order: number): void {
    if (sources.length > this.capacity) this.allocate(sources.length);
    const geometry = this.mesh.geometry;
    const data = this.instances.array as Float32Array;
    let dirtyStart = -1;
    let changed = false;
    for (let index = 0; index < sources.length; index++) {
      const source = sources[index]!;
      this.writeRow(source, textures.get(source.object.material.map!)!);
      const offset = index * INSTANCE_STRIDE;
      let field = 0;
      while (field < INSTANCE_STRIDE && data[offset + field] === this.row[field]) field++;
      if (field < INSTANCE_STRIDE) {
        data.set(this.row, offset);
        if (dirtyStart < 0) dirtyStart = offset;
        changed = true;
      } else if (dirtyStart >= 0) {
        this.instances.addUpdateRange(dirtyStart, offset - dirtyStart);
        dirtyStart = -1;
      }
    }
    // Three.js 上傳後才清除區段。若這個批次暫時未繪製，保留仍待上傳的資料。
    if (dirtyStart >= 0) this.instances.addUpdateRange(dirtyStart, sources.length * INSTANCE_STRIDE - dirtyStart);
    if (changed) this.instances.needsUpdate = true;
    const atlases = this.material.uniforms['atlases']!.value as THREE.Texture[];
    let used = 0;
    for (const texture of textures.keys()) {
      if (atlases[used] !== texture) atlases[used] = texture;
      used++;
    }
    while (used < TEXTURES_PER_DRAW) {
      if (atlases[used] !== atlases[0]) atlases[used] = atlases[0]!;
      used++;
    }
    geometry.instanceCount = sources.length;
    this.mesh.renderOrder = order;
    this.mesh.visible = true;
  }

  /** 清掉本幀參照。貼圖由原精靈池與圖集擁有。 */
  hide(): void {
    this.mesh.visible = false;
    (this.material.uniforms['atlases']!.value as THREE.Texture[]).length = 0;
  }

  /** 釋放本批的實例屬性及材質。 */
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }

  /** 以 GPU 的 Float32 精度填入一列，再和目前的實例資料比較。 */
  private writeRow(source: SpriteSource, textureSlot: number): void {
    const { object } = source;
    const { color, opacity } = object.material;
    const row = this.row;
    row[ORIGIN] = object.position.x;
    row[ORIGIN + 1] = object.position.y;
    row[ORIGIN + 2] = object.position.z;
    row[TINT] = color.r;
    row[TINT + 1] = color.g;
    row[TINT + 2] = color.b;
    row[TINT + 3] = opacity;
    row[EFFECT] = textureSlot;
    row[EFFECT + 1] = source.flash?.value ?? 0;
    if (source.kind === SpriteKind.Number) {
      const { x, y } = object.scale;
      row[BOUNDS] = -x / 2;
      row[BOUNDS + 1] = y / 2;
      row[BOUNDS + 2] = x / 2;
      row[BOUNDS + 3] = -y / 2;
      row[UV] = 0;
      row[UV + 1] = 1;
      row[UV + 2] = 1;
      row[UV + 3] = 0;
    } else {
      const matrix = object.matrix.elements;
      row[RIGHT] = matrix[0];
      row[RIGHT + 1] = matrix[1];
      row[RIGHT + 2] = matrix[2];
      row[UP] = matrix[4];
      row[UP + 1] = matrix[5];
      row[UP + 2] = matrix[6];
      const positions = object.geometry.getAttribute('position');
      row[BOUNDS] = positions.getX(0);
      row[BOUNDS + 1] = positions.getY(0);
      row[BOUNDS + 2] = positions.getX(3);
      row[BOUNDS + 3] = positions.getY(3);
      const corners = object.geometry.getAttribute('uv');
      row[UV] = corners.getX(0);
      row[UV + 1] = corners.getY(0);
      row[UV + 2] = corners.getX(3);
      row[UV + 3] = corners.getY(3);
    }
  }

  /** 保留成長後的容量，避免怪物數量小幅變動就重建幾何。 */
  private allocate(count: number): void {
    const capacity = Math.max(16, 2 ** Math.ceil(Math.log2(count)));
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
    geometry.setIndex([0, 2, 1, 1, 2, 3]);
    const instances = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * INSTANCE_STRIDE), INSTANCE_STRIDE);
    instances.setUsage(THREE.DynamicDrawUsage);
    // 首次 bufferData 上傳也需要清掉已全部上傳的區段。
    instances.onUpload(() => instances.clearUpdateRanges());
    for (const [name, size, offset] of INSTANCE_LAYOUT) {
      geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(instances, size, offset));
    }
    this.instances = instances;
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    this.capacity = capacity;
  }
}

/** 保留原本的畫家排序，將相鄰怪物或浮字合併成同一次 GPU 提交。 */
export class BattleSpriteBatches {
  private disposed = false;
  private readonly sources = new Map<THREE.Object3D, DrawEntry>();
  private readonly draws: Record<SpriteKind, SpriteDraw[]> = { monster: [], number: [] };
  private readonly representatives = new WeakMap<THREE.Object3D, DrawPosition>();
  private readonly ordered: DrawEntry[] = [];
  private readonly activeOrders = new Set<number>();
  private readonly screenMatrix = new THREE.Matrix4();
  private readonly clip = new THREE.Vector4();
  private readonly textureSlots = new Map<THREE.Texture, number>();
  private readonly run: SpriteSource[] = [];

  /** 代替被合併的精靈，使用當次提交第一張精靈的原始排序座標。 */
  readonly sortTransparent = (a: TransparentItem, b: TransparentItem): number => {
    const left = this.representatives.get(a.object) ?? a;
    const right = this.representatives.get(b.object) ?? b;
    return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || right.z - left.z || left.id - right.id;
  };

  /** 只接收場景根層的精靈。來源精靈由畫面程式更新，但不加入場景樹。 */
  constructor(private readonly scene: THREE.Scene) {}

  /** 登記有獨立顏色、透明度及閃白狀態的怪物。 */
  addMonster(mesh: THREE.Mesh, flash: { readonly value: number }): void {
    this.add('monster', mesh as SpriteSource['object'], flash);
  }

  /** 登記沿用原浮字池與貼圖的精靈。 */
  addNumber(sprite: THREE.Sprite): void {
    this.add('number', sprite);
  }

  /** 確認浮字是否由 WebGL 批次繪製，避免再畫入 Canvas 2D。 */
  has(object: THREE.Object3D): boolean {
    return this.sources.has(object);
  }

  /** 來源淡出或移除時停止提交。來源本身由呼叫端回收。 */
  remove(object: THREE.Object3D): void {
    this.sources.delete(object);
  }

  /** 先按原深度排序，再讓不同材質層或未批次化的透明物件分隔提交。 */
  prepare(camera: THREE.Camera): void {
    if (this.disposed) return;
    const entries = this.ordered;
    entries.length = 0;
    this.activeOrders.clear();
    camera.updateMatrixWorld();
    this.screenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    for (const entry of this.sources.values()) {
      const object = entry.source!.object;
      if (!object.visible || !object.material.visible || !object.material.map || !object.layers.test(camera.layers)) continue;
      const transform = entry.source!.transform;
      if (transform) {
        transform.sync(object);
        entry.z = this.depth(object, object.matrix);
      } else {
        const { x, y, z } = object.position;
        entry.z = this.clip.set(x, y, z, 1).applyMatrix4(this.screenMatrix).z;
      }
      entries.push(entry);
      this.activeOrders.add(entry.order);
    }
    if (entries.length === 0) {
      for (const kind of ['monster', 'number'] as const) for (const draw of this.draws[kind]) draw.hide();
      return;
    }
    this.scene.traverseVisible((object) => {
      if (this.representatives.has(object) || !this.activeOrders.has(object.renderOrder)
        || !object.layers.test(camera.layers)) return;
      const drawable = object as THREE.Mesh | THREE.Sprite | THREE.Points | THREE.Line;
      if (!drawable.geometry || !drawable.material || !this.isTransparent(drawable.material)) return;
      // 其他 Group 有自己的排序層。只有同層物件能切開根層的一批。
      let parent = object.parent;
      while (parent && !(parent instanceof THREE.Group && parent.layers.test(camera.layers))) parent = parent.parent;
      if (parent?.renderOrder) return;
      // WebGL 稍後會更新整個場景。排序前只更新會切開批次的物件及其父層。
      object.updateWorldMatrix(true, false);
      entries.push({ id: object.id, z: this.depth(drawable, object.matrixWorld), order: object.renderOrder });
    });
    entries.sort((a, b) => a.order - b.order || b.z - a.z || a.id - b.id);

    const used = { monster: 0, number: 0 };
    const run = this.run;
    const slots = this.textureSlots;
    let first: DrawEntry | undefined;
    /** 將已累積的相鄰精靈交給可重用的一批。 */
    const flush = (): void => {
      if (!first) return;
      const kind = run[0]!.kind;
      const index = used[kind]++;
      let draw = this.draws[kind][index];
      if (!draw) {
        draw = new SpriteDraw(kind);
        this.draws[kind][index] = draw;
        this.scene.add(draw.mesh);
      }
      draw.upload(run, slots, first.order);
      this.representatives.set(draw.mesh, first);
      run.length = 0;
      slots.clear();
      first = undefined;
    };
    for (const entry of entries) {
      const source = entry.source;
      if (!source) {
        flush();
        continue;
      }
      const texture = source.object.material.map!;
      if (entry.order !== first?.order || (first && source.kind !== first.source?.kind) ||
          (!slots.has(texture) && slots.size === TEXTURES_PER_DRAW)) flush();
      first ??= entry;
      if (!slots.has(texture)) slots.set(texture, slots.size);
      run.push(source);
    }
    flush();
    for (const kind of ['monster', 'number'] as const) {
      for (let i = used[kind]; i < this.draws[kind].length; i++) this.draws[kind][i]!.hide();
    }
  }

  /** 來源精靈及貼圖由各自的資源池釋放。 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const kind of ['monster', 'number'] as const) {
      for (const draw of this.draws[kind]) draw.dispose();
      this.draws[kind].length = 0;
    }
    this.ordered.length = 0;
    this.sources.clear();
    this.activeOrders.clear();
    this.textureSlots.clear();
    this.run.length = 0;
  }

  /** 保存原精靈的排序識別碼，讓同深度時仍依建立順序繪製。 */
  private add(kind: SpriteKind, object: SpriteSource['object'], flash?: SpriteSource['flash']): void {
    if (this.disposed) return;
    const transform = kind === SpriteKind.Monster ? new MonsterTransform() : undefined;
    this.sources.set(object, { id: object.id, order: object.renderOrder, z: 0, source: { kind, object, flash, transform } });
  }

  /** 依 Three.js 的分支取排序深度。Mesh 用包圍球中心，Sprite 用軸心。 */
  private depth(object: THREE.Mesh | THREE.Sprite | THREE.Line | THREE.Points, matrix: THREE.Matrix4): number {
    if (object instanceof THREE.Sprite) this.clip.set(0, 0, 0, 1);
    else {
      const spherical = object as THREE.InstancedMesh;
      if (spherical.boundingSphere === null) spherical.computeBoundingSphere();
      const geometry = object.geometry;
      if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
      const { x, y, z } = spherical.boundingSphere?.center ?? geometry.boundingSphere!.center;
      this.clip.set(x, y, z, 1);
    }
    return this.clip.applyMatrix4(matrix).applyMatrix4(this.screenMatrix).z;
  }

  /** 不透明材質先於所有透明材質提交，無須切開透明批次。 */
  private isTransparent(material: THREE.Material | THREE.Material[]): boolean {
    return Array.isArray(material)
      ? material.some((entry) => entry.visible && entry.transparent)
      : material.visible && material.transparent;
  }
}
