import * as THREE from 'three';

/**
 * 一張地圖的資源所有者。相同解碼影像只建立一張貼圖。
 * 地面與牆可共用材質。水面切換後仍保留其他影格，離場時才一併釋放。
 */
export class TerrainResources {
  private readonly meshes: THREE.Mesh[] = [];
  private readonly textures = new Map<HTMLImageElement, THREE.Texture>();

  /** 登記地形自行建立的網格，不接管同場景的演員與特效。 */
  mount(scene: THREE.Object3D, mesh: THREE.Mesh): void {
    this.meshes.push(mesh);
    scene.add(mesh);
  }

  /** 切換劇情背景時只隱藏原地形，保留相機與玩家的高度查詢。 */
  hide(): void {
    for (const mesh of this.meshes) mesh.visible = false;
  }

  /** 切入地下城時隱藏可見的地形網格。離房後呼叫回傳函數，只恢復原先顯示的主題。 */
  suspend(): () => void {
    const visible = this.meshes.filter(mesh => mesh.visible);
    for (const mesh of visible) mesh.visible = false;
    return () => {
      for (const mesh of visible) mesh.visible = true;
    };
  }

  /** 借出地形貼圖。材質不得個別釋放或改用其他色彩空間。 */
  texture(image: HTMLImageElement): THREE.Texture {
    const existing = this.textures.get(image);
    if (existing) return existing;
    const texture = imageToTexture(image);
    this.textures.set(image, texture);
    return texture;
  }

  /** 移除網格並依實例去重。著色器的 uniform 貼圖和未顯示的水面也會釋放。 */
  dispose(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      geometries.add(mesh.geometry);
      if (Array.isArray(mesh.material)) {
        for (const material of mesh.material) materials.add(material);
      } else {
        materials.add(mesh.material);
      }
    }
    this.meshes.length = 0;
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
  }
}

/** 建立不產生 mipmap 的地圖貼圖，保留素材原有的 UV 方向。 */
function imageToTexture(image: HTMLImageElement): THREE.Texture {
  const texture = new THREE.Texture(image);
  texture.flipY = false;
  texture.generateMipmaps = false;
  // 對齊原作 soul_linker hn(source, true)：地形圖集、陰影圖與 3D 模型使用 LinearFilter，避免樹木與陰影鋸齒像素化。
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
