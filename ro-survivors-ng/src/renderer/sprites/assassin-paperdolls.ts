import type { MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import type { AssassinFx } from '../effects/skills/assassin-fx-art';
import type { SpriteAsset } from '../resources/sprite.types';
import type { PaperdollEquipmentAssets } from '../resources/paperdoll.types';
import { composePaperdollLayers } from './paperdoll-layers';
import { paperdollAnimationFrame, paperdollDirection } from './paperdoll-animation';
import { paperdollFrameRect, placePaperdollBillboard, type PlayerPaperdollTextures } from './paperdoll-billboard';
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
  readonly trailDelayMs?: number;
  readonly layers: Map<string, SpriteBillboard>;
}

/** 用正式角色圖集繪製刺客分身。每場保留八方分身、一道紅影及最多三道紅影殘像。 */
export class AssassinPaperdolls {
  private readonly poses = new Map<string, EchoPose>();

  /** 重用場景的地形與相機查詢。分身不修改玩家紙娃娃的貼圖或動作狀態。 */
  constructor(
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    private readonly ground: (x: number, y: number) => number | undefined,
    private readonly cameraYaw: () => number,
    private readonly textures: PlayerPaperdollTextures,
  ) {}

  /** 接收模擬器的落點。八方音速各刀獨立淡出，避免同側新刀提前清除前一刀。 */
  add(event: AssassinFx, now: number): void {
    const echo = event.assassinEcho;
    if (!echo) return;
    const key = event.fx === 'fx_cross_sonic' ? 'sonic:' + (echo.strikeIndex ?? 0) : echo.lane;
    const previous = this.poses.get(key);
    this.poses.set(key, { event, born: now, layers: previous?.layers ?? new Map() });
    if (echo.lane === 'red' && echo.windingMs) {
      for (const delay of [32, 65, 98]) {
        const key = 'red:' + delay;
        this.poses.set(key, { event, born: now, trailDelayMs: delay, layers: this.poses.get(key)?.layers ?? new Map() });
      }
    }
  }

  /** 使用單局的呈現時鐘。減少動態時只顯示已抵達的分身和斬擊姿勢。 */
  update(appearance: EchoAppearance | null, now: number, reduced: boolean, hidden: boolean, lowQuality: boolean): void {
    for (const [lane, pose] of this.poses) {
      const { event, born, layers, trailDelayMs = 0 } = pose;
      for (const layer of layers.values()) layer.object3d.visible = false;
      const age = now - born;
      const echo = event.assassinEcho!;
      const sonic = event.fx === 'fx_cross_sonic';
      const step = echo.strikeIndex ?? 0;
      const windup = echo.windingMs ?? 0;
      const duration = sonic ? (step === 7 ? 260 : 224) : windup ? windup + (trailDelayMs ? 105 : 90) : 285;
      if (age >= duration) {
        for (const layer of layers.values()) layer.dispose();
        this.poses.delete(lane);
        continue;
      }
      if (!appearance || hidden || (trailDelayMs && (reduced || lowQuality || age < trailDelayMs + 18))) continue;
      const poseAge = Math.max(0, age - trailDelayMs);
      const dashMs = Math.max(22, 57 - step * 5);
      const progress = sonic ? 0.32 * (reduced ? 1 : Math.min(poseAge / dashMs, 1))
        : reduced || !windup ? 1 : Math.min(poseAge / windup, 1);
      const x = echo.fromX + (echo.x - echo.fromX) * progress;
      const y = echo.fromY + (echo.y - echo.fromY) * progress;
      const { body, head, equipment } = appearance;
      const direction = paperdollDirection(event.x - x, event.y - y, this.cameraYaw());
      const action = windup ? 'walk' : 'attack';
      const frozen = sonic && step === 7 && age < 58;
      const frame = paperdollAnimationFrame(body.data, action, direction,
        windup ? poseAge : 87 + (reduced || frozen ? 0 : age * 0.72), 190, Boolean(windup));
      const parts = composePaperdollLayers(body, head, equipment, action, direction, frame);
      const hold = step === 7 ? 158 : 150;
      const opacity = sonic ? 0.96 * (1 - Math.max(0, age - hold) / (duration - hold))
        : trailDelayMs ? (0.62 - trailDelayMs / 275) * Math.min(1, (duration - age) / 100)
        : (lane === 'red' ? 0.83 : 0.66) * (windup ? 0.9 : 1 - age / duration);
      const color = sonic ? 0xffffff : trailDelayMs ? 0xe34767 : 0xff1645;
      for (const [i, { role, asset, entry, dx, dy }] of parts.entries()) {
        // 殘像只取頭身兩層。追影最前方的裝備仍由完整紙娃娃繪製。
        if (trailDelayMs && role !== 'body' && role !== 'head') continue;
        const rect = asset.data.frames[entry[0]];
        if (!rect) continue;
        let layer = layers.get(role);
        if (!layer) {
          layer = new SpriteBillboard(document.createElement('canvas'), 1.26);
          this.scene.add(layer.object3d);
          layers.set(role, layer);
          const material = layer.object3d.material as MeshBasicMaterial;
          // 在不透明像素內側描邊，避免把圖集相鄰影格的顏色帶進透明區。
          if (sonic) material.onBeforeCompile = shader => {
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
              #include <map_fragment>
              vec2 dx = dFdx(vMapUv) * 1.5;
              vec2 dy = dFdy(vMapUv) * 1.5;
              float edge = 1.0 - min(
                min(texture2D(map, vMapUv + dx).a, texture2D(map, vMapUv - dx).a),
                min(texture2D(map, vMapUv + dy).a, texture2D(map, vMapUv - dy).a)
              );
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.24, 1.0), edge * 0.88);
            `);
          };
          else material.onBeforeCompile = shader => {
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
              '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, diffuse, 0.42);');
          };
        }
        this.textures.draw(layer, asset, paperdollFrameRect(rect, dx, dy));
        const mesh = layer.object3d;
        placePaperdollBillboard(mesh, this.camera, x, this.ground(x, y) ?? 0, y, i);
        mesh.visible = true;
        // 畫在頭目預警之前，且不會因地形深度裁掉身體下半部。
        mesh.renderOrder = (trailDelayMs ? 0.86 - trailDelayMs * 0.0006 : 0.94) + i * 0.003;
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
