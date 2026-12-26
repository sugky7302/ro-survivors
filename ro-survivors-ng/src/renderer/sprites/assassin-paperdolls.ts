import type { MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import type { AssassinFx } from '../effects/skills/assassin-fx-art';
import type { SpriteAsset } from '../resources/sprite.types';
import type { PaperdollEquipmentAssets } from '../resources/paperdoll.types';
import { composePaperdollLayers } from './paperdoll-layers';
import { paperdollAnimationFrame, paperdollDirection } from './paperdoll-animation';
import { paperdollFrameRect, placePaperdollBillboard } from './paperdoll-billboard';
import { SpriteBillboard } from './sprite-billboard';

/** 只讀取分身需要的身體、頭部與裝備圖集。 */
interface EchoAppearance {
  readonly body: SpriteAsset;
  readonly head?: SpriteAsset;
  readonly equipment?: PaperdollEquipmentAssets;
}

/** 每個分身槽位保留自己的圖集、朝向和接觸時刻。 */
interface EchoPose {
  readonly event: AssassinFx;
  readonly born: number;
  readonly layers: Map<string, SpriteBillboard>;
}

/** 用正式角色圖集繪製刺客分身。每場最多保留左右分身及一具紅影。 */
export class AssassinPaperdolls {
  private readonly poses = new Map<string, EchoPose>();

  /** 重用場景的地形與相機查詢。分身不修改玩家紙娃娃的貼圖或動作狀態。 */
  constructor(
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    private readonly ground: (x: number, y: number) => number | undefined,
    private readonly cameraYaw: () => number,
  ) {}

  /** 接收模擬器的落點。八方音速末刀同時更新兩側分身。 */
  add(event: AssassinFx, now: number): void {
    const echo = event.assassinEcho;
    if (!echo) return;
    const previous = this.poses.get(echo.lane);
    this.poses.set(echo.lane, { event, born: now, layers: previous?.layers ?? new Map() });
    if (echo.finale) {
      const opposite = echo.lane === 'right' ? 'left' : 'right';
      this.add({ ...event, assassinEcho: { ...echo, lane: opposite, finale: undefined,
        x: 2 * event.x - echo.x, y: 2 * event.y - echo.y } }, now);
    }
  }

  /** 使用單局的呈現時鐘。減少動態時只顯示已抵達的分身和斬擊姿勢。 */
  update(appearance: EchoAppearance | null, now: number, reduced: boolean, hidden: boolean): void {
    for (const [lane, pose] of this.poses) {
      const { event, born, layers } = pose;
      for (const layer of layers.values()) layer.object3d.visible = false;
      const age = now - born;
      const windup = event.assassinEcho!.windingMs ?? 0;
      const duration = windup ? windup + 90 : lane === 'red' ? 235 : 145;
      if (age >= duration) {
        for (const layer of layers.values()) layer.dispose();
        this.poses.delete(lane);
        continue;
      }
      if (!appearance || hidden) continue;
      const echo = event.assassinEcho!;
      const progress = !windup || reduced ? 1 : 1 - (1 - Math.min(age / windup, 1)) ** 2;
      const x = echo.fromX + (echo.x - echo.fromX) * progress;
      const y = echo.fromY + (echo.y - echo.fromY) * progress;
      const { body, head, equipment } = appearance;
      const direction = paperdollDirection(event.x - x, event.y - y, this.cameraYaw());
      const action = windup ? 'walk' : 'attack';
      const frame = paperdollAnimationFrame(body.data, action, direction, windup ? age : 87 + (reduced ? 0 : age * 0.72), 190, Boolean(windup));
      const parts = composePaperdollLayers(body, head, equipment, action, direction, frame);
      const opacity = (lane === 'red' ? 0.75 : 0.66) * (windup ? 0.86 : 1 - age / duration);
      const color = lane === 'red' ? 0xff1645 : lane === 'right' ? 0xb990ff : 0xffba53;
      for (const [i, { role, asset, entry, dx, dy }] of parts.entries()) {
        const rect = asset.data.frames[entry[0]];
        if (!rect) continue;
        let layer = layers.get(role);
        if (!layer) {
          layer = new SpriteBillboard(document.createElement('canvas'), 1.26);
          this.scene.add(layer.object3d);
          layers.set(role, layer);
          const material = layer.object3d.material as MeshBasicMaterial;
          // 提亮暗色裝備，讓左右分身在滿場怪物和石地上仍保有角色輪廓。
          material.onBeforeCompile = shader => {
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
              '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, diffuse, 0.42);');
          };
        }
        layer.setTexture(asset.image);
        layer.setFrame(paperdollFrameRect(rect, dx, dy));
        const mesh = layer.object3d;
        placePaperdollBillboard(mesh, this.camera, x, this.ground(x, y) ?? 0, y, i);
        mesh.visible = true;
        // 畫在頭目預警之前，且不會因地形深度裁掉身體下半部。
        mesh.renderOrder = 0.94 + i * 0.003;
        const material = mesh.material as MeshBasicMaterial;
        material.depthTest = false;
        material.color.setHex(color);
        material.opacity = opacity;
      }
    }
  }

  /** 回收所有分身的幾何、材質及圖集引用。 */
  dispose(): void {
    for (const pose of this.poses.values()) for (const layer of pose.layers.values()) layer.dispose();
    this.poses.clear();
  }
}
