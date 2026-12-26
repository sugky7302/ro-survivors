import { type Camera, Group, Mesh, MeshBasicMaterial, ShapeGeometry, Vector3 } from 'three';
import type { AssassinFx, AssassinFxPiece, AssassinStampMotion } from './assassin-fx-art';
import { drawCrossSonic } from './cross-sonic-visuals';
import { drawRedShadow, drawRedShadowDash } from './red-shadow-visuals';
import { drawVenomFangs, drawVenomBurst } from './venom-fangs-visuals';

/** 單個特效的模型與生命週期。移除場景時須一併釋放材質及幾何。 */
interface ActiveAssassinFx {
  readonly root: Group;
  readonly layers: readonly { mesh: Mesh<ShapeGeometry, MeshBasicMaterial>; opacity: number }[];
  readonly duration: number;
  readonly motion: AssassinStampMotion;
  readonly groundY: number;
  age: number;
}

/** 同步三張天賦的接觸畫面。減少動態模式保留形狀及方向，停用伸展動畫。 */
export class AssassinTalentVisuals {
  private readonly active: ActiveAssassinFx[] = [];
  private readonly reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  /** 使用共用技能圖層與相機角度，地形高度由場景查詢。 */
  constructor(
    private readonly group: Group,
    private readonly ground: (x: number, y: number) => number,
    private readonly camera?: Camera,
  ) {}

  /** 顯示已成交的接觸。非刺客事件交回既有技能圖層。 */
  add(event: AssassinFx): boolean {
    switch (event.fx) {
      case 'fx_cross_sonic': drawCrossSonic(this, event); return true;
      case 'fx_venom_fangs': drawVenomFangs(this, event); return true;
      case 'fx_venom_fangs_burst': drawVenomBurst(this, event); return true;
      case 'fx_red_shadow_dash': drawRedShadowDash(this, event); return true;
      case 'fx_red_shadow': drawRedShadow(this, event); return true;
      default: return false;
    }
  }

  /** 依攻擊方向將平面剪影旋轉至相機平面，並從實際落點取地面高度。 */
  stamp(
    x: number, y: number, lift: number, duration: number, parts: readonly AssassinFxPiece[], angle?: number, motion: AssassinStampMotion = {},
  ): void {
    const previous = motion.channel && this.active.findIndex(effect => effect.motion.channel === motion.channel);
    if (typeof previous === 'number' && previous >= 0) {
      this.release(this.active[previous]!);
      this.active.splice(previous, 1);
    }
    const root = new Group();
    const anchor = new Vector3(x, this.ground(x, y) + lift, y);
    root.position.copy(anchor);
    if (this.camera) {
      root.quaternion.copy(this.camera.quaternion);
      if (angle !== undefined) {
        // 由世界方向推導螢幕角度，避免直向視窗改變切斬方向。
        const right = new Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
        const up = new Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
        const direction = new Vector3(Math.cos(angle), 0, Math.sin(angle));
        root.rotateZ(Math.atan2(direction.dot(up), direction.dot(right)));
      }
    }
    const layers = parts.map(({ shape, color, opacity }, index) => {
      const mesh = new Mesh(new ShapeGeometry(shape), new MeshBasicMaterial({
        color, opacity, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      }));
      // 以筆畫層次排序，避免透明剪影蓋住同一枚牙尖的亮面。
      mesh.renderOrder = 0.74 + index * 0.025;
      root.add(mesh);
      return { mesh, opacity };
    });
    this.group.add(root);
    this.active.push({ root, layers, duration, motion, groundY: anchor.y, age: 0 });
  }

  /** 使用場景的呈現時鐘淡出，並直接釋放到期效果。 */
  update(dt: number, opacity: number): void {
    for (let index = this.active.length - 1; index >= 0; index--) {
      const effect = this.active[index]!;
      effect.age += dt;
      const { motion, duration, root, groundY } = effect;
      const reduced = this.reduced?.matches === true;
      const age = effect.age - (reduced ? 0 : motion.delayMs ?? 0);
      if (effect.age >= duration) {
        this.release(effect);
        this.active.splice(index, 1);
        continue;
      }
      root.visible = age >= 0;
      const hold = motion.holdMs ?? 390;
      const fade = 1 - Math.min(1, Math.max(0, (effect.age - hold) / Math.max(1, duration - hold)));
      const rise = reduced ? 1 : 1 - (1 - Math.max(0, Math.min(1, age / 115))) ** 2;
      const lift = reduced || !motion.liftAtMs ? 0 : Math.min(1, Math.max(0, (effect.age - motion.liftAtMs) / 125));
      root.position.y = groundY - (motion.rise ?? 0) * (1 - rise) + 38 * lift;
      root.scale.setScalar(motion.rise ? 0.9 + 0.1 * rise : 1);
      for (const layer of effect.layers) layer.mesh.material.opacity = opacity * layer.opacity * fade * (motion.rise ? rise : 1);
    }
  }

  /** 場景離開時回收仍在顯示的所有圖層。 */
  dispose(): void {
    for (const effect of this.active) this.release(effect);
    this.active.length = 0;
  }

  /** 從場景卸除已完成的特效並釋放 GPU 資源。 */
  private release(effect: ActiveAssassinFx): void {
    effect.root.removeFromParent();
    for (const { mesh } of effect.layers) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
