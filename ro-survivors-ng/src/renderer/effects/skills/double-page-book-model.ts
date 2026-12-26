import {
  Box3, type BufferGeometry, Mesh, MeshStandardMaterial, NoColorSpace, type Texture,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** 一組可借用的書本網格。材質編號對應同一份原始貼圖。 */
interface BookPart {
  readonly pose: number;
  readonly geometry: BufferGeometry;
  readonly atlas: Texture;
}

/** 載入後可供多次翻書共用。每次建自己的材質，離場才釋放貼圖。 */
export interface DoublePageModel {
  readonly parts: readonly BookPart[];
  readonly bounds: Box3;
}

/** 按葉片與貼圖合併已核准的模型。下載期間由呼叫端呈現備援書本。 */
export class DoublePageModelCache {
  current?: DoublePageModel;
  private requested = false;
  private disposed = false;

  /** 啟動一次不阻塞戰鬥的背景下載。 */
  preload(): void {
    if (this.requested || this.disposed) return;
    this.requested = true;
    void this.load().catch(() => undefined);
  }

  /** 保留貼圖，將書脊與兩側書頁各自合併成可翻動的批次。 */
  private async load(): Promise<void> {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { scene } = await new GLTFLoader().loadAsync('battle/double-page-book.glb');
    scene.updateMatrixWorld(true);
    const buckets = new Map<string, { pose: number; atlas: Texture; pieces: BufferGeometry[] }>();
    const textures = new Set<Texture>();
    scene.traverse(object => {
      if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return;
      const atlas = object.material.map;
      if (atlas) textures.add(atlas);
      if (atlas && !this.disposed) {
        const pose = /^(l_|cover_l)/.test(object.name) ? 0 : /^(r_|cover_r)/.test(object.name) ? 1 : 2;
        const key = String(pose) + ':' + atlas.id;
        const bucket = buckets.get(key) ?? { pose, atlas, pieces: [] };
        const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
        for (const attribute of Object.keys(geometry.attributes)) {
          if (attribute !== 'position' && attribute !== 'normal' && attribute !== 'uv') geometry.deleteAttribute(attribute);
        }
        bucket.pieces.push(geometry);
        buckets.set(key, bucket);
      }
      object.geometry.dispose();
      object.material.dispose();
    });
    const bounds = new Box3();
    const parts: BookPart[] = [];
    for (const { pose, atlas, pieces } of buckets.values()) {
      const geometry = mergeGeometries(pieces);
      for (const piece of pieces) piece.dispose();
      if (!geometry) continue;
      geometry.computeBoundingBox();
      bounds.union(geometry.boundingBox!);
      atlas.colorSpace = NoColorSpace;
      atlas.needsUpdate = true;
      parts.push({ pose, geometry, atlas });
    }
    const kept = new Set(parts.map(part => part.atlas));
    for (const texture of textures) if (!kept.has(texture)) this.release(texture);
    if (parts.length && !this.disposed) this.current = { parts, bounds };
  }

  /** 回收貼圖和瀏覽器用來上傳貼圖的位圖。 */
  private release(texture: Texture): void {
    texture.dispose();
    const bitmap: unknown = texture.image;
    if (typeof ImageBitmap !== 'undefined' && bitmap instanceof ImageBitmap) bitmap.close();
  }

  /** 目標場景離開時回收網格。晚完成的下載不保留快取。 */
  dispose(): void {
    this.disposed = true;
    const textures = new Set<Texture>();
    for (const part of this.current?.parts ?? []) {
      part.geometry.dispose();
      textures.add(part.atlas);
    }
    for (const texture of textures) this.release(texture);
    this.current = undefined;
  }
}
