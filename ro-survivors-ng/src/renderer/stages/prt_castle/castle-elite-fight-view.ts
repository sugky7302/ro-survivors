import { composePaperdollLayers } from '../../sprites/paperdoll-layers';
import * as THREE from 'three';
import type { EliteRole, StoryActorPose, StoryFrame, BattleEvent, CharacterLook } from '@game/presentation';
import type { StageView } from '../stage-view';
import { SpriteBillboard, spriteFrameRect } from '../../sprites/sprite-billboard';
import type { AssetManifest } from '../../resources/manifest.types';
import type { PaperdollEquipmentAssets, PaperdollEquipmentLook } from '../../resources/paperdoll.types';
import type { SpriteAsset } from '../../resources/sprite.types';
import type { StrAnimationAsset } from '../../resources/str.types';
import type { BattleRenderServices } from '../../scene/battle-render-services';

/** 綁定城堡演出的畫面依賴。各場景分別建立及釋放實例。 */
export function bindCastleEliteFightView(services: BattleRenderServices) {
  const {
    getMonster, loadSpriteAsset, resolveManifestSpritePath, sampleStrAnimation,
    selectEquipmentAttackAction, sharedStrLoader, strAnimationDuration,
  } = services;

  const LOOKS: Record<EliteRole, CharacterLook & Pick<PaperdollEquipmentLook, 'weapon' | 'shield'>> = {
    paladin: { gender: 'm', hair: 1, hairColor: 6, cloth: 0, weapon: 1101, shield: 2101 },
    professor: { gender: 'f', hair: 7, hairColor: 5, cloth: 0, weapon: 1601 },
    high_priest: { gender: 'm', hair: 10, hairColor: 0, cloth: 0, weapon: 1501 },
    sniper: { gender: 'f', hair: 12, hairColor: 3, cloth: 0, weapon: 1701 },
  };
  const STR_KEYS = [
    'str_lightning', 'str_angelus', 'str_guardstance', 'str_cross',
    'str_meteor1', 'str_meteor2', 'str_meteor3', 'str_meteor4',
  ];
  const HIGH_ORC_SCALE = (getMonster('high_orc')?.scale ?? 1) * 1.5;

  /** 演出佇列的 STR 事件。 */
  type CastleStr = Extract<BattleEvent, { type: 'castle_str' }>;
  /** 演出佇列的箭矢軌跡事件。 */
  type CastleArrow = Extract<BattleEvent, { type: 'castle_arrow' }>;
  /** 由本場景持有並釋放的箭矢網格。 */
  type ArrowMesh = THREE.Mesh<THREE.ConeGeometry, THREE.MeshBasicMaterial>;

  /** 演員已載入的身體、紙娃娃及裝備圖層。 */
  interface ActorAppearance {
    readonly body: SpriteAsset;
    readonly head?: SpriteAsset;
    readonly equipment?: PaperdollEquipmentAssets;
  }

  /** 從紙娃娃裝備取出攻擊姿勢，供精銳演員播放。 */
  function actorAction(actor: StoryActorPose, paperdoll: boolean, equipment?: PaperdollEquipmentAssets): string {
    if (!paperdoll) return actor.action;
    if (actor.action === 'attack') return selectEquipmentAttackAction(equipment);
    return actor.action === 'idle' && (equipment?.weapon || equipment?.shield) ? 'ready' : actor.action;
  }

  /** 城堡的演出用演員與特效。所有物件都留在渲染場景。 */
  class CastleEliteFightView implements StageView {
    private readonly group = new THREE.Group();
    private readonly appearances = new Map<StoryActorPose['kind'], ActorAppearance>();
    private readonly billboards = new Map<string, SpriteBillboard[]>();
    private readonly strAssets = new Map<string, StrAnimationAsset>();
    private readonly textures = new Map<HTMLImageElement, THREE.Texture>();
    private readonly effects: {
      readonly event: CastleStr; readonly ageLimit: number; readonly asset: StrAnimationAsset;
      readonly sprites: THREE.Sprite[]; ageMs: number;
    }[] = [];
    private readonly arrows: { readonly event: CastleArrow; readonly mesh: ArrowMesh; ageMs: number }[] = [];
    private disposed = false;

    /** 掛載本場過場群組並開始預熱演員與 STR 素材。 */
    constructor(
      scene: THREE.Scene,
      manifest: AssetManifest,
      loadPaperdoll: (look: CharacterLook, parts: PaperdollEquipmentLook) => Promise<ActorAppearance | null>,
      private readonly heightAt: (x: number, y: number) => number,
    ) {
      scene.add(this.group);
      for (const bodyKey of Object.keys(LOOKS) as EliteRole[]) {
        const { weapon, shield, ...look } = LOOKS[bodyKey];
        this.loadAppearance(bodyKey, loadPaperdoll(look, { bodyKey, gender: look.gender, weapon, shield }));
      }
      for (const kind of ['high_orc', 'orc_warrior', 'orc_lady'] as const) {
        const path = resolveManifestSpritePath(manifest, kind);
        if (path) this.loadAppearance(kind, loadSpriteAsset(path).then((body) => ({ body })));
      }
      for (const key of STR_KEYS) {
        void sharedStrLoader.loadAnimation(manifest, key).then((asset) => {
          if (!this.disposed) this.strAssets.set(key, asset);
        }).catch(() => undefined);
      }
    }

    /** 依場景的事件順序加入箭矢與 STR。素材未就緒時讓共用效果層接手。 */
    handleEvent(event: BattleEvent): boolean {
      if (event.type === 'castle_str') return this.addStr(event);
      if (event.type !== 'castle_arrow') return false;
      this.addArrow(event);
      return true;
    }

    /** 更新演員及仍在播放的城堡效果。 */
    render(frame: StoryFrame | undefined, camera: THREE.Camera, fxOpacity: number, dtMs: number): void {
      const actors = frame?.actors ?? [];
      const ids = new Set(actors.map(({ id }) => id));
      for (const [id, layers] of this.billboards) {
        if (!ids.has(id)) this.removeActor(id, layers);
      }
      for (const actor of actors) this.renderActor(actor, camera);
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const effect = this.effects[i]!;
        if (effect.ageMs >= effect.ageLimit) {
          this.removeEffect(effect.sprites);
          this.effects.splice(i, 1);
          continue;
        }
        this.renderStr(effect.event, effect.asset, effect.sprites, effect.ageMs / 1000, fxOpacity);
        effect.ageMs += dtMs;
      }
      for (let i = this.arrows.length - 1; i >= 0; i--) {
        const arrow = this.arrows[i]!;
        if (arrow.ageMs >= arrow.event.durationMs) {
          this.removeArrow(arrow.mesh);
          this.arrows.splice(i, 1);
          continue;
        }
        const { x, y, targetX, targetY, durationMs } = arrow.event;
        const t = arrow.ageMs / durationMs;
        const px = THREE.MathUtils.lerp(x, targetX, t);
        const py = THREE.MathUtils.lerp(y, targetY, t);
        arrow.mesh.position.set(px, this.heightAt(px, py) + 32, py);
        arrow.mesh.material.opacity = fxOpacity;
        arrow.ageMs += dtMs;
      }
    }

    /** 使用已載入的 STR 建立效果，讓呼叫端可判斷是否需回退。 */
    addStr(event: CastleStr): boolean {
      const asset = this.strAssets.get(event.strKey);
      if (!asset) return false;
      const sprites = asset.data.layers.map(() => {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, transparent: true }));
        this.group.add(sprite);
        return sprite;
      });
      this.effects.push({ event, asset, sprites, ageMs: 0, ageLimit: strAnimationDuration(asset.data) * 1000 });
      return true;
    }

    /** 建立能沿世界座標前進並自動過期的箭矢。 */
    addArrow(event: CastleArrow): void {
      const mesh = new THREE.Mesh(
        new THREE.ConeGeometry(3, 36, 6),
        new THREE.MeshBasicMaterial({ color: 0xffdf92, transparent: true, depthWrite: false }),
      );
      const direction = new THREE.Vector3(event.targetX - event.x, 0, event.targetY - event.y).normalize();
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      this.group.add(mesh);
      this.arrows.push({ event, mesh, ageMs: 0 });
    }

    /** 釋放場景物件，並拒絕尚未完成的素材載入結果。 */
    dispose(): void {
      if (this.disposed) return;
      this.disposed = true;
      for (const [id, layers] of this.billboards) this.removeActor(id, layers);
      for (const { sprites } of this.effects) this.removeEffect(sprites);
      for (const { mesh } of this.arrows) this.removeArrow(mesh);
      for (const texture of this.textures.values()) texture.dispose();
      this.group.removeFromParent();
    }

    /** 素材就緒時登記外觀，卸載後略過結果。 */
    private loadAppearance(kind: StoryActorPose['kind'], pending: Promise<ActorAppearance | null>): void {
      void pending.then((appearance) => {
        if (!this.disposed && appearance) this.appearances.set(kind, appearance);
      }).catch(() => undefined);
    }

    /** 依演員姿勢與鏡頭更新紙娃娃各圖層。 */
    private renderActor(actor: StoryActorPose, camera: THREE.Camera): void {
      const appearance = this.appearances.get(actor.kind);
      if (!appearance) return;
      const { body, head, equipment } = appearance;
      const paperdoll = actor.kind in LOOKS;
      const octant = Math.round(Math.atan2(actor.facingY, actor.facingX) / (Math.PI / 4));
      const direction = ((paperdoll ? octant + 6 : octant) + 8) % 8;
      const action = actorAction(actor, paperdoll, equipment);
      const animation = body.data.actions[action] ?? body.data.actions['idle'];
      const tick = Math.floor(actor.actionMs / (animation?.delay ?? 100));
      const dirs = animation?.dirs;
      const length = dirs?.[direction % dirs.length]?.length ?? 1;
      const frameTick = action === 'idle' || action === 'ready' ? 0 : Math.min(tick, length - 1);
      const layers = composePaperdollLayers(body, head, equipment, action, direction, frameTick);
      const billboards = this.billboards.get(actor.id) ?? [];
      this.billboards.set(actor.id, billboards);
      const ground = this.heightAt(actor.x, actor.y);
      layers.forEach(({ asset, entry, dx, dy }, index) => {
        const data = asset.data.frames[entry[0]];
        if (!data) return;
        const frame = spriteFrameRect(data);
        let billboard = billboards[index];
        if (!billboard) {
          billboard = new SpriteBillboard(asset.image);
          billboards[index] = billboard;
          this.group.add(billboard.object3d);
        }
        billboard.setTexture(asset.image);
        billboard.setFrame({ ...frame, originX: frame.originX - dx, originY: frame.originY - dy });
        const mesh = billboard.object3d;
        mesh.renderOrder = 3 + index;
        mesh.visible = true;
        mesh.position.set(actor.x, ground + 2, actor.y);
        if (actor.kind === 'high_orc') mesh.scale.setScalar(HIGH_ORC_SCALE);
        billboard.faceCamera(camera);
      });
      for (const billboard of billboards.slice(layers.length)) billboard.object3d.visible = false;
    }

    /** 依過場時間取樣 STR 圖層，並套用目前特效透明度。 */
    private renderStr(event: CastleStr, asset: StrAnimationAsset, sprites: THREE.Sprite[], seconds: number, opacity: number): void {
      const scale = event.radius / 80;
      const ground = this.heightAt(event.x, event.y);
      const poses = sampleStrAnimation(asset.data, seconds);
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
        const material = sprite.material;
        if (material.map !== texture) {
          material.map = texture;
          material.needsUpdate = true;
        }
        material.rotation = pose.rotation;
        material.blending = pose.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
        material.opacity = pose.opacity * opacity;
        material.color.setHex(pose.color);
        sprite.position.set(event.x + pose.x * scale, ground + 32 - pose.y * scale, event.y);
        sprite.scale.set(pose.width * scale, pose.height * scale, 1);
      }
    }

    /** 卸下離場演員並釋放這個演員的圖層。 */
    private removeActor(id: string, layers: SpriteBillboard[]): void {
      for (const layer of layers) {
        layer.object3d.removeFromParent();
        layer.dispose();
      }
      this.billboards.delete(id);
    }

    /** 釋放已結束 STR 的物件，讓共用貼圖可供後續效果使用。 */
    private removeEffect(sprites: THREE.Sprite[]): void {
      for (const sprite of sprites) {
        sprite.removeFromParent();
        sprite.material.dispose();
      }
    }

    /** 從過場群組移除箭矢並釋放其幾何與材質。 */
    private removeArrow(mesh: ArrowMesh): void {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  return { CastleEliteFightView };
}
