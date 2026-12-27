import { spriteFrame } from '../../sprites/sprite-frame';
import { paperdollAnimationFrame } from '../../sprites/paperdoll-animation';
import * as THREE from 'three';
import { BattlePickupBeam } from './battle-pickup-beam';
import { BattleCosmeticPhysics, nearbyDropSource } from './battle-cosmetic-physics';
import type { BattleEvent, BattlePickupState } from '@game/presentation';
import { createSpriteAtlasTexture, SpriteBillboard, type SpriteFrameRect } from '../../sprites/sprite-billboard';
import type { AssetManifest } from '../../resources/manifest.types';
import type { SpriteAsset } from '../../resources/sprite.types';
import type { BattleRenderServices } from '../../scene/battle-render-services';

/** 綁定拾取物的畫面依賴。各場景分別建立及釋放實例。 */
export function bindBattlePickupVisuals(services: BattleRenderServices) {
  const {
    getRarityByIndex, JEWEL_COLOR_META, loadSpriteAsset, resolveManifestIconUrl,
    resolveHdItemIcon, resolveManifestItemIconUrl, resolveManifestSpritePath, BattlePickupKind, gemIconForValue,
  } = services;

  /** 掉落物網格和各自的呈現時間，不影響拾取或物理。 */
  type PickupVisual = {
    readonly billboard: SpriteBillboard;
    readonly shadow?: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
    readonly glow?: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
    readonly coin?: { readonly startMs: number; frame?: number };
  };

  /** 三種地上結晶都以原圖示的 75% 顯示。 */
  /** 詛咒寶箱的光暈與光柱顏色（紫）。 */
  const CURSED_CHEST_COLOR = 0xb040ff;
  /** 詛咒祭壇用暗紅色光圈與光柱，和紫色的詛咒寶箱分開。 */
  const ALTAR_COLOR = 0xff2850;
  const PICKUP_GEM_SCALE = 0.75;

  /** 金幣以第 291 批顯示尺寸的一半繪製，所有旋轉影格共用倍率。 */
  const PICKUP_COIN_SCALE = 1.25;

  /** 掉落物彈跳可使用當幀的怪物死亡位置。 */
  type MonsterDeath = Extract<BattleEvent, { type: 'monster_die' }>;

  /** 管理戰鬥場景的掉落物呈現，模擬與拾取判定沿用輸入座標。 */
  class BattlePickupVisuals {
    private cosmeticPhysics?: BattleCosmeticPhysics;
    private cosmeticPhysicsLoading = false;
    private readonly pickupViews = new Map<number, PickupVisual>();
    private readonly pickupDisc = new THREE.CircleGeometry(1, 20);
    private readonly pickupShadow = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3, depthWrite: false });
    private readonly pickupTextures = new Map<string, { image: SpriteAsset['image']; frame: SpriteFrameRect }>();
    private pickupCoinAtlas?: { readonly asset: SpriteAsset; readonly texture: THREE.Texture };
    private readonly pickupBeams = new Map<number, BattlePickupBeam>();
    private disposed = false;
    readonly ready: Promise<void>;

    /** 預載圖示。場景須在銷毀渲染器前釋放本模組。 */
    constructor(
      private readonly scene: THREE.Scene,
      private readonly camera: THREE.Camera,
      private readonly manifest: AssetManifest,
      private readonly groundHeight: (x: number, y: number) => number,
    ) {
      this.ready = this.loadGroundPickupTextures();
      void this.loadPickupCoin().catch(() => undefined);
    }

    /** 在場景更新前按目前播放狀態準備物理。重播倒轉時清除先前的剛體。 */
    preparePhysics(hideCosmetics: boolean, paused: boolean, rewound: boolean): void {
      if (!hideCosmetics && !paused) this.loadCosmeticPhysics();
      if (rewound) this.cosmeticPhysics?.clear();
    }

    /** 在原有影格時點推進掉落物的視覺物理。 */
    stepPhysics(elapsedSeconds: number, hideCosmetics: boolean, paused: boolean): void {
      this.cosmeticPhysics?.step(elapsedSeconds, hideCosmetics, paused);
    }

    /** 繪製掉落物與品質光柱，並將收回或移除的物件一併釋放。 */
    render(
      pickups: readonly BattlePickupState[], deaths: readonly MonsterDeath[], now: number, reducedMotion: boolean,
      origins?: ReadonlyMap<number, MonsterDeath>,
    ): void {
      const seen = new Set<number>();
      for (const pickup of pickups) {
        seen.add(pickup.id);
        let view = this.pickupViews.get(pickup.id);
        if (!view) {
          view = this.createPickupView(pickup, now);
          this.pickupViews.set(pickup.id, view);
          const source = pickup.magnetizing || pickup.petCarried ? undefined
            : origins?.get(pickup.id) ?? nearbyDropSource(pickup, deaths);
          // 掉落在死亡精靈腳下時，讓結晶在同一位置仍可辨識。
          if (origins?.has(pickup.id) && pickup.kind === BattlePickupKind.Gem) view.billboard.object3d.renderOrder = 4;
          if (source) this.cosmeticPhysics?.bouncePickup(pickup, source);
        }
        const { billboard, shadow, glow } = view;
        if (view.coin) this.updatePickupCoin(view, now, reducedMotion);
        const ground = this.groundHeight(pickup.x, pickup.y);
        const bob = now * 0.004 + pickup.id * 2.4;
        const lift = shadow ? 6 - (reducedMotion ? 0 : Math.sin(bob) * 3) : 8;
        const position = billboard.object3d.position;
        if (pickup.magnetizing || pickup.petCarried) this.cosmeticPhysics?.forgetPickup(pickup.id);
        if (pickup.petCarried) {
          position.set(pickup.x, ground + 38, pickup.y);
        } else if (this.cosmeticPhysics) {
          this.cosmeticPhysics.placePickup(pickup, ground, position);
          position.y += lift - 8;
        } else {
          position.set(pickup.x, ground + lift, pickup.y);
        }
        billboard.faceCamera(this.camera);
        if (shadow) {
          shadow.visible = !pickup.petCarried;
          if (glow) glow.visible = !pickup.petCarried;
          const surface = this.groundHeight(position.x, position.z) ?? ground;
          shadow.position.set(position.x, surface + 0.5, position.z);
          if (glow) {
            glow.position.set(position.x, surface + 0.75, position.z);
            glow.material.opacity = 0.4 + (reducedMotion ? 0 : 0.3 * Math.sin(bob * 1.5));
          }
        }

        const beamColor = pickupBeamColor(pickup);
        if (beamColor !== null) {
          let beam = this.pickupBeams.get(pickup.id);
          if (!beam) {
            beam = new BattlePickupBeam(this.scene, beamColor, now);
            this.pickupBeams.set(pickup.id, beam);
          }
          const surface = this.groundHeight(position.x, position.z) ?? ground;
          beam.render(position.x, surface, position.z, now, reducedMotion);
        }
      }
      for (const [id, view] of this.pickupViews) {
        if (!seen.has(id)) this.removePickupView(id, view);
      }
      for (const [id, beam] of this.pickupBeams) {
        if (!seen.has(id)) {
          beam.dispose();
          this.pickupBeams.delete(id);
        }
      }
    }

    /** 以掉落種類選擇圖集或圖示，並為金幣記錄圖集循環的起點。 */
    private createPickupView(pickup: BattlePickupState, now: number): PickupVisual {
      const billboard = new SpriteBillboard(document.createElement('canvas'));
      billboard.object3d.visible = false;
      this.scene.add(billboard.object3d);
      if (pickup.kind === BattlePickupKind.Zeny) return { billboard, coin: { startMs: now } };
      if (pickup.kind === BattlePickupKind.Shrine) {
        // 祭壇沒有貼圖，用大光圈加光柱標示位置。
        const shadow = new THREE.Mesh(this.pickupDisc, this.pickupShadow);
        shadow.rotation.x = -Math.PI / 2;
        shadow.scale.set(22, 9, 1);
        this.scene.add(shadow);
        const glow = new THREE.Mesh(this.pickupDisc, new THREE.MeshBasicMaterial({
          color: ALTAR_COLOR, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        glow.rotation.x = -Math.PI / 2;
        glow.scale.set(34, 14, 1);
        this.scene.add(glow);
        return { billboard, shadow, glow };
      }
      if (pickup.kind !== BattlePickupKind.Gem && pickup.kind !== BattlePickupKind.Chest) {
        void this.applyPickupIcon(billboard, pickup).catch(() => undefined);
        return { billboard };
      }

      const key = pickup.kind === BattlePickupKind.Gem ? pickupIconKey(pickup) : 'chest_wood';
      const shadow = new THREE.Mesh(this.pickupDisc, this.pickupShadow);
      shadow.rotation.x = -Math.PI / 2;
      shadow.scale.set(9, 3.5, 1);
      this.scene.add(shadow);
      let glow: PickupVisual['glow'];
      if (pickup.kind === BattlePickupKind.Chest) {
        glow = new THREE.Mesh(this.pickupDisc, new THREE.MeshBasicMaterial({
          color: pickup.cursed ? CURSED_CHEST_COLOR : 0xffc83c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        glow.rotation.x = -Math.PI / 2;
        glow.scale.set(18, 7, 1);
        this.scene.add(glow);
      }
      const loadFrame = () => {
        const texture = this.pickupTextures.get(key);
        if (!texture || !billboard.object3d.parent) return;
        const { image, frame } = texture;
        billboard.setTexture(image);
        billboard.setFrame({ ...frame, originX: frame.w / 2, originY: frame.h * 0.8 });
        billboard.object3d.scale.setScalar(pickup.kind === BattlePickupKind.Chest ? 1.6 : PICKUP_GEM_SCALE);
        billboard.object3d.visible = true;
      };
      if (this.pickupTextures.has(key)) loadFrame();
      else void this.ready.then(() => {
        // 同一個編號可能已交給下一個拾取物。
        if (!this.disposed && this.pickupViews.get(pickup.id)?.billboard === billboard) loadFrame();
      });
      return { billboard, shadow, glow };
    }

    /** 載入場景共用的旋轉金幣圖集，讓所有地上金幣共用最近鄰貼圖。 */
    private async loadPickupCoin(): Promise<void> {
      const path = resolveManifestSpritePath(this.manifest, 'fx_coin');
      if (!path) return;
      const asset = await loadSpriteAsset(path);
      if (this.disposed) return;
      this.pickupCoinAtlas = { asset, texture: createSpriteAtlasTexture(asset.image) };
    }

    /** 以場景時間循環原作影格。減少動態效果時停在正面第一格。 */
    private updatePickupCoin({ billboard, coin }: PickupVisual, now: number, reducedMotion: boolean): void {
      const atlas = this.pickupCoinAtlas;
      if (!coin || !atlas) return;
      const tick = paperdollAnimationFrame(atlas.asset.data, 'a0', 0, reducedMotion ? 0 : now - coin.startMs);
      if (tick === coin.frame) return;
      const frame = spriteFrame(atlas.asset, 'a0', 0, tick);
      if (!frame) return;
      billboard.setTexture(atlas.asset.image, atlas.texture);
      billboard.setFrame({ ...frame, originX: frame.w / 2, originY: frame.h * 0.8 });
      billboard.object3d.scale.setScalar(PICKUP_COIN_SCALE);
      billboard.object3d.visible = true;
      coin.frame = tick;
    }

    /** 移除掉落圖示、其專屬材質和對應的物理剛體。 */
    private removePickupView(id: number, { billboard, shadow, glow }: PickupVisual): void {
      this.scene.remove(billboard.object3d);
      billboard.dispose();
      if (shadow) this.scene.remove(shadow);
      if (glow) {
        this.scene.remove(glow);
        glow.material.dispose();
      }
      this.pickupViews.delete(id);
      this.cosmeticPhysics?.forgetPickup(id);
    }

    /** 原作 gemTextures 與 hJ：三色圖示、木寶箱 a0 首格與影格錨點。 */
    private async loadGroundPickupTextures(): Promise<void> {
      const icons = ['gem_blue', 'gem_yellow', 'gem_red'].map(async (key) => {
        const url = resolveManifestIconUrl(this.manifest, key);
        if (!url) return;
        const image = await loadImage(url);
        if (!this.disposed) this.pickupTextures.set(key, {
          image, frame: { x: 0, y: 0, w: image.width, h: image.height, originX: 0, originY: 0 },
        });
      });
      const chestPath = resolveManifestSpritePath(this.manifest, 'chest_wood');
      const chest = async () => {
        if (!chestPath) return;
        const asset = await loadSpriteAsset(chestPath);
        const frame = spriteFrame(asset, 'a0', 0, 0);
        if (frame && !this.disposed) this.pickupTextures.set('chest_wood', { image: asset.image, frame });
      };
      await Promise.allSettled([...icons, chest()]);
    }

    /** 載入採用單張圖示的掉落物。載入期間遭移除時略過更新。 */
    private async applyPickupIcon(billboard: SpriteBillboard, pickup: BattlePickupState): Promise<void> {
      let url: string | undefined;
      if (pickup.kind === BattlePickupKind.Jewel) {
        url = resolveManifestIconUrl(this.manifest, JEWEL_COLOR_META.g.icon) ?? undefined;
      } else if ((pickup.kind === BattlePickupKind.Gear || pickup.kind === BattlePickupKind.Egg || pickup.kind === BattlePickupKind.Ball) && pickup.itemId !== undefined) {
        url = resolveManifestItemIconUrl(this.manifest, pickup.itemId) ?? undefined;
      } else {
        const iconId = pickupIconKey(pickup);
        url = resolveManifestIconUrl(this.manifest, iconId) ?? this.manifest.icons[iconId];
      }
      if (!url) return;
      const hdUrl = resolveHdItemIcon(url);
      const hdIcon = hdUrl ? await loadImage(hdUrl).catch(() => null) : null;
      const icon = hdIcon ?? await loadImage(url);
      if (this.disposed || this.pickupViews.get(pickup.id)?.billboard !== billboard) return;
      // 原圖為 24 像素。高清貼圖沿用原本的世界尺寸和中心點。
      // 品質光柱使用加色混合且排序為 3。讓裝備最後繪製，避免光柱蓋住圖案。
      if (pickup.kind === BattlePickupKind.Gear) billboard.object3d.renderOrder = 4;
      if (hdIcon) billboard.setSmoothIcon(hdIcon, 24);
      else {
        billboard.setTexture(icon);
        billboard.setFrame({ x: 0, y: 0, w: icon.width, h: icon.height, originX: icon.width / 2, originY: icon.height / 2 });
      }
      billboard.object3d.visible = true;
    }

    /** 初始化獨立的掉落物物理世界。場景銷毀後不再保留載入結果。 */
    private loadCosmeticPhysics(): void {
      if (this.cosmeticPhysicsLoading) return;
      this.cosmeticPhysicsLoading = true;
      void BattleCosmeticPhysics.create((x, y) => this.groundHeight(x, y))
        .then((physics) => {
          if (!this.disposed) this.cosmeticPhysics = physics;
        }).catch(() => undefined);
    }

    /** 釋放圖層資源。尚未完成的載入會略過場景更新。 */
    dispose(): void {
      if (this.disposed) return;
      this.disposed = true;
      this.cosmeticPhysics?.clear();
      for (const [id, view] of this.pickupViews) this.removePickupView(id, view);
      this.pickupCoinAtlas?.texture.dispose();
      this.pickupCoinAtlas = undefined;
      this.pickupDisc.dispose();
      this.pickupShadow.dispose();
      this.pickupTextures.clear();
      for (const beam of this.pickupBeams.values()) beam.dispose();
      this.pickupBeams.clear();
    }
  }

  /** 原作 dropGem 依經驗值選擇寶石外觀。 */
  function pickupIconKey(pickup: Pick<BattlePickupState, 'kind' | 'value' | 'gemIcon'>): string {
    return pickup.kind === BattlePickupKind.Gem ? pickup.gemIcon ?? gemIconForValue(pickup.value) : pickup.kind;
  }

  /** 依原作 `dropPickup`（`@653115`）計算高價值掉落（寶石／裝備／卡片／寵物蛋／扭蛋球）之地面光柱色碼。 */
  function pickupBeamColor(pickup: Pick<BattlePickupState, 'kind' | 'quality' | 'cursed'>): number | null {
    // 詛咒寶箱用紫色光柱，遠處也看得出來。
    if (pickup.kind === BattlePickupKind.Chest && pickup.cursed) return CURSED_CHEST_COLOR;
    if (pickup.kind === BattlePickupKind.Shrine) return ALTAR_COLOR;
    if (
      pickup.kind === BattlePickupKind.Jewel ||
      pickup.kind === BattlePickupKind.Gear ||
      pickup.kind === BattlePickupKind.Card ||
      pickup.kind === BattlePickupKind.Egg ||
      pickup.kind === BattlePickupKind.Ball
    ) {
      return getRarityByIndex(Math.max(0, pickup.quality ?? 0)).color;
    }
    return null;
  }

  /** 等待圖示完成解碼，讓呼叫端直接建立貼圖。 */
  async function loadImage(url: string): Promise<HTMLImageElement> {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  }

  return { BattlePickupVisuals, pickupIconKey, pickupBeamColor };
}
