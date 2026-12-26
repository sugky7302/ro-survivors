import { Color, Vector3, type Camera, type Group, type ShaderMaterial } from 'three';
import { impactGroundMark, ImpactParticles, type ImpactGround } from './impact-vfx';
import type { BattleDisplaySettings } from '../../scene/battle-render-services';
import type { BattleEvent } from '@game/presentation';

/** 以畫面平面既有的槍線緩衝區繪製，保留同一層的排序及深度行為。 */
type TridentPainter = (from: Vector3, to: Vector3, width: number, color: Color, alpha: number, center: number) => void;

/** 每條槍線及定身標記都以命中事件的世界座標為基準。 */
interface TridentMark {
  readonly source: Vector3;
  readonly target: Vector3;
  time: number;
  lane: number;
  pin: boolean;
  radius: number;
}

const LIFE = 285;
const SCAR_LIFE = 540;
const SPARKS = [-1.16, -0.47, 0.25, 0.92, 2.63] as const;
const EDGE = new Color(0x502a16);
const GOLD = new Color(0xd29d4e);
const STEEL = new Color(0x253e85);
const BLUE = new Color(0x92d9ff);
const LIGHT = new Color(0xfff2c0);

/** 蓄積同一接觸批次的三條槍線與定身標記，依可見戰鬥時間淡出。 */
export class TridentPierceVisuals {
  private readonly marks: TridentMark[] = Array.from({ length: 18 }, () => ({
    source: new Vector3(), target: new Vector3(), time: -Infinity, lane: 0, pin: false, radius: 0,
  }));
  private readonly start = new Vector3();
  private readonly target = new Vector3();
  private readonly tail = new Vector3();
  private readonly shaft = new Vector3();
  private readonly end = new Vector3();
  private cursor = 0;
  private contact = -Infinity;
  private readyUntil = -Infinity;
  private readonly readySource = new Vector3();
  private readonly readyTarget = new Vector3();
  private readonly flashFrom = new Vector3();
  private readonly flashTo = new Vector3();
  private scarMaterial?: ShaderMaterial;
  private scar?: ReturnType<typeof impactGroundMark>;
  private particles?: ImpactParticles;
  private impactX = 0;
  private impactY = 0;

  /** 使用槍線批次繪製出手和命中。只有第一次變招接觸才配置地面與碎屑資源。 */
  constructor(private readonly group: Group, private readonly ground: ImpactGround, private readonly camera: Camera) {}

  /** 判斷前兩刺是否應使用變招的暖色矛刃與較寬的夾角。 */
  isReady(now: number): boolean {
    return now <= this.readyUntil;
  }

  /** 接收已結算的槍線及定身。落點不會隨怪物離開或倒地而移動。 */
  add(event: Extract<BattleEvent, { type: 'fx' }>, now: number): boolean {
    const { x, y, targetX = x, targetY = y } = event;
    if (event.fx === 'fx_trident_ready') {
      this.readySource.set(x, this.ground(x, y) + 25, y);
      this.readyTarget.set(targetX, this.ground(targetX, targetY) + 25, targetY);
      this.readyUntil = now + (event.durationMs ?? 0);
      return true;
    }
    const pin = event.fx === 'fx_trident_pin';
    if (!pin && event.fx !== 'fx_trident_lance') return false;
    const mark = this.marks[this.cursor]!;
    this.cursor = (this.cursor + 1) % this.marks.length;
    mark.source.set(x, this.ground(x, y) + 22, y);
    mark.target.set(targetX, this.ground(targetX, targetY) + (pin ? 5 : 22), targetY);
    mark.time = now;
    mark.lane = event.angle ?? 0;
    mark.pin = pin;
    mark.radius = event.durationMs ?? 250;
    if (!pin && mark.lane === 0) {
      this.removeScar();
      this.scar = impactGroundMark(this.group, this.ground, targetX, targetY, 68, 'steel',
        Math.atan2(targetY - y, targetX - x), this.scarMaterial);
      this.scarMaterial = this.scar.material;
      this.impactX = targetX;
      this.impactY = targetY;
    }
    this.contact = now;
    return true;
  }

  /** 判斷這一幀是否應繪製三叉接觸，讓同一命中省略普通連刺的第三刺。 */
  isContact(now: number): boolean {
    return this.contact === now;
  }

  /** 保留低動態下的完整形狀。 */
  active(now: number): boolean {
    return now - this.contact < SCAR_LIFE || this.isReady(now);
  }

  /** 槍從角色身前朝落點伸出。近點的延長量放在目標前方，槍尾不退到角色背後。 */
  draw(now: number, height: number, opacity: number, quality: BattleDisplaySettings['fxQuality'], reduced: boolean,
    project: (world: Vector3, result: Vector3) => void, paint: TridentPainter): void {
    const sinceContact = now - this.contact;
    if (sinceContact >= SCAR_LIFE) this.removeScar();
    const minimal = reduced || quality === 'low';
    if (this.scar) {
      this.scar.visible = opacity > 0 && sinceContact < SCAR_LIFE;
      this.scar.material.uniforms['time']!.value = sinceContact / 1000;
      this.scar.material.uniforms['alpha']!.value = opacity * (minimal ? 0.38 : 0.72) * Math.max(0, 1 - sinceContact / SCAR_LIFE);
    }
    if (this.scar?.visible && !minimal) {
      this.particles ??= new ImpactParticles(this.group, 'steel', this.camera);
      this.particles.update(this.impactX, this.impactY, this.ground, 60, sinceContact / 270, sinceContact / 355, opacity * 0.75, false);
    } else if (this.particles) {
      this.particles.debris.visible = false;
      this.particles.mist.visible = false;
    }
    if (opacity <= 0) return;
    if (this.isReady(now) && !minimal) {
      project(this.readySource, this.start);
      project(this.readyTarget, this.target);
      this.shaft.copy(this.start).lerp(this.target, 0.24);
      this.end.copy(this.start).lerp(this.target, 0.51);
      paint(this.shaft, this.end, height * 0.047, LIGHT, opacity * 0.70, 0.68);
    }
    for (const mark of this.marks) {
      const age = now - mark.time;
      const duration = mark.pin ? mark.radius : LIFE;
      if (age >= duration) continue;
      project(mark.target, this.target);
      const alpha = opacity * Math.min(1, (duration - age) / (mark.pin ? 105 : LIFE));
      if (mark.pin) {
        this.drawPin(height, alpha, paint);
        continue;
      }
      project(mark.source, this.start);
      // 槍影落在同一隻怪物時，延長端仍沿各自方向穿出。傷害落點沿用實際目標。
      const dx = this.target.x - this.start.x;
      const dy = this.target.y - this.start.y;
      const distance = Math.hypot(dx, dy);
      const ux = distance > 1e-5 ? dx / distance : 0;
      const uy = distance > 1e-5 ? dy / distance : -1;
      const through = height * (reduced ? 0.22 : 0.24 + 0.35 * Math.min(1, age / 82));
      const clearance = Math.min(distance * 0.33, height * 0.23);
      const spread = mark.lane * height * 0.18;
      const { z } = this.target;
      this.tail.set(this.start.x + ux * clearance - uy * spread, this.start.y + uy * clearance + ux * spread, z);
      const fork = mark.lane * through * 0.5;
      this.end.set(this.target.x + ux * through - uy * fork, this.target.y + uy * through + ux * fork, z);
      this.shaft.copy(this.target).lerp(this.tail, 0.20);
      const width = height * (mark.lane ? 0.089 : 0.113);
      const edge = mark.lane ? EDGE : STEEL;
      const core = mark.lane ? GOLD : BLUE;
      paint(this.tail, this.target, width * 0.78, edge, alpha, 0.70);
      paint(this.tail, this.target, width * 0.53, core, alpha, 0.62);
      paint(this.shaft, this.end, width * 1.12, edge, alpha, 0.41);
      paint(this.shaft, this.end, width * 0.87, core, alpha, 0.41);
      paint(this.shaft, this.end, width * 0.30, LIGHT, alpha, 0.45);
    }
    // 閃光在槍刃之後寫入同一批次，避免邊刃覆蓋接觸點。
    for (const mark of this.marks) {
      const age = now - mark.time;
      if (mark.pin || age >= 125) continue;
      project(mark.source, this.start);
      project(mark.target, this.target);
      const dx = this.target.x - this.start.x;
      const dy = this.target.y - this.start.y;
      const distance = Math.hypot(dx, dy) || 1;
      this.drawFlash(dx / distance, dy / distance, height, age / 125, opacity, minimal, quality === 'high', paint);
    }
  }

  /** 以兩道不等長的星芒標出接觸點。碎火只留在撞擊前段。 */
  private drawFlash(ux: number, uy: number, height: number, life: number, opacity: number,
    minimal: boolean, full: boolean, paint: TridentPainter): void {
    const { x, y, z } = this.target;
    const alpha = opacity * (1 - life);
    const size = height * (0.40 + (minimal ? 0 : life * 0.16));
    this.flashFrom.set(x - uy * size, y + ux * size, z);
    this.flashTo.set(x + uy * size * 0.74, y - ux * size * 0.74, z);
    paint(this.flashFrom, this.flashTo, size * 0.16, GOLD, alpha, 0.55);
    paint(this.flashFrom, this.flashTo, size * 0.065, LIGHT, alpha, 0.55);
    if (minimal) return;
    const sparks = full ? SPARKS.length : 2;
    for (let i = 0; i < sparks; i++) {
      const a = SPARKS[i]!;
      const dx = ux * Math.cos(a) - uy * Math.sin(a);
      const dy = uy * Math.cos(a) + ux * Math.sin(a);
      const distance = size * (0.16 + life * (0.79 + i * 0.17));
      const length = size * (0.23 + (i % 3) * 0.09);
      this.flashFrom.set(x + dx * distance, y + dy * distance, z);
      this.flashTo.set(this.flashFrom.x + dx * length, this.flashFrom.y + dy * length, z);
      paint(this.flashFrom, this.flashTo, height * (0.014 + i % 3 * 0.005), i % 2 ? GOLD : LIGHT, alpha, 0.35);
    }
  }

  /** 清除地痕並釋放取樣過坡面的獨立網格。 */
  private removeScar(): void {
    if (!this.scar) return;
    this.scar.removeFromParent();
    this.scar.geometry.dispose();
    this.scar = undefined;
  }

  /** 用四個叉腳從地面夾住定身點。腳尖避開受擊數字。 */
  private drawPin(height: number, alpha: number, paint: TridentPainter): void {
    const { x, y, z } = this.target;
    for (const sign of [-1, 1]) {
      this.tail.set(x + sign * height * 0.55, y - height * 0.22, z);
      this.shaft.set(x + sign * height * 0.42, y + height * 0.20, z);
      this.end.set(x + sign * height * 0.22, y + height * 0.12, z);
      paint(this.tail, this.shaft, height * 0.067, EDGE, alpha, 0.54);
      paint(this.tail, this.shaft, height * 0.043, GOLD, alpha, 0.54);
      paint(this.shaft, this.end, height * 0.044, LIGHT, alpha, 0.52);
    }
  }

  /** 跳轉或換場時清除短暫事件。 */
  clear(): void {
    this.contact = -Infinity;
    this.readyUntil = -Infinity;
    this.removeScar();
    if (this.particles) this.particles.debris.visible = this.particles.mist.visible = false;
    for (const mark of this.marks) mark.time = -Infinity;
  }

  /** 場景退役時釋放地面和粒子的 GPU 資源。 */
  dispose(): void {
    this.clear();
    this.scarMaterial?.dispose();
    this.particles?.dispose();
  }
}
