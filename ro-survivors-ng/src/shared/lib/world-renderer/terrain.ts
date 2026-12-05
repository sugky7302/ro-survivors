import * as THREE from 'three';
import { decodeWallGeometry } from './wall-geometry';

/** 每格地面的大小（世界單位）。來源：build/soul_linker-JI7_ZzFw.js 的 `dt`。 */
export const CELL_SIZE = 64;

export interface TerrainCollision {
  file: string;
  w: number;
  h: number;
}

export interface TerrainMetadata {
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
  models?: string;
  center?: readonly [number, number];
}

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

/**
 * 地圖地形渲染器：載入 map.json 與地形二進位資料，
 * 建立地面、牆面與 3D 模型，並提供高度、碰撞與小地圖查詢。
 */
export class TerrainRenderer {
  readonly ready: Promise<void>;
  private readonly scene: THREE.Scene;
  private readonly mapRoot: string;
  private readonly worldWidth: number;
  private readonly worldHeight: number;
  private readonly owned: THREE.Object3D[] = [];
  private metadata: TerrainMetadata | null = null;
  private heights: Float32Array | null = null;
  private collisionMask: Uint8Array | null = null;
  private collisionWidth = 0;
  private collisionHeight = 0;
  private heightScale = 1;
  private mapOffsetX = 0;
  private mapOffsetY = 0;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private disposed = false;

  constructor(scene: THREE.Scene, options: TerrainOptions) {
    this.scene = scene;
    this.mapRoot = options.mapRoot;
    this.worldWidth = options.worldWidth;
    this.worldHeight = options.worldHeight;
    this.ready = this.load();
  }

  get mapWidth(): number {
    return this.metadata?.width ?? 0;
  }

  get mapHeight(): number {
    return this.metadata?.height ?? 0;
  }

  get mapScale(): number {
    return this.heightScale;
  }

  get minimap(): HTMLCanvasElement | null {
    return this.minimapCanvas;
  }

  /** 世界座標的地面高度（負值向下）。 */
  heightAt(x: number, y: number): number {
    const map = this.metadata;
    const heights = this.heights;
    if (!map || !heights) return 0;
    const column = (x - this.mapOffsetX) / CELL_SIZE;
    const row = (y - this.mapOffsetY) / CELL_SIZE;
    return -interpolateTerrainHeight(heights, map.width, map.height, column, row) * this.heightScale;
  }

  /** 世界座標是否可行走。 */
  isWalkable(x: number, y: number): boolean {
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

  dispose(): void {
    this.disposed = true;
    for (const object of this.owned) {
      object.parent?.remove(object);
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const material = object.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material.dispose();
      }
    }
    this.owned.length = 0;
  }

  private async load(): Promise<void> {
    const response = await fetch(`${this.mapRoot}map.json`);
    if (!response.ok) throw new Error('地圖地形資料無法載入。');
    const metadata = (await response.json()) as TerrainMetadata;
    if (![metadata.width, metadata.height, metadata.zoom].every((v) => Number.isFinite(v) && v > 0)) {
      throw new Error('地圖尺寸或比例無效。');
    }
    const [cellsBytes, heightBytes, wallBytes, atlasImage, shadowImage, lightImage, minimapImage] =
      await Promise.all([
        fetch(`${this.mapRoot}${metadata.cells}`).then((r) => r.arrayBuffer()),
        fetch(`${this.mapRoot}${metadata.heights}`).then((r) => r.arrayBuffer()),
        fetch(`${this.mapRoot}${metadata.walls}`).then((r) => r.arrayBuffer()),
        loadImage(`${this.mapRoot}${metadata.atlas}`),
        loadImage(`${this.mapRoot}${metadata.shadow}`),
        loadImage(`${this.mapRoot}${metadata.light}`),
        loadImage(`${this.mapRoot}${metadata.minimap}`),
      ]);
    if (this.disposed) return;
    this.metadata = metadata;
    this.heights = new Float32Array(heightBytes);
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
      this.collisionMask = new Uint8Array(walk);
      this.collisionWidth = metadata.collision.w;
      this.collisionHeight = metadata.collision.h;
    }

    this.buildMinimap(minimapImage);
    this.buildFloor(cellsBytes, atlasImage, shadowImage, lightImage);
    this.buildWalls(wallBytes);
    await this.buildModels();
  }

  private buildMinimap(image: HTMLImageElement): void {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d')?.drawImage(image, 0, 0);
    this.minimapCanvas = canvas;
  }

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
    const atlas = imageToTexture(atlasImage);
    const light = imageToTexture(lightImage);
    const shadow = imageToTexture(shadowImage);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let row = 0; row < map.height; row += 1) {
      for (let col = 0; col < map.width; col += 1) {
        const uvOffset = (row * map.width + col) * 8;
        if (!Number.isFinite(cells[uvOffset])) continue;
        const hOffset = (row * map.width + col) * 4;
        const vertex = positions.length / 3;
        const left = col * CELL_SIZE + this.mapOffsetX;
        const top = row * CELL_SIZE + this.mapOffsetY;
        positions.push(
          left, -heights[hOffset] * this.heightScale, top,
          left + CELL_SIZE, -heights[hOffset + 1] * this.heightScale, top,
          left, -heights[hOffset + 2] * this.heightScale, top + CELL_SIZE,
          left + CELL_SIZE, -heights[hOffset + 3] * this.heightScale, top + CELL_SIZE,
        );
        // cells.bin 每格 8 個 float：4 角各 (u, v)，順序為左上、右上、左下、右下。
        uvs.push(
          cells[uvOffset], cells[uvOffset + 1],
          cells[uvOffset + 2], cells[uvOffset + 3],
          cells[uvOffset + 4], cells[uvOffset + 5],
          cells[uvOffset + 6], cells[uvOffset + 7],
        );
        indices.push(vertex, vertex + 2, vertex + 1, vertex + 1, vertex + 2, vertex + 3);
      }
    }
    if (!positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    void light;
    void shadow;
    const material = new THREE.MeshLambertMaterial({ map: atlas });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.owned.push(mesh);
  }

  private buildWalls(wallsBytes: ArrayBuffer): void {
    const walls = new Float32Array(wallsBytes);
    const decoded = decodeWallGeometry(walls, CELL_SIZE, this.heightScale, this.mapOffsetX, this.mapOffsetY);
    if (!decoded.positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(decoded.positions, 3));
    geometry.setIndex(decoded.indices);
    geometry.computeVertexNormals();
    const material = new THREE.MeshLambertMaterial({ color: 0x6a6a5a });
    const mesh = new THREE.Mesh(geometry, material);
    this.scene.add(mesh);
    this.owned.push(mesh);
  }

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
            (map.width * CELL_SIZE) / 2 + instance.pos[0],
            -instance.pos[1],
            (map.height * CELL_SIZE) / 2 - instance.pos[2],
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
          map: imageToTexture(images[part.tex]),
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geometry, material);
        this.scene.add(mesh);
        this.owned.push(mesh);
      }
    }
  }
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function imageToTexture(image: HTMLImageElement): THREE.Texture {
  const texture = new THREE.Texture(image);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}
