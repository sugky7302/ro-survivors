import * as THREE from 'three';
import {
  loadSpriteAsset, resolveManifestFxTextureUrl, sampleStrAnimation, sharedStrLoader, strAnimationDuration,
  type AssetManifest, type StrAnimationAsset,
} from '@shared/lib/assets';
import type { BattleEvent, BattleZoneState } from '../model/battle-state';

type Point = { readonly x: number; readonly y: number };
type VisualEvent = Extract<BattleEvent, { type: 'fx' }>;
type Visual = { age: number; duration: number; frame: (age: number, opacity: number) => void; dispose: () => void };

const BOLT_DURATION = 450;
const BOLT_OFFSET = 2.2 * 32;
const BOLT_FALL_HEIGHT = 640;
const SOUL_DURATION = 250;
const SOUL_TRAIL_DELAY = 20;
const SOUL_TRAIL_COUNT = 5;
const FIRE_BOLT_FRAMES = Array.from({ length: 6 }, (_, i) => `tex_firebolt${i + 1}`);

/** soul_linker Hu。落下弧線用二次時間，貼圖每 30 ms 換格。 */
export function mageBoltPose(age: number, textureCount: number, direction: number) {
  const progress = THREE.MathUtils.clamp(age / BOLT_DURATION, 0, 1);
  const remaining = 1 - progress * progress;
  return {
    frame: Math.floor(age / 30) % textureCount,
    offset: direction * BOLT_OFFSET * remaining,
    height: BOLT_FALL_HEIGHT * remaining + 30,
    rotation: -Math.atan2(BOLT_FALL_HEIGHT, -BOLT_OFFSET * direction),
    opacity: progress <= 0.92 ? 1 : (1 - progress) / 0.08,
  };
}

/** soul_linker x8。每個粒子都沿同一條曲線延後出發。 */
export function mageSoulPose(source: Point, target: Point, index: number, progress: number) {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const length = Math.hypot(dx, dy) || 1;
  const angle = index % 5 * 2 * Math.PI / 5;
  const arc = Math.sin(Math.PI * progress);
  const lateral = 80 * (1 + index % 5 * 0.1) * arc;
  return {
    x: source.x + dx * progress - (dx * 60 * arc + dy * lateral * Math.cos(angle)) / length,
    y: source.y + dy * progress - (dy * 60 * arc - dx * lateral * Math.cos(angle)) / length,
    height: 45 - 15 * progress + Math.max(-30, lateral * Math.sin(angle) * 0.8),
  };
}

/** 一轉魔法師的短時特效與持續地面特效。外觀素材由既有 manifest 載入。 */
export class MageSkillVisuals {
  private readonly effects: Visual[] = [];
  private readonly walls = new Map<number, Visual>();
  private readonly pendingWalls = new Set<number>();
  private activeWallIds = new Set<number>();
  private readonly wallPositions = new Map<number, Point>();
  private readonly textures = new Map<string | HTMLImageElement | HTMLCanvasElement, THREE.Texture>();
  private readonly str = new Map<string, Promise<StrAnimationAsset>>();
  private readonly loader = new THREE.TextureLoader();
  private readonly cameraBack = new THREE.Vector3();
  private readonly boltRight = new THREE.Vector3();
  private readonly boltUp = new THREE.Vector3();
  private soulIndex = 0;
  private boltIndex = 0;
  private windIndex = 0;
  private disposed = false;

  constructor(
    private readonly group: THREE.Group,
    private readonly manifest: AssetManifest,
    private readonly ground: (x: number, y: number) => number,
    private readonly camera: THREE.Camera,
  ) {}

  add(event: VisualEvent, player: Point): void {
    switch (event.fx) {
      case 'fx_firebolt': this.addBolt(event, FIRE_BOLT_FRAMES); break;
      case 'fx_coldbolt': this.addBolt(event, ['tex_icearrow']); break;
      case 'fx_lightning':
        this.addStr('str_lightning', event, 0.75);
        this.addStr(`str_windhit${this.windIndex++ % 3 + 1}`, event, 0.55);
        break;
      case 'fx_napalm': this.addNapalm(event); break;
      case 'fx_soul_strike': this.addSoul({ x: player.x, y: player.y }, event, this.soulIndex++); break;
      case 'fx_thunderstorm': this.addStr('str_thunderstorm', event, 0.84); break;
    }
  }

  /** soul_linker Fire Wall 的每個火焰格各自播放 STR，跟隨模擬位置與存活時間。 */
  syncWalls(zones: readonly BattleZoneState[], dt: number, opacity: number): void {
    this.activeWallIds = new Set(zones.filter((zone) => zone.skillId === 'fire_wall').map((zone) => zone.id));
    for (const [id, wall] of this.walls) {
      if (this.activeWallIds.has(id)) continue;
      wall.dispose();
      this.walls.delete(id);
    }
    for (const zone of zones) {
      if (!this.activeWallIds.has(zone.id)) continue;
      this.wallPositions.set(zone.id, zone);
      const wall = this.walls.get(zone.id);
      if (wall) {
        wall.frame(wall.age % wall.duration, opacity);
        wall.age += dt;
      } else if (!this.pendingWalls.has(zone.id)) {
        this.pendingWalls.add(zone.id);
        void this.loadStr(zone.id % 2 ? 'str_firewall1' : 'str_firewall2').then((asset) => {
          if (!this.disposed && this.activeWallIds.has(zone.id)) {
            this.walls.set(zone.id, this.makeStr(asset, () => this.wallPositions.get(zone.id) ?? zone, 1.26));
          }
        }).catch(() => undefined);
      }
    }
    for (const id of this.wallPositions.keys()) {
      if (this.activeWallIds.has(id)) continue;
      this.wallPositions.delete(id);
      this.pendingWalls.delete(id);
    }
  }

  hasWall(id: number): boolean {
    return this.walls.has(id);
  }

  update(dt: number, opacity: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const effect = this.effects[i]!;
      if (effect.age >= effect.duration) {
        effect.dispose();
        this.effects.splice(i, 1);
      } else {
        effect.frame(effect.age, opacity);
        effect.age += dt;
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const effect of this.effects) effect.dispose();
    for (const wall of this.walls.values()) wall.dispose();
    for (const texture of this.textures.values()) texture.dispose();
    this.effects.length = 0;
    this.walls.clear();
    this.textures.clear();
    this.str.clear();
    this.wallPositions.clear();
    this.pendingWalls.clear();
  }

  private sprite(blending: THREE.Blending): THREE.Sprite {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, blending }));
    sprite.visible = false;
    this.group.add(sprite);
    return sprite;
  }

  private removeSprites(sprites: readonly THREE.Sprite[]): void {
    for (const sprite of sprites) {
      sprite.removeFromParent();
      sprite.material.dispose();
    }
  }

  private fileTexture(id: string): THREE.Texture | null {
    const url = resolveManifestFxTextureUrl(this.manifest, id);
    if (!url) return null;
    let texture = this.textures.get(url);
    if (!texture) {
      texture = this.loader.load(url);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.textures.set(url, texture);
    }
    return texture;
  }

  private place(sprite: THREE.Sprite, x: number, y: number, height: number): void {
    sprite.position.set(x, this.ground(x, y) + height, y);
  }

  private addBolt(point: Point, frames: readonly string[]): void {
    const textures = frames.map((id) => this.fileTexture(id)).filter((texture) => texture !== null);
    if (!textures.length) return;
    const sprite = this.sprite(THREE.AdditiveBlending);
    const direction = this.boltIndex++ % 2 ? 1 : -1;
    sprite.material.depthTest = false;
    this.effects.push({
      age: 0,
      duration: BOLT_DURATION,
      frame: (age, opacity) => {
        const pose = mageBoltPose(age, textures.length, direction);
        const texture = textures[pose.frame]!;
        const image = texture.image as HTMLImageElement | undefined;
        sprite.visible = Boolean(image);
        sprite.material.map = texture;
        sprite.material.opacity = pose.opacity * opacity;
        if (image) sprite.scale.set(0.55 * image.width, 0.55 * image.height, 1);
        // 原作 placeOverlay：整個箭術在落點的投影平面上位移與旋轉。
        sprite.material.rotation = pose.rotation;
        this.boltRight.setFromMatrixColumn(this.camera.matrixWorld, 0);
        this.boltUp.setFromMatrixColumn(this.camera.matrixWorld, 1);
        sprite.position.set(point.x, this.ground(point.x, point.y), point.y);
        sprite.position.addScaledVector(this.boltRight, pose.offset).addScaledVector(this.boltUp, pose.height);
      },
      dispose: () => this.removeSprites([sprite]),
    });
  }

  private loadStr(id: string): Promise<StrAnimationAsset> {
    let pending = this.str.get(id);
    if (!pending) {
      pending = sharedStrLoader.loadAnimation(this.manifest, id);
      this.str.set(id, pending);
    }
    return pending;
  }

  private addStr(id: string, point: Point, scale: number): void {
    void this.loadStr(id).then((asset) => {
      if (!this.disposed) this.effects.push(this.makeStr(asset, () => point, scale));
    }).catch(() => undefined);
  }

  private makeStr(asset: StrAnimationAsset, anchor: () => Point, scale: number): Visual {
    const sprites = asset.data.layers.map(() => {
      const sprite = this.sprite(THREE.NormalBlending);
      sprite.name = asset.id;
      return sprite;
    });
    return {
      age: 0,
      duration: Math.max(1, strAnimationDuration(asset.data) * 1000),
      frame: (age, opacity) => {
        const point = anchor();
        const poses = sampleStrAnimation(asset.data, age / 1000);
        const back = this.camera.getWorldDirection(this.cameraBack).negate();
        const horizontal = Math.hypot(back.x, back.z);
        const ground = this.ground(point.x, point.y);
        for (const [i, sprite] of sprites.entries()) {
          const pose = poses[i];
          const image = pose && asset.images[i]?.[pose.texture];
          sprite.visible = Boolean(pose?.visible && image);
          if (!pose || !image || !sprite.visible) continue;
          let texture = this.textures.get(image);
          if (!texture) {
            texture = new THREE.Texture(image);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.needsUpdate = true;
            this.textures.set(image, texture);
          }
          sprite.material.map = texture;
          sprite.material.rotation = -pose.rotation;
          sprite.material.blending = pose.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
          sprite.material.opacity = pose.opacity * opacity;
          sprite.material.color.setHex(pose.color);
          // 原作 sG / emit 從特效落點取地形高度，再沿相機右向與直立軸展開。
          const offsetX = pose.x * scale / Math.max(horizontal, 0.001);
          sprite.position.set(
            point.x + back.x * 28 + back.z * offsetX,
            ground + back.y * 28 - pose.y * scale / Math.max(0.5, horizontal),
            point.y + back.z * 28 - back.x * offsetX,
          );
          sprite.scale.set(pose.width * scale, pose.height * scale, 1);
        }
      },
      dispose: () => this.removeSprites(sprites),
    };
  }

  private addNapalm(event: VisualEvent): void {
    const geometry = new THREE.RingGeometry(0.78, 1, 32);
    const material = new THREE.MeshBasicMaterial({
      color: 0xc8a8ff, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pulse = new THREE.Mesh(geometry, material);
    pulse.rotation.x = -Math.PI / 2;
    pulse.position.set(event.x, this.ground(event.x, event.y) + 4, event.y);
    this.group.add(pulse);
    const texture = this.fileTexture('tex_alpha_down');
    const sparks = texture ? Array.from({ length: 10 }, () => this.sprite(THREE.AdditiveBlending)) : [];
    this.effects.push({
      age: 0,
      duration: 380,
      frame: (age, opacity) => {
        const progress = age / 380;
        pulse.scale.setScalar(Math.max(30, event.radius) * (0.25 + 0.75 * progress));
        material.opacity = Math.max(0, 1 - age / 300) * opacity;
        for (const [i, spark] of sparks.entries()) {
          const angle = i * 2.4;
          const distance = (0.8 + i / 10 * 0.8) * event.radius * progress;
          spark.visible = Boolean(texture?.image);
          spark.material.map = texture;
          spark.material.color.setHex(0xe0caff);
          spark.material.opacity = (1 - progress) * opacity;
          spark.scale.setScalar(14 - 10 * progress);
          this.place(spark, event.x + Math.cos(angle) * distance, event.y + Math.sin(angle) * distance, 20 + 24 * progress);
        }
      },
      dispose: () => {
        pulse.removeFromParent();
        geometry.dispose();
        material.dispose();
        this.removeSprites(sparks);
      },
    });
  }

  private addSoul(source: Point, target: Point, index: number): void {
    const path = this.manifest.sprites['fx_particle1'];
    if (!path) return;
    void loadSpriteAsset(path).then((asset) => {
      if (this.disposed) return;
      const first = asset.data.actions['a0']?.dirs[0]?.[0];
      const rect = first === undefined ? undefined : asset.data.frames[typeof first === 'number' ? first : first[0]!];
      if (!rect) return;
      let texture = this.textures.get(asset.image);
      if (!texture) {
        const [x = 0, y = 0, width = 0, height = 0] = rect;
        texture = new THREE.Texture(asset.image);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.repeat.set(width / asset.image.width, height / asset.image.height);
        texture.offset.set(x / asset.image.width, 1 - (y + height) / asset.image.height);
        texture.needsUpdate = true;
        this.textures.set(asset.image, texture);
      }
      const sprites = Array.from({ length: SOUL_TRAIL_COUNT }, (_, i) =>
        this.sprite(i === 0 ? THREE.NormalBlending : THREE.AdditiveBlending));
      for (const sprite of sprites) {
        sprite.material.map = texture;
        sprite.material.color.setHex(0xdfe6ff);
      }
      this.effects.push({
        age: 0,
        duration: SOUL_DURATION + (SOUL_TRAIL_COUNT - 1) * SOUL_TRAIL_DELAY,
        frame: (age, opacity) => {
          for (const [i, sprite] of sprites.entries()) {
            const progress = (age - i * SOUL_TRAIL_DELAY) / SOUL_DURATION;
            sprite.visible = progress > 0 && progress < 1;
            if (!sprite.visible) continue;
            const pose = mageSoulPose(source, target, index, progress);
            const size = 64 * (1 + 3 * progress) * (1 - i * 0.12);
            sprite.scale.set(size, size, 1);
            sprite.material.opacity = (1 - i * 0.17) * opacity;
            this.place(sprite, pose.x, pose.y, pose.height);
          }
        },
        dispose: () => this.removeSprites(sprites),
      });
    }).catch(() => undefined);
  }
}
