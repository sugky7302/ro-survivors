import * as THREE from 'three';

/**
 * 精靈像素 → 世界單位的縮放。
 * 原作 Pixi 精靈以 `pixelScale = world3d.scaleAt(x,y)`（像素/世界單位）繪製，
 * 名目上是 1 精靈像素 = 1 世界單位；但 wave151 以「顯示／隱藏遠征隊長精靈」的截圖像素差異
 * 實測，原作 117 px vs 新版 103 px（scale = 1），差值 117/103 ≈ 1.136，
 * 因此這裡用實測比例補償（見 reports/wave151-t27.md）。
 */
export const BILLBOARD_SCALE = 1.136;

/** 精靈影格矩形：[x, y, w, h, originX, originY]。 */
export interface SpriteFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  originX: number;
  originY: number;
  mirrorX?: true;
  atlasScale?: number;
  /** 線性取樣的影格須避開鄰格，單位為貼圖像素。 */
  uvInset?: number;
}

/** 把 sprite JSON 的影格陣列轉成矩形。 */
export function spriteFrameRect(frame: readonly number[]): SpriteFrameRect {
  return {
    x: frame[0] ?? 0,
    y: frame[1] ?? 0,
    w: frame[2] ?? 0,
    h: frame[3] ?? 0,
    originX: frame[4] ?? 0,
    originY: frame[5] ?? 0,
    ...(frame[7] === 1 ? { mirrorX: true } : {}),
  };
}

/** 影格在世界空間的尺寸（像素 × BILLBOARD_SCALE）。 */
export function spriteWorldSize(frame: SpriteFrameRect): { width: number; height: number } {
  return { width: frame.w * BILLBOARD_SCALE, height: frame.h * BILLBOARD_SCALE };
}

/** 建立可跨精靈共用的圖集貼圖，由呼叫端負責釋放。 */
export function createSpriteAtlasTexture(image: HTMLImageElement | HTMLCanvasElement): THREE.Texture {
  const texture = new THREE.Texture(image);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * 直立精靈朝向鏡頭平移的深度偏量（世界單位）。
 * 沿視線軸平移不會改變投影位置，只把平面推離地形表面；角色紙娃娃、怪物與寵物共用此值。
 */
export const SPRITE_NEAR_BIAS = 28;

const back = new THREE.Vector3();

/**
 * 讓精靈平面直立於地面並朝鏡頭方向平移，規則與角色紙娃娃、怪物一致。
 * 相機俯視時，貼齊鏡頭的四邊形會斜穿地形而被裁掉下半身；改直立並以視線軸偏量
 * 推離地表即可完整顯示。相同偏量下精靈之間的遠近關係不變，`layer` 只用於同組圖層排序。
 */
export function placeUprightBillboard(
  mesh: THREE.Mesh,
  camera: THREE.Camera,
  x: number,
  ground: number,
  z: number,
  layer = 0,
): void {
  camera.getWorldDirection(back).negate();
  const horizontal = Math.hypot(back.x, back.z);
  const bias = SPRITE_NEAR_BIAS + layer * 0.6;
  mesh.rotation.set(0, Math.atan2(back.x, back.z), 0);
  mesh.scale.y = 1 / Math.max(0.5, horizontal);
  mesh.position.set(x + back.x * bias, ground + back.y * bias, z + back.z * bias);
}

/**
 * 面向鏡頭的精靈平面（billboard）。以一張平面承載 sprite 影格貼圖，
 * 平面尺寸依影格像素與呼叫端指定的倍率換算。
 * 以影格的 origin 作為錨點（腳底）對齊世界位置。
 */
export class SpriteBillboard {
  private readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private texture: THREE.Texture | null = null;
  private ownsTexture = false;
  private disposed = false;
  private image: HTMLImageElement | HTMLCanvasElement;

  /** 建立精靈平面。角色紙娃娃使用原作的每像素一世界單位。 */
  constructor(
    image: HTMLImageElement | HTMLCanvasElement,
    private readonly unitsPerPixel = BILLBOARD_SCALE,
  ) {
    this.image = image;
    this.geometry = new THREE.BufferGeometry();
    const positions = new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const uvs = new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex([0, 2, 1, 1, 2, 3]);
    this.material = new THREE.MeshBasicMaterial({
      transparent: true,
      alphaTest: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** 借出網格供掛載與排序，幾何和材質由精靈管理。 */
  get object3d(): THREE.Mesh {
    return this.mesh;
  }

  /** 以指定的邏輯寬度顯示置中的獨立圖示。平滑取樣只套用於此精靈自有的貼圖。 */
  setSmoothIcon(image: HTMLImageElement, logicalWidth: number): void {
    this.setTexture(image);
    if (this.disposed || !this.texture) return;
    this.texture.generateMipmaps = true;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    this.setFrame({
      x: 0, y: 0, w: image.width, h: image.height, originX: image.width / 2, originY: image.height / 2,
      atlasScale: logicalWidth / image.width,
    });
  }

  /** 更新圖集。傳入共用貼圖時，呼叫端須保留貼圖至所有精靈釋放後。 */
  setTexture(image: HTMLImageElement | HTMLCanvasElement, sharedTexture?: THREE.Texture): void {
    if (this.disposed) return;
    this.image = image;
    if (sharedTexture ? this.texture === sharedTexture : this.ownsTexture && this.texture?.image === image) return;
    if (this.ownsTexture) this.texture?.dispose();
    this.texture = sharedTexture ?? createSpriteAtlasTexture(image);
    this.ownsTexture = sharedTexture === undefined;
    this.material.map = this.texture;
    this.material.needsUpdate = true;
  }

  /**
   * 依影格矩形更新平面尺寸與 UV。使用快取時，影格不得修改，且同一快取只供相同圖集和倍率使用。
   * 呼叫端在場景銷毀時釋放共用幾何。
   */
  setFrame(frame: SpriteFrameRect, shared?: Map<SpriteFrameRect, THREE.BufferGeometry>): void {
    if (this.disposed) return;
    const cached = shared?.get(frame);
    if (cached) {
      this.mesh.geometry = cached;
      this.mesh.scale.setScalar(1);
      return;
    }
    const geometry = shared ? this.geometry.clone() : this.geometry;
    this.mesh.geometry = geometry;
    shared?.set(frame, geometry);
    const image = this.image;
    const imageWidth = image.width || 1;
    const imageHeight = image.height || 1;
    const scale = this.unitsPerPixel * (frame.atlasScale ?? 1);
    const left = -frame.originX * scale;
    const right = left + frame.w * scale;
    const top = frame.originY * scale;
    const bottom = top - frame.h * scale;
    const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
    positions.setXYZ(0, left, top, 0);
    positions.setXYZ(1, right, top, 0);
    positions.setXYZ(2, left, bottom, 0);
    positions.setXYZ(3, right, bottom, 0);
    positions.needsUpdate = true;
    const uvs = geometry.getAttribute('uv') as THREE.BufferAttribute;
    const inset = frame.uvInset ?? 0;
    const uStart = (frame.x + Math.min(inset, frame.w / 2)) / imageWidth;
    const uEnd = (frame.x + frame.w - Math.min(inset, frame.w / 2)) / imageWidth;
    const vStart = (frame.y + Math.min(inset, frame.h / 2)) / imageHeight;
    const vEnd = (frame.y + frame.h - Math.min(inset, frame.h / 2)) / imageHeight;
    const [u0, u1] = frame.mirrorX ? [uEnd, uStart] : [uStart, uEnd];
    uvs.setXY(0, u0, vStart);
    uvs.setXY(1, u1, vStart);
    uvs.setXY(2, u0, vEnd);
    uvs.setXY(3, u1, vEnd);
    uvs.needsUpdate = true;
    this.mesh.scale.setScalar(1);
  }

  /** 面向鏡頭。 */
  faceCamera(camera: THREE.Camera): void {
    this.mesh.quaternion.copy(camera.quaternion);
  }

  /** 釋放精靈的網格與自行建立的貼圖。共用圖集由呼叫端釋放。 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.removeFromParent();
    if (this.ownsTexture) this.texture?.dispose();
    this.texture = null;
    this.material.map = null;
    this.geometry.dispose();
    this.material.dispose();
  }
}
