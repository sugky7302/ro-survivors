import * as THREE from 'three';

/** 精靈影格矩形：[x, y, w, h, originX, originY]。 */
export interface SpriteFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  originX: number;
  originY: number;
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
  };
}

/**
 * 面向鏡頭的精靈平面。以一張平面承載 sprite 影格貼圖，
 * 每幀依相機四元數轉向（billboard）。
 */
export class SpriteBillboard {
  private readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private texture: THREE.Texture | null = null;
  private readonly image: HTMLImageElement | HTMLCanvasElement;

  constructor(image: HTMLImageElement | HTMLCanvasElement, scale = 1) {
    this.image = image;
    this.geometry = new THREE.BufferGeometry();
    const positions = new Float32Array([
      -0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0,
    ]);
    const uvs = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]);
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
    this.mesh.scale.setScalar(scale);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  get object3d(): THREE.Mesh {
    return this.mesh;
  }

  setTexture(image: HTMLImageElement | HTMLCanvasElement): void {
    if (this.texture && this.texture.image === image) return;
    this.texture?.dispose();
    this.texture = new THREE.Texture(image as never);
    this.texture.flipY = false;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.needsUpdate = true;
    this.material.map = this.texture;
    this.material.needsUpdate = true;
  }

  /** 依影格矩形更新平面尺寸與 UV。 */
  setFrame(frame: SpriteFrameRect): void {
    const image = this.image;
    const imageWidth = image.width || 1;
    const imageHeight = image.height || 1;
    const halfW = frame.w / 2;
    const halfH = frame.h / 2;
    const positions = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    positions.setXYZ(0, -halfW, halfH, 0);
    positions.setXYZ(1, halfW, halfH, 0);
    positions.setXYZ(2, -halfW, -halfH, 0);
    positions.setXYZ(3, halfW, -halfH, 0);
    positions.needsUpdate = true;
    const uvs = this.geometry.getAttribute('uv') as THREE.BufferAttribute;
    uvs.setXY(0, frame.x / imageWidth, frame.y / imageHeight);
    uvs.setXY(1, (frame.x + frame.w) / imageWidth, frame.y / imageHeight);
    uvs.setXY(2, frame.x / imageWidth, (frame.y + frame.h) / imageHeight);
    uvs.setXY(3, (frame.x + frame.w) / imageWidth, (frame.y + frame.h) / imageHeight);
    uvs.needsUpdate = true;
  }

  /** 面向鏡頭。 */
  faceCamera(camera: THREE.Camera): void {
    this.mesh.quaternion.copy(camera.quaternion);
  }

  dispose(): void {
    this.texture?.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
