import * as THREE from 'three';
import { castingProgress } from './battle-cast-bars';
import type { BattleCastVisual, BattleSkillSlotState } from '@game/presentation';
import type { AssetManifest } from '../../resources/manifest.types';
import type { BattleRenderServices } from '../../scene/battle-render-services';

/** 綁定詠唱特效的畫面依賴。各場景分別建立及釋放實例。 */
export function bindBattleCastVisuals(services: BattleRenderServices) {
  const { resolveManifestFxTextureUrl } = services;

  const GROW_MS = 200;
  const CAST_FADE_MS = 180;
  const CAST_ROTATION_PER_MS = 0.0012;
  const PILLAR_FADE_FRACTION = 0.15;
  const PILLAR: Readonly<Record<string, readonly [string, number, number, number]>> = {
    neutral: ['tex_magic_violet', 0.9, 0.8, 1],
    ghost: ['tex_magic_violet', 0.85, 0.7, 1],
    holy: ['tex_magic_violet', 1, 1, 0.85],
    earth: ['tex_magic_violet', 1, 0.9, 0.6],
    fire: ['tex_magic_red', 1, 0.55, 0.45],
    water: ['tex_magic_blue', 0.55, 0.75, 1],
    wind: ['tex_magic_green', 0.6, 1, 0.6],
  };

  /** 魔法陣與光柱用的加色網格。材質由各視覺物件持有。 */
  type CastMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  /** 詠唱結束後，落點魔法陣可獨立淡出。 */
  interface CastCircle {
    readonly mesh: CastMesh;
    elapsed: number;
    fade: number;
  }

  /** 持續區域的落點魔法陣。此計時不控制技能效果。 */
  interface PersistentCircle {
    readonly mesh: CastMesh;
    readonly radius: number;
    readonly duration: number;
    age: number;
  }

  /** 原作 HG、IG、Z7 的地面魔法陣與屬性光柱，跟隨局內顯示時鐘。 */
  class BattleCastVisuals {
    private readonly plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    private readonly cylinder = new THREE.CylinderGeometry(1.3 * 32, 1.4 * 32, 3.2 * 32, 36, 1, true)
      .translate(0, 1.6 * 32, 0);
    private readonly loader = new THREE.TextureLoader();
    private readonly textures = new Map<string, THREE.Texture>();
    private readonly circles = new Map<string, CastCircle>();
    private readonly pillars = new Map<string, CastMesh>();
    private readonly persistent = new Set<PersistentCircle>();

    /** 保留材質快取及共用幾何，場景銷毀時交由 dispose 回收。 */
    constructor(
      private readonly scene: THREE.Object3D,
      private readonly manifest: AssetManifest,
      private readonly ground: (x: number, y: number) => number,
    ) {
      const uv = this.cylinder.attributes['uv']!;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
      // 詠唱只有零點幾秒，貼圖必須先載好，否則第一次詠唱看不到魔法陣與光柱。
      for (const id of new Set([...Object.values(PILLAR).map(([texture]) => texture), 'tex_magic_target'])) this.texture(id);
    }

    /** 更新詠唱與持續魔法陣。暫停時以零時間保留目前畫面。 */
    render(skills: readonly BattleSkillSlotState[], x: number, z: number, dtMs: number, opacity: number): void {
      const activeCircles = new Set<string>();
      const activePillars = new Set<string>();
      for (const skill of skills) {
        const progress = castingProgress(skill);
        if (!skill.castVisual || progress === undefined) continue;
        const elapsed = Math.max(0, (skill.castingTotalMs ?? 0) - (skill.castingMs ?? 0));
        this.renderPillar(skill.id, skill.castVisual.element, x, z, elapsed, progress, opacity);
        activePillars.add(skill.id);
        const area = skill.castVisual.area;
        if (area && area.radius > 0) {
          this.renderCircle(skill.id, area, elapsed, progress, opacity);
          activeCircles.add(skill.id);
        }
      }

      for (const [id, circle] of this.circles) {
        if (activeCircles.has(id)) continue;
        circle.fade += dtMs;
        if (circle.fade >= CAST_FADE_MS) {
          this.remove(circle.mesh);
          this.circles.delete(id);
        } else {
          circle.mesh.rotation.y = -(circle.elapsed + circle.fade) * CAST_ROTATION_PER_MS;
          circle.mesh.material.opacity = (1 - circle.fade / CAST_FADE_MS) * opacity;
        }
      }
      for (const [id, pillar] of this.pillars) {
        if (activePillars.has(id)) continue;
        this.remove(pillar);
        this.pillars.delete(id);
      }
      for (const circle of this.persistent) {
        circle.age += dtMs;
        const remaining = circle.duration - circle.age;
        if (remaining <= 0) {
          this.remove(circle.mesh);
          this.persistent.delete(circle);
        } else {
          const growth = this.placeCircle(circle.mesh, circle.radius, circle.age);
          circle.mesh.material.opacity = 0.9 * growth * Math.min(1, remaining / 250) * opacity;
        }
      }
    }

    /** 建立箭雨的持續標記，效果結束時由 render 移除。 */
    addPersistent(x: number, z: number, radius: number, duration: number): void {
      const mesh = this.createCircle();
      if (!mesh) return;
      mesh.name = 'persistent-cast-circle';
      mesh.position.set(x, 0, z);
      this.persistent.add({ mesh, radius, duration, age: 0 });
    }

    /** 清除目前正在顯示的魔法陣與光柱，保留場景資源供下次使用。 */
    clear(): void {
      for (const circle of this.circles.values()) this.remove(circle.mesh);
      for (const pillar of this.pillars.values()) this.remove(pillar);
      for (const circle of this.persistent) this.remove(circle.mesh);
      this.circles.clear();
      this.pillars.clear();
      this.persistent.clear();
    }

    /** 釋放場景獨有的魔法陣貼圖、材質及幾何。 */
    dispose(): void {
      this.clear();
      for (const texture of this.textures.values()) texture.dispose();
      this.textures.clear();
      this.plane.dispose();
      this.cylinder.dispose();
    }

    /** 使用 HG 的長大與亮度曲線，光紋貼圖沿 XZ 平面旋轉。 */
    private renderCircle(id: string, area: NonNullable<BattleCastVisual['area']>, elapsed: number, progress: number, opacity: number): void {
      let circle = this.circles.get(id);
      if (!circle) {
        const mesh = this.createCircle();
        if (!mesh) return;
        circle = { mesh, elapsed: 0, fade: 0 };
        this.circles.set(id, circle);
      }
      circle.elapsed = elapsed;
      circle.fade = 0;
      circle.mesh.position.set(area.x, 0, area.y);
      const growth = this.placeCircle(circle.mesh, area.radius, elapsed);
      circle.mesh.material.opacity = growth * (0.75 + 0.25 * progress) * opacity;
    }

    /** 地面標記固定在地形之上，與第 182 批警示共用繪製層級。 */
    private createCircle(): CastMesh | undefined {
      const map = this.texture('tex_magic_target');
      if (!map) return undefined;
      const mesh = new THREE.Mesh(this.plane, new THREE.MeshBasicMaterial({
        map, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      }));
      mesh.name = 'cast-ground-circle';
      mesh.renderOrder = 1;
      this.scene.add(mesh);
      return mesh;
    }

    /** 將魔法陣從判定直徑的六成放大到完整判定直徑。 */
    private placeCircle(mesh: CastMesh, radius: number, age: number): number {
      const growth = Math.min(1, age / GROW_MS);
      const diameter = 2 * radius * (0.6 + 0.4 * growth);
      mesh.scale.set(diameter, 1, diameter);
      mesh.rotation.y = -age * CAST_ROTATION_PER_MS;
      const { x, z } = mesh.position;
      const edge = diameter / 2;
      mesh.position.y = 1.5 + Math.max(this.ground(x, z), this.ground(x - edge, z), this.ground(x + edge, z),
        this.ground(x, z - edge), this.ground(x, z + edge));
      return growth;
    }

    /** 依 BG、jG 與 xG 將旋轉光柱放在施法者的地面位置。 */
    private renderPillar(id: string, element: string, x: number, z: number, elapsed: number, progress: number, opacity: number): void {
      let pillar = this.pillars.get(id);
      if (!pillar) {
        const [asset, r, g, b] = PILLAR[element] ?? PILLAR['neutral']!;
        const map = this.texture(asset);
        if (!map) return;
        pillar = new THREE.Mesh(this.cylinder, new THREE.MeshBasicMaterial({
          map, color: new THREE.Color(r, g, b), transparent: true, depthWrite: false,
          side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
        }));
        pillar.name = 'cast-element-pillar';
        pillar.renderOrder = 3;
        this.pillars.set(id, pillar);
        this.scene.add(pillar);
      }
      pillar.position.set(x, this.ground(x, z), z);
      pillar.rotation.y = elapsed * 0.0024;
      pillar.material.opacity = 0.85 * Math.min(1, (1 - progress) / PILLAR_FADE_FRACTION) * opacity;
    }

    /** 由素材清單取得貼圖，首次詠唱時載入並供後續詠唱重用。 */
    private texture(id: string): THREE.Texture | undefined {
      if (!this.manifest.fxTextures?.[id]) return undefined;
      const url = resolveManifestFxTextureUrl(this.manifest, id);
      if (!url) return undefined;
      let texture = this.textures.get(url);
      if (!texture) {
        texture = this.loader.load(url);
        if (id === 'tex_magic_target') {
          texture.colorSpace = THREE.SRGBColorSpace;
        } else {
          // 原作 hn(source, true) 使用原始色值及未翻轉貼圖，光柱的 UV 已依 xG 反向。
          texture.colorSpace = THREE.NoColorSpace;
          texture.flipY = false;
          texture.generateMipmaps = false;
          texture.minFilter = THREE.LinearFilter;
          texture.magFilter = THREE.LinearFilter;
        }
        this.textures.set(url, texture);
      }
      return texture;
    }

    /** 移除網格及其材質，共用貼圖和幾何保留至場景銷毀。 */
    private remove(mesh: CastMesh): void {
      mesh.removeFromParent();
      mesh.material.dispose();
    }
  }

  return { BattleCastVisuals };
}
