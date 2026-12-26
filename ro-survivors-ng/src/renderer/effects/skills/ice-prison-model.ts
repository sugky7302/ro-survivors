import {
  BufferGeometry, Mesh, MeshBasicMaterial, NoColorSpace, type Texture, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** 冰牢各簇與碎片共用的幾何和原作風格烘焙色。所有權屬於該場戰鬥。 */
export interface IcePrisonModel {
  readonly pillar: BufferGeometry;
  readonly shard: BufferGeometry;
  readonly atlas: Texture;
}

const MODEL = 'battle/ice-prison.glb';

/** 為冰牆將足跡縮到單位半徑，並把根部置於 y=0。碎片則以質心翻滾。 */
function normalize(geometry: BufferGeometry, grounded: boolean): BufferGeometry {
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const center = bounds.getCenter(new Vector3());
  const span = bounds.getSize(new Vector3());
  geometry.translate(-center.x, grounded ? -bounds.min.y : -center.y, -center.z);
  const position = geometry.getAttribute('position');
  let radius = 0;
  for (let i = 0; i < position.count; i++) radius = Math.max(radius, Math.hypot(position.getX(i), position.getZ(i)));
  geometry.scale(1 / radius, 1 / span.y, 1 / radius);
  return geometry;
}

/** 背景載入經核准的 GLB，不阻擋開戰。失敗或早到的施放使用程序備援。 */
export class IcePrisonModelCache {
  current?: IcePrisonModel;
  private requested = false;
  private disposed = false;

  /** 啟動一次場景內預載。場景退役時即使載入較晚完成也會釋放資源。 */
  preload(): void {
    if (this.requested || this.disposed) return;
    this.requested = true;
    void this.load().catch(() => undefined);
  }

  /** 只合併靜態模型的幾何，保留來源座標、法線與完整 RGBA 貼圖。 */
  private async load(): Promise<void> {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { scene } = await new GLTFLoader().loadAsync(MODEL);
    scene.updateMatrixWorld(true);
    const meshes: Mesh<BufferGeometry, MeshBasicMaterial>[] = [];
    scene.traverse(object => {
      if (object instanceof Mesh && object.material instanceof MeshBasicMaterial) meshes.push(object);
    });
    const source = meshes.find(mesh => mesh.name === 'chip_a');
    const atlas = source?.material.map;
    if (this.disposed || !source || !atlas) {
      this.releaseSources(meshes, undefined);
      return;
    }
    const parts = meshes.map(mesh => {
      const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      geometry.deleteAttribute('tangent');
      return geometry;
    });
    const pillar = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    const shard = source.geometry.clone();
    this.releaseSources(meshes, atlas);
    if (!pillar) {
      this.releaseAtlas(atlas);
      shard.dispose();
      return;
    }
    // 核准的預覽與戰鬥輸出同為線性色彩，直接使用烘焙值可保留原本的亮度。
    atlas.colorSpace = NoColorSpace;
    atlas.needsUpdate = true;
    this.current = { pillar: normalize(pillar, true), shard: normalize(shard, false), atlas };
  }

  /** 釋放下載結果中的原始網格和材質。共用貼圖在場景結束時回收。 */
  private releaseSources(meshes: readonly Mesh<BufferGeometry, MeshBasicMaterial>[], kept?: Texture): void {
    const textures = new Set<Texture>();
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      if (mesh.material.map && mesh.material.map !== kept) textures.add(mesh.material.map);
    }
    for (const texture of textures) this.releaseAtlas(texture);
  }

  /** 釋放 GPU 紋理以及載入器在支援的瀏覽器所建立的解碼位圖。 */
  private releaseAtlas(texture: Texture): void {
    texture.dispose();
    const bitmap: unknown = texture.image;
    if (typeof ImageBitmap !== 'undefined' && bitmap instanceof ImageBitmap) bitmap.close();
  }

  /** 只在各效果都已回收後釋放場景快取。 */
  dispose(): void {
    this.disposed = true;
    this.current?.pillar.dispose();
    this.current?.shard.dispose();
    if (this.current) this.releaseAtlas(this.current.atlas);
    this.current = undefined;
  }
}
