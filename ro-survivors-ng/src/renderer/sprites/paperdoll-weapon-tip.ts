import * as THREE from 'three';
import type { SpriteAsset } from '../resources/sprite.types';

/** 借用已擺位的武器圖層。逐影格快取不透明邊緣，避免反覆讀回圖集像素。 */
export class PaperdollWeaponTip {
  private readonly cache = new WeakMap<SpriteAsset, WeakMap<readonly number[], Map<number, THREE.Vector2 | null>>>();
  private readonly projected = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();
  private context?: CanvasRenderingContext2D | null;
  private asset?: SpriteAsset;
  private frame?: readonly number[];
  private mesh?: THREE.Mesh;

  /** 借用當幀武器及其圖集影格。角色沒有可見武器時清除取樣對象。 */
  setFrame(asset?: SpriteAsset, frame?: readonly number[], mesh?: THREE.Mesh): void {
    this.asset = asset;
    this.frame = frame;
    this.mesh = mesh;
  }

  /** 沿攻擊方向取樣武器外緣。地形遮住武器尖端時退回地面以上的不透明像素。 */
  read(camera: THREE.PerspectiveCamera, dx: number, dz: number,
    groundHeight: (x: number, z: number) => number | undefined, output: THREE.Vector3): boolean {
    const { asset, frame, mesh } = this;
    if (!asset || !frame || !mesh?.visible) return false;
    this.origin.copy(mesh.position).project(camera);
    this.projected.copy(mesh.position).addScaledVector(output.set(dx, 0, dz), 48).project(camera);
    const angle = Math.atan2(this.origin.y - this.projected.y, (this.projected.x - this.origin.x) * camera.aspect);
    const sector = Math.round(angle * 8 / Math.PI);
    const rows = frame[3] ?? 0;
    const pixel = this.edge(asset, frame, sector, rows - 1);
    if (!pixel) return false;
    this.worldPoint(mesh, pixel, output);
    const ground = groundHeight(output.x, output.z);
    if (ground === undefined || output.y >= ground) return true;

    // 朝南的槍尖影格可能穿進坡面。沿原圖退到地形上方，保留槍線與可見槍身的接點。
    const clipped = mesh.worldToLocal(this.origin.set(output.x, ground + 3, output.z));
    const corners = mesh.geometry.getAttribute('position');
    const top = corners.getY(0);
    const ratio = (top - clipped.y) / (top - corners.getY(2));
    const visibleRow = Math.min(rows - 1, Math.floor(ratio * rows - 0.5));
    const exposed = this.edge(asset, frame, sector, visibleRow);
    if (!exposed) return false;
    this.worldPoint(mesh, exposed, output);
    return true;
  }

  /** 將影格內的相對像素換算成套用紙娃娃姿勢後的世界座標。 */
  private worldPoint(mesh: THREE.Mesh, pixel: THREE.Vector2, output: THREE.Vector3): void {
    const corners = mesh.geometry.getAttribute('position');
    output.set(
      THREE.MathUtils.lerp(corners.getX(0), corners.getX(1), pixel.x),
      THREE.MathUtils.lerp(corners.getY(0), corners.getY(2), pixel.y),
      0,
    );
    mesh.localToWorld(output);
  }

  /** 取得前緣像素在影格內的相對位置。鏡像影格以實際螢幕方向取樣。 */
  private edge(asset: SpriteAsset, frame: readonly number[], sector: number, lastRow: number): THREE.Vector2 | null {
    if (lastRow < 0) return null;
    const key = lastRow * 17 + sector + 8;
    let frames = this.cache.get(asset);
    if (!frames) {
      frames = new WeakMap();
      this.cache.set(asset, frames);
    }
    let sectors = frames.get(frame);
    if (!sectors) {
      sectors = new Map();
      frames.set(frame, sectors);
    }
    if (!sectors.has(key)) sectors.set(key, this.scan(asset, frame, sector * Math.PI / 8, lastRow));
    return sectors.get(key) ?? null;
  }

  /** 讀取個別武器影格，光線須從武器像素開始，避免透明角落成為掛點。 */
  private scan(asset: SpriteAsset, frame: readonly number[], angle: number, lastRow: number): THREE.Vector2 | null {
    const [left = 0, top = 0, width = 0, height = 0] = frame;
    if (width * height <= 16) return null;
    if (this.context === undefined) {
      this.context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    }
    const ctx = this.context;
    if (!ctx) return null;
    ctx.canvas.width = width;
    ctx.canvas.height = height;
    ctx.drawImage(asset.image, left, top, width, height, 0, 0, width, height);
    let pixels: Uint8ClampedArray;
    try {
      pixels = ctx.getImageData(0, 0, width, height).data;
    } catch {
      return null;
    }
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const mirror = frame[7] === 1;
    let best = -Infinity;
    let closest = Infinity;
    let tip: THREE.Vector2 | null = null;
    for (let y = 0; y <= lastRow; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (pixels[(y * width + x) * 4 + 3]! < 128) continue;
        const sampleX = mirror ? width - 1 - x : x;
        const forward = sampleX * dx + y * dy;
        const distance = Math.abs((sampleX - width / 2) * dy - (y - height / 2) * dx);
        if (forward < best || (forward === best && distance >= closest)) continue;
        best = forward;
        closest = distance;
        tip ??= new THREE.Vector2();
        tip.set((sampleX + 0.5) / width, (y + 0.5) / height);
      }
    }
    return tip;
  }
}
