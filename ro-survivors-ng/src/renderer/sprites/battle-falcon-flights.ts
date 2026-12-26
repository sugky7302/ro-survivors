import { getSpriteFrameEntry } from './paperdoll-layers';
import { paperdollDirection } from './paperdoll-animation';
import type { BattleEvent, BattleState, FalconFlightEvent } from '@game/presentation';
import { paperdollFrameRect, placePaperdollBillboard, type PlayerPaperdollTextures } from './paperdoll-billboard';
import { SpriteBillboard } from './sprite-billboard';
import type { PaperdollLayer } from '../resources/paperdoll.types';
import type { SpriteAsset } from '../resources/sprite.types';
import type { Camera, Scene } from 'three';
import type { BattleRenderServices } from '../scene/battle-render-services';

/** 綁定獵鷹的畫面依賴。各場景分別建立及釋放實例。 */
export function bindBattleFalconFlights(services: BattleRenderServices) {
  const { FALCON_RETURN_MS } = services;

  const SHOULDER_LIFT = 82;

  /** 描述一個平面位置。飛行和角色共用同一組世界座標。 */
  interface Point {
    readonly x: number;
    readonly y: number;
  }

  /** 三個飛行階段共用的位置、方向與精靈抬升值。 */
  interface FalconPose extends Point {
    readonly phase: 'out' | 'dive' | 'back';
    readonly lift: number;
    readonly dx: number;
    readonly dy: number;
    readonly progress: number;
  }

  /** 在加速與減速兩段使用相同的緩動曲線。 */
  function ease(progress: number): number {
    return progress < 0.5 ? 2 * progress ** 2 : 1 - (-2 * progress + 2) ** 2 / 2;
  }

  /** 依模擬時間取樣上游飛行曲線。俯衝在每段開始時碰觸落點。 */
  function falconFlightPose(t: number, flight: FalconFlightEvent, target: Point, home: Point): FalconPose | null {
    const { from, outMs, stayMs, dives } = flight;
    if (t < outMs) {
      const progress = ease(Math.max(0, t) / outMs);
      return {
        phase: 'out', x: from.x + (target.x - from.x) * progress, y: from.y + (target.y - from.y) * progress,
        lift: SHOULDER_LIFT + 46 * Math.sin(Math.PI * progress) - 28 * progress,
        dx: target.x - from.x, dy: target.y - from.y, progress,
      };
    }
    if (t < outMs + stayMs) {
      const span = stayMs / dives;
      const progress = ((t - outMs) % span) / span;
      return {
        phase: 'dive', x: target.x, y: target.y, lift: 18 + 34 * Math.sin(Math.PI * progress) ** 0.7,
        dx: target.x - from.x, dy: target.y - from.y, progress,
      };
    }
    if (t >= outMs + stayMs + FALCON_RETURN_MS) return null;
    const progress = ease((t - outMs - stayMs) / FALCON_RETURN_MS);
    return {
      phase: 'back', x: target.x + (home.x - target.x) * progress, y: target.y + (home.y - target.y) * progress,
      lift: SHOULDER_LIFT - 28 + 28 * progress + 40 * Math.sin(Math.PI * progress),
      dx: home.x - target.x, dy: home.y - target.y, progress,
    };
  }

  /** 飛行圖層保留獨立目標點，供目標死亡後繼續返航。 */
  interface ActiveFalcon {
    readonly flight: FalconFlightEvent;
    readonly billboard: SpriteBillboard;
    target: Point;
  }

  /** 繪製戰鬥中的獵鷹。只使用模擬時鐘，暫停時飛行也停在原處。 */
  class BattleFalconFlights {
    private readonly flying = new Set<ActiveFalcon>();

    /** 接到角色肩上圖層時，以場景相同的地形高度與鏡頭放置精靈。 */
    constructor(
      private readonly scene: Scene,
      private readonly groundAt: (x: number, y: number) => number,
    ) {}

    /** 套用當幀飛行事件，回傳是否必須暫時省略肩上圖層。 */
    render(
      state: BattleState, asset: SpriteAsset, events: readonly BattleEvent[], shoulder: PaperdollLayer | undefined,
      camera: Camera, cameraYaw: number, textures: PlayerPaperdollTextures,
    ): boolean {
      for (const event of events) {
        if (event.type !== 'falcon_flight') continue;
        const billboard = new SpriteBillboard(asset.image, 1);
        billboard.object3d.name = 'falcon-flight';
        billboard.object3d.renderOrder = 15;
        this.scene.add(billboard.object3d);
        this.flying.add({ flight: event, billboard, target: event.target });
      }
      for (const view of this.flying) {
        const { flight, billboard } = view;
        const target = state.monsters.find((monster) => monster.id === flight.targetId && monster.hp > 0);
        if (target) view.target = { x: target.x, y: target.y };
        const pose = falconFlightPose(state.wave.elapsedMs - flight.elapsedMs, flight, view.target, state.player);
        if (!pose) {
          billboard.object3d.removeFromParent();
          billboard.dispose();
          this.flying.delete(view);
          continue;
        }
        const dir = paperdollDirection(pose.dx, pose.dy, cameraYaw);
        const action = pose.phase === 'dive' ? 'land' : 'glide';
        const length = asset.data.actions[action]?.dirs[dir]?.length ?? 1;
        const index = pose.phase === 'dive' ? Math.min(length - 1, Math.floor(pose.progress * length)) : 0;
        const entry = getSpriteFrameEntry(asset.data, action, dir, index);
        const frame = entry ? asset.data.frames[entry[0]] : undefined;
        if (!frame) continue;
        const blend = pose.phase === 'back' && shoulder ? pose.progress : 0;
        const dx = (shoulder?.dx ?? 0) * blend;
        const dy = -pose.lift * (1 - blend) + (shoulder?.dy ?? 0) * blend;
        textures.draw(billboard, asset, paperdollFrameRect(frame, dx, dy));
        placePaperdollBillboard(billboard.object3d, camera, pose.x, this.groundAt(pose.x, pose.y), pose.y, 10);
      }
      return this.flying.size > 0;
    }

    /** 視角離場、減少動態效果或重播回跳時，移除所有尚未返航的圖層。 */
    clear(): void {
      for (const { billboard } of this.flying) {
        billboard.object3d.removeFromParent();
        billboard.dispose();
      }
      this.flying.clear();
    }
  }

  return { falconFlightPose, BattleFalconFlights };
}
