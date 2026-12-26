import { AdditiveBlending, NormalBlending, type Texture, type Camera, type BufferGeometry, Group, Mesh, MeshBasicMaterial, Vector3, type Scene, type WebGLRenderer } from 'three';
import type { AssassinFx, AssassinFxPiece, AssassinStampMotion } from './assassin-fx-art';
import { drawCrossSonic } from './cross-sonic-visuals';
import { drawRedShadow, drawRedShadowDash } from './red-shadow-visuals';
import { drawVenomFangs, drawVenomBurst } from './venom-fangs-visuals';
import { VenomTrailVisuals } from './venom-trail-visuals';
import { impactGroundMark, ImpactParticles } from './impact-vfx';
import { assassinPieceGeometry, polygon } from './assassin-fx-art';

/** 單次接觸的地面痕跡和選用粒子。兩者共用同一個呈現時鐘。 */
interface AssassinImpact {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly angle: number;
  readonly strength: number;
  readonly mark: ReturnType<typeof impactGroundMark>;
  readonly particles?: ImpactParticles;
  age: number;
}

const CROSS = { ground: 0x646e95, debris: 0xd0d6ff, mist: 0x8593c4 };
const VENOM = { ground: 0x645283, debris: 0xc3ed67, mist: 0x8159ab };
const SHADOW = { ground: 0x591b2c, debris: 0xe85b6e, mist: 0x78405b };

/** 單個特效的模型與生命週期。移除場景時須一併釋放材質及幾何。 */
interface ActiveAssassinFx {
  readonly root: Group;
  readonly layers: readonly { mesh: Mesh<BufferGeometry, MeshBasicMaterial>; opacity: number }[];
  readonly duration: number;
  readonly motion: AssassinStampMotion;
  readonly anchor: Vector3;
  readonly drift: Vector3;
  age: number;
}

/** 同步三張天賦的接觸畫面。減少動態模式保留形狀及方向，停用伸展動畫。 */
export class AssassinTalentVisuals {
  private readonly active: ActiveAssassinFx[] = [];
  private readonly impacts: AssassinImpact[] = [];
  private readonly venom: VenomTrailVisuals;
  private prepared?: AssassinTalentVisuals;
  private readonly reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  /** 使用共用技能圖層與相機角度，地形高度由場景查詢。 */
  constructor(
    private readonly group: Group,
    private readonly ground: (x: number, y: number) => number,
    private readonly camera?: Camera,
    private readonly lowQuality = () => false,
    private readonly crossLens: () => Texture | null = () => null,
  ) {
    this.venom = new VenomTrailVisuals(group, ground, camera);
  }

  /** 載入時預編譯刀光、地痕和粒子。保留材質引用，避免第一刀重建同一套管線。 */
  async preload(renderer: WebGLRenderer, world: Scene): Promise<void> {
    if (!this.camera || !renderer.compileAsync || this.prepared) return;
    const source = new Group();
    const preview = new AssassinTalentVisuals(source, () => 0, this.camera, this.lowQuality, this.crossLens);
    this.prepared = preview;
    preview.add({ type: 'fx', fx: 'fx_cross_sonic', x: 0, y: 0, radius: 96, angle: 0,
      assassinEcho: { lane: 'left', x: 0, y: 0, fromX: 0, fromY: 0, finale: true } });
    preview.add({ type: 'fx', fx: 'fx_venom_fangs', x: 0, y: 0, radius: 205, angle: 0 });
    preview.update(56, 0);
    try {
      await renderer.compileAsync(source, this.camera, world);
    } catch {
      // 預編譯失敗時仍可由第一個實際接觸建立管線。
      preview.dispose();
    }
  }

  /** 顯示已成交的接觸。非刺客事件交回既有技能圖層。 */
  add(event: AssassinFx): boolean {
    switch (event.fx) {
      case 'fx_cross_sonic': drawCrossSonic(this, event, this.crossLens() ?? undefined); this.impact(event, CROSS, 46 + (event.assassinEcho?.strikeIndex ?? 0) * 3); return true;
      case 'fx_venom_fangs':
        drawVenomFangs(this, event);
        this.venom.add(event);
        this.impact(event, VENOM, 55);
        return true;
      case 'fx_assassin_ready':
        if (event.radius === 0) {
          this.stamp(event.x, event.y, 30, 190, [
            { shape: polygon([[3, -7], [53, -23], [143, -15], [180, 2], [119, 0], [43, -1]]),
              color: 0x992fdf, opacity: 0.84 },
            { shape: polygon([[9, -6], [54, -19], [147, -13], [176, 1], [119, -6], [54, -7]]),
              color: 0xaed035, opacity: 0.96 },
            { shape: polygon([[27, -7], [55, -15], [145, -11], [172, 0], [118, -8], [55, -10]]),
              color: 0xf1ffbd, opacity: 0.97 },
          ], event.angle, { holdMs: 48 });
          return true;
        }
        this.stamp(event.x, event.y, 36, event.durationMs ?? 130, [
          { shape: polygon([[-38, -4], [15, -2], [30, 0], [12, 3], [-38, 1]]),
            color: 0xdceaff, opacity: 0.75 },
        ], event.angle, { holdMs: 20, detail: true });
        return true;
      case 'fx_venom_fangs_burst': drawVenomBurst(this, event); return true;
      case 'fx_red_shadow_dash': drawRedShadowDash(this, event); return true;
      case 'fx_red_shadow': drawRedShadow(this, event); this.impact(event, SHADOW, 66); return true;
      default: return false;
    }
  }

  /** 依攻擊方向將平面剪影旋轉至相機平面，並從實際落點取地面高度。 */
  stamp(
    x: number, y: number, lift: number, duration: number, parts: readonly AssassinFxPiece[], angle?: number, motion: AssassinStampMotion = {},
  ): void {
    if (motion.detail && (this.lowQuality() || this.reduced?.matches)) {
      for (const part of parts) part.geometry?.dispose();
      return;
    }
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
    const drift = new Vector3(motion.driftX ?? 0, motion.driftY ?? 0, 0);
    drift.applyQuaternion(root.quaternion);
    const layers = parts.map(({ shape, color, opacity, feather, geometry, map, additive }, index) => {
      const model = geometry ?? assassinPieceGeometry(shape!, feather);
      const mesh = new Mesh(model, new MeshBasicMaterial({
        color, opacity, map: map ?? null, vertexColors: model.hasAttribute('color'),
        blending: additive ? AdditiveBlending : NormalBlending,
        transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      }));
      // 以筆畫層次排序，避免透明剪影蓋住同一枚牙尖的亮面。
      mesh.renderOrder = (motion.order ?? 0.72) + index * 0.018;
      root.add(mesh);
      return { mesh, opacity };
    });
    root.visible = !motion.delayMs || this.reduced?.matches === true;
    this.group.add(root);
    this.active.push({ root, layers, duration, motion, anchor, drift, age: 0 });
  }

  /** 使用場景的呈現時鐘淡出，並直接釋放到期效果。 */
  update(dt: number, opacity: number): void {
    this.updateImpacts(dt, opacity);
    this.venom.update(dt, opacity, this.lowQuality() || this.reduced?.matches === true);
    for (let index = this.active.length - 1; index >= 0; index--) {
      const effect = this.active[index]!;
      effect.age += dt;
      const { motion, duration, root, anchor, drift } = effect;
      const reduced = this.reduced?.matches === true;
      const age = effect.age - (reduced ? 0 : motion.delayMs ?? 0);
      if (effect.age >= duration) {
        this.release(effect);
        this.active.splice(index, 1);
        continue;
      }
      root.visible = age >= 0;
      const hold = motion.holdMs ?? Math.min(100, duration * 0.35);
      const fade = 1 - Math.min(1, Math.max(0, (effect.age - hold) / Math.max(1, duration - hold)));
      const rise = reduced ? 1 : 1 - (1 - Math.max(0, Math.min(1, age / 115))) ** 2;
      const lift = reduced || !motion.liftAtMs ? 0 : Math.min(1, Math.max(0, (effect.age - motion.liftAtMs) / 125));
      root.position.copy(anchor);
      if (!reduced) root.position.addScaledVector(drift, Math.max(0, age) / duration);
      root.position.y += -(motion.rise ?? 0) * (1 - rise) + 38 * lift;
      root.scale.setScalar(motion.rise ? 0.9 + 0.1 * rise : 1);
      for (const layer of effect.layers) layer.mesh.material.opacity = opacity * layer.opacity * fade * (motion.rise ? rise : 1);
    }
  }

  /** 場景離開時回收仍在顯示的所有圖層。 */
  dispose(): void {
    this.prepared?.dispose();
    this.prepared = undefined;
    this.venom.dispose();
    for (const impact of this.impacts) this.releaseImpact(impact);
    this.impacts.length = 0;
    for (const effect of this.active) this.release(effect);
    this.active.length = 0;
  }

  /** 在接觸點留下短痕。限制粒子批次數，避免連斬與多目標累積。 */
  private impact(event: AssassinFx, tint: typeof CROSS, radius: number): void {
    if (this.impacts.length === 4) this.releaseImpact(this.impacts.shift()!);
    const { x, y } = event;
    const mark = impactGroundMark(this.group, this.ground, x, y, radius, 'ember', tint.ground);
    const particles = !this.lowQuality() && !this.reduced?.matches
      ? new ImpactParticles(this.group, 'ember', this.camera, tint) : undefined;
    const strength = event.fx === 'fx_cross_sonic' ? 0.65 + (event.assassinEcho?.strikeIndex ?? 0) * 0.05 : 1;
    this.impacts.push({ x, y, radius, angle: event.angle ?? 0, strength, mark, particles, age: 0 });
  }

  /** 碎片及地面痕跡淡出時與刀光使用相同的暫停規則。 */
  private updateImpacts(dt: number, opacity: number): void {
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const impact = this.impacts[i]!;
      impact.age += dt;
      const t = impact.age / 410;
      if (t >= 1) {
        this.releaseImpact(impact);
        this.impacts.splice(i, 1);
        continue;
      }
      impact.mark.material.uniforms['time']!.value = t;
      impact.mark.material.uniforms['alpha']!.value = opacity * (1 - t) * 0.52;
      impact.particles?.update(impact.x, impact.y, this.ground, impact.radius, t * 1.7, (t - 0.12) * 1.1,
        this.lowQuality() ? 0 : opacity * impact.strength * 0.87, this.reduced?.matches === true, impact.angle);
    }
  }

  /** 移除共用模型並釋放由這次接觸建立的資源。 */
  private releaseImpact(impact: AssassinImpact): void {
    impact.mark.removeFromParent();
    impact.mark.geometry.dispose();
    impact.mark.material.dispose();
    impact.particles?.dispose();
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
