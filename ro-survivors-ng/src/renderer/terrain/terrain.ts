import { buildFloorChunks, type FloorChunk } from './floor-geometry';
import { TerrainResources } from '../resources/terrain-resources';
import * as THREE from 'three';
import { decodeWallGeometry } from './wall-geometry';
import type { WalkGrid } from '@engine';

/** 每格地面的大小（世界單位）。來源：build/soul_linker-JI7_ZzFw.js 的 `dt`。 */
export const CELL_SIZE = 64;

/** 描述行走遮罩的檔案與網格尺寸。 */
export interface TerrainCollision {
  file: string;
  w: number;
  h: number;
}

/** 指定樓層主題的識別碼與地表 UV 資料。 */
export interface TerrainThemeEntry {
  readonly id: string;
  readonly cells: string;
}

/** 標示地圖上供火焰圖層定位的固定位置。 */
export interface TerrainFirePoint {
  readonly x: number;
  readonly y: number;
  readonly h: number;
}

/** 描述同一張地圖的比例、幾何、貼圖與可選圖層。 */
export interface TerrainMetadata {
  name?: string;
  width: number;
  height: number;
  zoom: number;
  atlas: string;
  cells: string;
  heights: string;
  walls: string;
  shadow: string;
  light: string;
  minimap: string;
  collision?: TerrainCollision;
  altitude?: { file: string; w: number; h: number };
  fires?: readonly TerrainFirePoint[];
  models?: string;
  texturedWalls?: boolean;
  clipWaterToTerrain?: boolean;
  center?: readonly [number, number];
  themes?: readonly TerrainThemeEntry[];
}

/** 塔 6 主題地面色調（來源：main-B5fPZH1M.js `Yz` 與 `Jz`）。 */
export const TOWER_THEME_GROUND_LIGHTS: Readonly<Record<string, number>> = {
  prontera: 0xffffff,
  sewer: 0xb8c8b0,
  sunken: 0xa8bcd0,
  byalan: 0x8ab8ff,
  payon: 0xffeed0,
  payon_cave: 0xd8b8c0,
};

/** 依主題 ID 從 map.json 的 themes 清單查出對應地表二進位檔案。 */
export function resolveTerrainTheme(
  themes: readonly TerrainThemeEntry[] | undefined,
  themeId: string,
): TerrainThemeEntry | undefined {
  return themes?.find((entry) => entry.id === themeId);
}

/** 依地表 cell 索引清單將新的 `cells_<theme>.bin` UV 寫入目標 Float32Array。 */
export function applyThemeCellsToUvs(
  targetUvs: Float32Array,
  cellIndices: readonly number[],
  themeCells: Float32Array,
): boolean {
  if (targetUvs.length !== cellIndices.length * 8) return false;
  for (let i = 0; i < cellIndices.length; i++) {
    const srcOffset = cellIndices[i]! * 8;
    const dstOffset = i * 8;
    if (!Number.isFinite(themeCells[srcOffset])) continue;
    for (let k = 0; k < 8; k++) {
      targetUvs[dstOffset + k] = themeCells[srcOffset + k]!;
    }
  }
  return true;
}

/** 指定地圖資源根目錄與置中用的世界尺寸。 */
export interface TerrainOptions {
  mapRoot: string;
  worldWidth: number;
  worldHeight: number;
}

/**
 * 在相鄰四格高度之間做雙線性內插。
 * heights 長度為 width*height*4（每格 4 個角）。
 */
export function interpolateTerrainHeight(
  heights: Float32Array,
  width: number,
  height: number,
  column: number,
  row: number,
): number {
  const ix = Math.max(0, Math.min(width - 1, Math.floor(column)));
  const iy = Math.max(0, Math.min(height - 1, Math.floor(row)));
  const fx = Math.max(0, Math.min(1, column - ix));
  const fy = Math.max(0, Math.min(1, row - iy));
  const offset = (iy * width + ix) * 4;
  const near = heights[offset] * (1 - fx) + heights[offset + 1] * fx;
  const far = heights[offset + 2] * (1 - fx) + heights[offset + 3] * fx;
  return near * (1 - fy) + far * fy;
}

/** 把 RO 座標轉成世界座標。RO 的 +Z 朝南，因此 y 取正。 */
export function roToWorld(
  roX: number,
  roZ: number,
  worldWidth: number,
  worldHeight: number,
): { x: number; y: number } {
  return { x: worldWidth / 2 + roX, y: worldHeight / 2 + roZ };
}

/** 指定模型附帶的水位與動畫參數，缺少影格時略過初始水面。 */
interface WaterSpec {
  level?: number;
  type?: number;
  waveHeight?: number;
  waveSpeed?: number;
  wavePitch?: number;
  animSpeed?: number;
  frames?: number;
}

/**
 * 地圖地形渲染器：載入 map.json 與地形二進位資料，
 * 建立地面（atlas + 陰影 + 光照混色）、牆面、3D 模型與水面動畫。
 */
export class TerrainRenderer {
  readonly ready: Promise<void>;
  private readonly scene: THREE.Scene;
  private readonly mapRoot: string;
  private readonly worldWidth: number;
  private readonly worldHeight: number;
  private readonly resources = new TerrainResources();
  private metadata: TerrainMetadata | null = null;
  private heights: Float32Array | null = null;
  private altitudeHeights: Float32Array | null = null;
  private collisionMask: Uint8Array | null = null;
  private collisionWidth = 0;
  private collisionHeight = 0;
  private heightScale = 1;
  private mapOffsetX = 0;
  private mapOffsetY = 0;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private waterFrames: THREE.Texture[] = [];
  private waterMesh: THREE.Mesh | null = null;
  private waterFrameIndex = 0;
  private waterFrameAccum = 0;
  private waterFrameInterval = 1 / 3;
  private waterSpec: WaterSpec | undefined;
  private floorChunks: FloorChunk[] = [];
  private resumeTerrain?: () => void;
  private floorMaterial: THREE.ShaderMaterial | null = null;
  private readonly themedMeshes = new Map<string, THREE.Mesh[]>();
  private readonly themeCellsCache = new Map<string, Float32Array>();
  private readonly themedWaterCache = new Map<string, THREE.Texture[]>();
  private activeThemeId: string | null = null;
  private themeRevision = 0;
  private waterRevision = 0;
  private disposed = false;

  /** 開始非同步掛載地形。載入失敗時先回收部分資源，再由 ready 回報錯誤。 */
  constructor(scene: THREE.Scene, options: TerrainOptions) {
    this.scene = scene;
    this.mapRoot = options.mapRoot;
    this.worldWidth = options.worldWidth;
    this.worldHeight = options.worldHeight;
    this.ready = this.load().catch(error => {
      // 離場後的下載失敗不再交給下一局。當前地圖失敗時也要回收已掛載的網格。
      if (this.disposed) return;
      this.dispose();
      throw error;
    });
  }

  /** 最終過場已備妥後隱藏原場景，卸載時仍由原場景釋放。 */
  hide(): void { this.resources.hide(); }

  /** 取得地圖寬度的格數，尚無資料時回傳零。 */
  get mapWidth(): number {
    return this.metadata?.width ?? 0;
  }

  /** 取得地圖高度的格數，尚無資料時回傳零。 */
  get mapHeight(): number {
    return this.metadata?.height ?? 0;
  }

  /** 取得地圖高度換算為世界單位的倍率。 */
  get mapScale(): number {
    return this.heightScale;
  }

  /** 借出已解碼的小地圖畫布，載入前與離場後回傳空值。 */
  get minimap(): HTMLCanvasElement | null {
    return this.minimapCanvas;
  }

  /** 列出目前地圖的火焰位置，未配置時回傳空陣列。 */
  get firePoints(): readonly TerrainFirePoint[] {
    return this.resumeTerrain ? [] : this.metadata?.fires ?? [];
  }

  /** 回報已套用的地面主題，未使用主題時回傳空值。 */
  get currentThemeId(): string | null {
    return this.activeThemeId;
  }

  /**
   * 切換無盡之塔多主題地圖的地面 UV（cells_<theme>.bin）、地面色調、主題物件與水面。
   * 對齊原作 main-B5fPZH1M.js (`Xz.setTheme` / `setGroundTheme` / `setArenaTheme` / `setGroundLight`)。
   */
  async setTheme(themeId: string): Promise<boolean> {
    await this.ready;
    if (this.disposed) return false;
    const map = this.metadata;
    const theme = resolveTerrainTheme(map?.themes, themeId);
    if (!map || !theme) return false;
    // 再次選取目前地面時，取消其他待載入的地面，但讓目前的水面完成解碼。
    const revision = ++this.themeRevision;
    if (this.activeThemeId === themeId) return true;

    let cells = this.themeCellsCache.get(themeId);
    if (!cells) {
      const response = await fetch(`${this.mapRoot}${theme.cells}`);
      if (!response.ok || this.disposed || revision !== this.themeRevision) return false;
      const bytes = await response.arrayBuffer();
      if (this.disposed || revision !== this.themeRevision) return false;
      if (bytes.byteLength !== map.width * map.height * 8 * 4) return false;
      cells = new Float32Array(bytes);
      this.themeCellsCache.set(themeId, cells);
    }

    for (const { geometry, cellIndices } of this.floorChunks) {
      const uvAttr = geometry.getAttribute('uv');
      if (uvAttr instanceof THREE.BufferAttribute && uvAttr.array instanceof Float32Array) {
        if (applyThemeCellsToUvs(uvAttr.array, cellIndices, cells)) {
          uvAttr.needsUpdate = true;
        }
      }
    }

    if (this.floorMaterial) {
      const tintHex = TOWER_THEME_GROUND_LIGHTS[themeId] ?? 0xffffff;
      (this.floorMaterial.uniforms['groundTint']?.value as THREE.Color | undefined)?.setHex(tintHex);
    }

    for (const [meshTheme, meshes] of this.themedMeshes) {
      const visible = meshTheme === themeId;
      for (const mesh of meshes) mesh.visible = visible;
    }

    this.activeThemeId = themeId;
    await this.applyThemedWater(themeId, map, ++this.waterRevision);
    return !this.disposed && revision === this.themeRevision;
  }

  /** 借出已載入的地圖圖集。地下城只讀取原材質，不得修改或提前釋放貼圖。 */
  get roomAtlas(): THREE.Texture | undefined {
    return this.floorMaterial?.uniforms['atlas']?.value;
  }

  /** 地下城使用獨立地板。地圖就緒後才切換，保留原本的網格與主題供離房時恢復。 */
  setDungeonActive(active: boolean): void {
    if (active && !this.resumeTerrain) this.resumeTerrain = this.resources.suspend();
    if (!active && this.resumeTerrain) {
      this.resumeTerrain();
      this.resumeTerrain = undefined;
    }
  }

  /** 地下城地板固定在零高度。一般關卡按地形取樣，負值向下。 */
  heightAt(x: number, y: number): number {
    if (this.resumeTerrain) return 0;
    const map = this.metadata;
    const heights = this.heights;
    if (!map || !heights) return 0;
    // 原作 World3D.heightAt 優先取每邊加倍的 altitude 網格，地面網格留給地形幾何。
    const altitude = this.altitudeHeights && map.altitude;
    const cellSize = altitude ? CELL_SIZE / 2 : CELL_SIZE;
    const column = (x - this.mapOffsetX) / cellSize;
    const row = (y - this.mapOffsetY) / cellSize;
    return -interpolateTerrainHeight(
      this.altitudeHeights ?? heights, altitude?.w ?? map.width, altitude?.h ?? map.height, column, row,
    ) * this.heightScale;
  }

  /** 取可見地板在矩形內的最高點。檢查裁切後三角形的角及對角線與矩形的交點。 */
  surfaceCeiling(minX: number, minZ: number, maxX: number, maxZ: number): number {
    if (this.resumeTerrain) return 0;
    const map = this.metadata, heights = this.heights;
    if (!map || !heights) return this.heightAt(minX, minZ);
    const left = (minX - this.mapOffsetX) / CELL_SIZE, right = (maxX - this.mapOffsetX) / CELL_SIZE;
    const top = (minZ - this.mapOffsetY) / CELL_SIZE, bottom = (maxZ - this.mapOffsetY) / CELL_SIZE;
    let peak = -Infinity;
    for (let z = Math.max(0, Math.ceil(top) - 1); z <= Math.min(map.height - 1, Math.floor(bottom)); z++) {
      for (let x = Math.max(0, Math.ceil(left) - 1); x <= Math.min(map.width - 1, Math.floor(right)); x++) {
        const a = Math.max(0, left - x), b = Math.min(1, right - x);
        const c = Math.max(0, top - z), d = Math.min(1, bottom - z);
        const index = (z * map.width + x) * 4;
        const nw = heights[index]!, ne = heights[index + 1]!, sw = heights[index + 2]!, se = heights[index + 3]!;
        /** 使用地板網格相同的反對角線內插高度。 */
        const sample = (u: number, v: number): number => -this.heightScale * (u + v <= 1
          ? nw + (ne - nw) * u + (sw - nw) * v
          : se + (sw - se) * (1 - u) + (ne - se) * (1 - v));
        peak = Math.max(peak, sample(a, c), sample(a, d), sample(b, c), sample(b, d));
        const lo = Math.max(a, 1 - d), hi = Math.min(b, 1 - c);
        if (lo <= hi) peak = Math.max(peak, sample(lo, 1 - lo), sample(hi, 1 - hi));
      }
    }
    return Number.isFinite(peak) ? peak : this.heightAt(minX, minZ);
  }

  /** 世界座標是否可行走。 */
  isWalkable(x: number, y: number): boolean {
    if (this.disposed) return false;
    if (!this.collisionMask) return true;
    const map = this.metadata;
    if (!map) return false;
    const cellW = (map.width * CELL_SIZE) / this.collisionWidth;
    const cellH = (map.height * CELL_SIZE) / this.collisionHeight;
    const cx = Math.floor((x - this.mapOffsetX) / cellW);
    const cy = Math.floor((y - this.mapOffsetY) / cellH);
    if (cx < 0 || cy < 0 || cx >= this.collisionWidth || cy >= this.collisionHeight) return false;
    return this.collisionMask[cy * this.collisionWidth + cx] !== 0;
  }

  /** 已載入的可行走格（含 origin 偏移）；無 collision 時回傳 null。 */
  walkGrid(): WalkGrid | null {
    if (!this.collisionMask || !this.metadata) return null;
    const map = this.metadata;
    return {
      width: this.collisionWidth,
      height: this.collisionHeight,
      cellSize: (map.width * CELL_SIZE) / this.collisionWidth,
      mask: this.collisionMask,
      originX: this.mapOffsetX,
      originY: this.mapOffsetY,
    };
  }

  /** 推進水面動畫。dtSec 為時間差。 */
  update(dtSec: number): void {
    if (!this.waterFrames.length || !this.waterMesh) return;
    this.waterFrameAccum += dtSec;
    const material = this.waterMesh.material as THREE.MeshBasicMaterial;
    while (this.waterFrameAccum >= this.waterFrameInterval) {
      this.waterFrameAccum -= this.waterFrameInterval;
      this.waterFrameIndex = (this.waterFrameIndex + 1) % this.waterFrames.length;
      material.map = this.waterFrames[this.waterFrameIndex];
      material.needsUpdate = true;
    }
  }

  /** 使載入中的地圖與主題失效，並釋放本地圖的所有快取。可重複呼叫。 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.themeRevision++;
    this.resources.dispose();
    this.themedMeshes.clear();
    this.resumeTerrain = undefined;
    this.themeCellsCache.clear();
    this.themedWaterCache.clear();
    this.waterFrames = [];
    this.waterMesh = null;
    this.floorChunks = [];
    this.floorMaterial = null;
    this.minimapCanvas = null;
    this.metadata = null;
    this.heights = null;
    this.altitudeHeights = null;
    this.collisionMask = null;
    this.activeThemeId = null;
  }

  /** 分段載入地圖。每次等待後先確認本場仍存活，再建立下一批資源。 */
  private async load(): Promise<void> {
    const response = await fetch(`${this.mapRoot}map.json`);
    if (this.disposed) return;
    if (!response.ok) throw new Error('地圖地形資料無法載入。');
    const metadata = (await response.json()) as TerrainMetadata;
    if (this.disposed) return;
    if (![metadata.width, metadata.height, metadata.zoom].every((v) => Number.isFinite(v) && v > 0)) {
      throw new Error('地圖尺寸或比例無效。');
    }
    const [cellsBytes, heightBytes, wallBytes, atlasImage, shadowImage, lightImage, minimapImage, altitudeBytes] =
      await Promise.all([
        fetch(`${this.mapRoot}${metadata.cells}`).then((r) => r.arrayBuffer()),
        fetch(`${this.mapRoot}${metadata.heights}`).then((r) => r.arrayBuffer()),
        fetch(`${this.mapRoot}${metadata.walls}`).then((r) => r.arrayBuffer()),
        loadImage(`${this.mapRoot}${metadata.atlas}`),
        loadImage(`${this.mapRoot}${metadata.shadow}`),
        loadImage(`${this.mapRoot}${metadata.light}`),
        loadImage(`${this.mapRoot}${metadata.minimap}`),
        metadata.altitude?.file === 'altitude.bin'
          ? fetch(`${this.mapRoot}altitude.bin`)
            .then((result) => result.ok ? result.arrayBuffer() : null).catch(() => null)
          : null,
      ]);
    if (this.disposed) return;
    this.metadata = metadata;
    this.heights = new Float32Array(heightBytes);
    const altitude = metadata.altitude;
    if (altitude && altitudeBytes && altitude.w === metadata.width * 2 && altitude.h === metadata.height * 2
        && altitudeBytes.byteLength === altitude.w * altitude.h * 4 * Float32Array.BYTES_PER_ELEMENT) {
      this.altitudeHeights = new Float32Array(altitudeBytes);
    }
    if (
      cellsBytes.byteLength !== metadata.width * metadata.height * 8 * 4 ||
      this.heights.length !== metadata.width * metadata.height * 4
    ) {
      throw new Error('地圖地形資料長度不正確。');
    }
    this.heightScale = CELL_SIZE / metadata.zoom;
    this.mapOffsetX = this.worldWidth / 2 - (metadata.width * CELL_SIZE) / 2;
    this.mapOffsetY = this.worldHeight / 2 - (metadata.height * CELL_SIZE) / 2;

    if (metadata.collision) {
      const walk = await fetch(`${this.mapRoot}${metadata.collision.file}`).then((r) => r.arrayBuffer());
      if (this.disposed) return;
      this.collisionMask = new Uint8Array(walk);
      this.collisionWidth = metadata.collision.w;
      this.collisionHeight = metadata.collision.h;
    }

    this.buildMinimap(minimapImage);
    this.buildFloor(cellsBytes, atlasImage, shadowImage, lightImage);
    this.buildWalls(wallBytes);
    await this.buildModels();
    if (metadata.themes?.length && !this.disposed) {
      const initialTheme = metadata.themes[0]!.id;
      this.activeThemeId = initialTheme;
      for (const [meshTheme, meshes] of this.themedMeshes) {
        const visible = meshTheme === initialTheme;
        for (const mesh of meshes) mesh.visible = visible;
      }
    }
  }

  /** 將縮圖保留在本地圖的畫布，供 HUD 重複繪製。 */
  private buildMinimap(image: HTMLImageElement): void {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d')?.drawImage(image, 0, 0);
    this.minimapCanvas = canvas;
  }

  /** 建立地面與圖集材質，保留有效格索引供切換主題。 */
  private buildFloor(
    cellsBytes: ArrayBuffer,
    atlasImage: HTMLImageElement,
    shadowImage: HTMLImageElement,
    lightImage: HTMLImageElement,
  ): void {
    const map = this.metadata;
    const heights = this.heights;
    if (!map || !heights) return;
    const cells = new Float32Array(cellsBytes);
    const atlas = this.resources.texture(atlasImage);
    const shadow = this.resources.texture(shadowImage);
    const light = this.resources.texture(lightImage);
    atlas.colorSpace = THREE.NoColorSpace;
    shadow.colorSpace = THREE.NoColorSpace;
    light.colorSpace = THREE.NoColorSpace;

    this.floorChunks = buildFloorChunks({
      width: map.width, height: map.height, cells, heights, cellSize: CELL_SIZE,
      offsetX: this.mapOffsetX, offsetY: this.mapOffsetY, heightScale: this.heightScale,
    });
    if (!this.floorChunks.length) return;

    const material = new THREE.ShaderMaterial({
      uniforms: {
        atlas: { value: atlas },
        shadowMap: { value: shadow },
        lightMap: { value: light },
        groundTint: { value: new THREE.Color(0xffffff) },
        mapSize: { value: new THREE.Vector2(map.width * CELL_SIZE, map.height * CELL_SIZE) },
        mapOffset: { value: new THREE.Vector2(this.mapOffsetX, this.mapOffsetY) },
      },
      vertexShader: `
        varying vec2 atlasUv;
        varying vec2 groundUv;
        uniform vec2 mapSize;
        uniform vec2 mapOffset;
        void main() {
          atlasUv = uv;
          groundUv = (position.xz - mapOffset) / mapSize;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D atlas;
        uniform sampler2D shadowMap;
        uniform sampler2D lightMap;
        uniform vec3 groundTint;
        varying vec2 atlasUv;
        varying vec2 groundUv;
        void main() {
          vec3 base = texture2D(atlas, atlasUv).rgb;
          float shade = texture2D(shadowMap, groundUv).r;
          vec3 light = texture2D(lightMap, groundUv).rgb;
          gl_FragColor = vec4((base * shade + light * 0.6) * groundTint, 1.0);
        }`,
      side: THREE.DoubleSide,
    });
    this.floorMaterial = material;
    for (const { geometry } of this.floorChunks) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      this.resources.mount(this.scene, mesh);
    }
  }

  /** 使用地圖的牆面 UV 建立側面，並沿用地面的光影圖集。 */
  private buildWalls(wallsBytes: ArrayBuffer): void {
    const walls = new Float32Array(wallsBytes);
    const decoded = decodeWallGeometry(walls, CELL_SIZE, this.heightScale, this.mapOffsetX, this.mapOffsetY);
    if (!decoded.positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(decoded.positions, 3));
    geometry.setIndex(decoded.indices);
    const map = this.metadata;
    const textured = map?.texturedWalls || map?.name === 'pyramid' || map?.name === 'sunken';
    const floorMaterial = textured ? this.floorMaterial : null;
    if (floorMaterial) {
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(decoded.uvs, 2));
    } else {
      geometry.computeVertexNormals();
    }
    const material = floorMaterial ?? new THREE.MeshLambertMaterial({ color: 0x8a8a7a });
    const mesh = new THREE.Mesh(geometry, material);
    this.resources.mount(this.scene, mesh);
  }

  /** 依地圖模型實例建立網格，同一影像共用地圖貼圖。 */
  private async buildModels(): Promise<void> {
    const map = this.metadata;
    if (!map?.models) return;
    const [json, binary] = await Promise.all([
      fetch(`${this.mapRoot}models.json`).then((r) => r.json()),
      fetch(`${this.mapRoot}models.bin`).then((r) => r.arrayBuffer()),
    ]);
    if (this.disposed) return;
    const models = json as {
      textures: string[];
      models: Array<{ meshes: Array<{ tex: number; offset: number; count: number }> }>;
      instances: Array<{ m: number; pos: number[]; rot: number[]; scale: number[]; theme?: string }>;
      water?: WaterSpec;
    };
    const vertices = new Float32Array(binary);
    if (vertices.length % 5 !== 0) throw new Error('地圖模型二進位資料長度不正確。');
    const images = await Promise.all(models.textures.map((path) => loadImage(`${this.mapRoot}${path}`)));
    if (this.disposed) return;
    const transform = new THREE.Matrix4();
    const step = new THREE.Matrix4();
    const point = new THREE.Vector3();
    const degrees = Math.PI / 180;
    for (const instance of models.instances) {
      const model = models.models[instance.m];
      if (!model) continue;
      transform
        .makeScale(this.heightScale, this.heightScale, this.heightScale)
        .multiply(
          step.makeTranslation(
            (map.width * map.zoom) / 2 + instance.pos[0],
            -instance.pos[1],
            (map.height * map.zoom) / 2 - instance.pos[2],
          ),
        )
        .multiply(step.makeRotationZ(-instance.rot[2] * degrees))
        .multiply(step.makeRotationX(instance.rot[0] * degrees))
        .multiply(step.makeRotationY(-instance.rot[1] * degrees))
        .multiply(step.makeScale(instance.scale[0], -instance.scale[1], -instance.scale[2]));
      for (const part of model.meshes) {
        const positions: number[] = [];
        const uvs: number[] = [];
        for (let index = 0; index < part.count; index += 1) {
          const offset = part.offset + index * 5;
          point.set(vertices[offset], vertices[offset + 1], vertices[offset + 2]).applyMatrix4(transform);
          positions.push(point.x + this.mapOffsetX, point.y, point.z + this.mapOffsetY);
          uvs.push(vertices[offset + 3], vertices[offset + 4]);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geometry.computeVertexNormals();
        const material = new THREE.MeshLambertMaterial({
          map: this.resources.texture(images[part.tex]),
          side: THREE.DoubleSide,
          alphaTest: 0.5,
          transparent: true,
        });
        const mesh = new THREE.Mesh(geometry, material);
        if (instance.theme) {
          const bucket = this.themedMeshes.get(instance.theme) ?? [];
          bucket.push(mesh);
          this.themedMeshes.set(instance.theme, bucket);
        }
        this.resources.mount(this.scene, mesh);
      }
    }
    this.waterSpec = models.water;
    await this.buildWater(models.water, map);
  }

  /** 只套用最新主題的水面，缺圖時隱藏水面。 */
  private async applyThemedWater(themeId: string, map: TerrainMetadata, revision: number): Promise<void> {
    const spec = this.waterSpec;
    if (!spec) return;
    let frames = this.themedWaterCache.get(themeId);
    if (!frames) {
      try {
        const first = await loadImage(`${this.mapRoot}water_${themeId}/w0.jpg`);
        if (this.disposed || revision !== this.waterRevision) return;
        frames = [this.resources.texture(first)];
        this.themedWaterCache.set(themeId, frames);
      } catch {
        if (this.disposed || revision !== this.waterRevision) return;
        if (this.waterMesh) this.waterMesh.visible = false;
        return;
      }
    }
    if (!frames.length) {
      if (this.waterMesh) this.waterMesh.visible = false;
      return;
    }
    this.waterFrames = frames;
    this.waterFrameIndex = 0;
    this.waterFrameAccum = 0;
    if (!this.waterMesh) {
      const level = -(spec.level ?? 0) * this.heightScale;
      const width = map.width * CELL_SIZE;
      const height = map.height * CELL_SIZE;
      const geometry = new THREE.PlaneGeometry(width, height);
      geometry.rotateX(-Math.PI / 2);
      const material = new THREE.MeshBasicMaterial({ map: frames[0], transparent: true, opacity: 0.72, depthWrite: false });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(this.mapOffsetX + width / 2, level, this.mapOffsetY + height / 2);
      this.resources.mount(this.scene, mesh);
      this.waterMesh = mesh;
    } else {
      const material = this.waterMesh.material as THREE.MeshBasicMaterial;
      material.map = frames[0];
      material.needsUpdate = true;
      this.waterMesh.visible = true;
    }
  }

  /** 掛載初始水面。影格解碼失敗或中途離場時釋放尚未掛載的幾何。 */
  private async buildWater(spec: WaterSpec | undefined, map: TerrainMetadata): Promise<void> {
    if (!spec || spec.frames === undefined || spec.frames <= 0) return;
    const level = -(spec.level ?? 0) * this.heightScale;
    const width = map.width * CELL_SIZE;
    const height = map.height * CELL_SIZE;
    const clipped = map.clipWaterToTerrain === true;
    const geometry = clipped
      ? this.createWaterSurface(map.width, (spec.level ?? 0) - (spec.waveHeight ?? 0) - 1)
      : new THREE.PlaneGeometry(width, height).rotateX(-Math.PI / 2);
    if (!geometry) return;
    this.waterFrameInterval = clipped ? 1 / 12 : 1 / (spec.animSpeed && spec.animSpeed > 0 ? spec.animSpeed : 3);
    const frames = spec.frames;
    const paths: string[] = [];
    for (let frame = 0; frame < frames; frame += 1) paths.push(`${this.mapRoot}water/w${frame}.jpg`);
    let images: HTMLImageElement[];
    try {
      images = await Promise.all(paths.map(loadImage));
    } catch (error) {
      geometry.dispose();
      throw error;
    }
    if (this.disposed) {
      geometry.dispose();
      return;
    }
    this.waterFrames = images.map((image) => {
      const texture = this.resources.texture(image);
      if (clipped) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      return texture;
    });

    const material = new THREE.MeshBasicMaterial({
      map: this.waterFrames[0], transparent: true, opacity: clipped ? 0.62 : 0.85,
      // 水面仍受地形遮擋，但不能把水下可行走區的角色與地面引導裁掉。
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(
      this.mapOffsetX + (clipped ? 0 : width / 2),
      level,
      this.mapOffsetY + (clipped ? 0 : height / 2),
    );
    this.resources.mount(this.scene, mesh);
    this.waterMesh = mesh;
  }

  /** 只為有效地格中達到水位的地面建立水面。 */
  private createWaterSurface(columns: number, threshold: number): THREE.BufferGeometry | null {
    const heights = this.heights;
    if (!heights) return null;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (const { cellIndices } of this.floorChunks) {
      for (const cell of cellIndices) {
        const offset = cell * 4;
        const deepest = Math.max(heights[offset], heights[offset + 1], heights[offset + 2], heights[offset + 3]);
        if (!Number.isFinite(deepest) || deepest < threshold) continue;
        const column = cell % columns;
        const row = Math.floor(cell / columns);
        const start = positions.length / 3;
        for (const [x, z] of [[column, row], [column + 1, row], [column, row + 1], [column + 1, row + 1]]) {
          positions.push(x * CELL_SIZE, 0, z * CELL_SIZE);
          uvs.push(x / 4, z / 4);
        }
        indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
      }
    }
    if (!indices.length) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    return geometry;
  }
}

/** 等待像素可供貼圖使用，解碼失敗時交由載入流程處理。 */
async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
