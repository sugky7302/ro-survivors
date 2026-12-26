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

const LIFE = 450;
const FLASH_LIFE = 190;
const SCAR_LIFE = 620;
const SPARKS = [-1.42, -0.65, -0.18, 0.31, 0.97, 1.78, 2.65] as const;
const EDGE = new Color(0x502a16);
const GOLD = new Color(0xffb333);
const HOT_EDGE = new Color(0xffdd78);
const LIGHT = new Color(0xffffe6);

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
  private readonly scars: ReturnType<typeof impactGroundMark>[] = [];
  private particles?: ImpactParticles;
  private impactX = 0;
  private impactY = 0;
  private shaftReach = 0;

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
    if (!pin) {
      if (mark.lane === 0) {
        this.removeScars();
        this.impactX = targetX;
        this.impactY = targetY;
        this.shaftReach = 0;
      }
      this.shaftReach = Math.max(this.shaftReach, mark.source.distanceTo(mark.target));
      // 即使兩道槍影落在同一點，地痕仍沿各自的穿出方向分岔。
      const heading = Math.atan2(targetY - y, targetX - x) + mark.lane * 0.27;
      const advance = mark.lane ? 38 : 58;
      const scar = impactGroundMark(this.group, this.ground, targetX + Math.cos(heading) * advance,
        targetY + Math.sin(heading) * advance, mark.lane ? 68 : 90, 'steel', heading, this.scarMaterial, 19);
      this.scarMaterial = scar.material;
      this.scars.push(scar);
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
    if (sinceContact >= SCAR_LIFE) this.removeScars();
    const minimal = reduced || quality === 'low';
    if (this.scarMaterial) {
      this.scarMaterial.uniforms['time']!.value = sinceContact / 1000;
      this.scarMaterial.uniforms['alpha']!.value = opacity * (minimal ? 0.46 : 0.89) * Math.max(0, 1 - sinceContact / SCAR_LIFE);
    }
    for (const scar of this.scars) scar.visible = opacity > 0;
    if (this.scars.length && opacity > 0 && !minimal) {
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
      paint(this.shaft, this.end, height * 0.095, LIGHT, opacity * 0.87, 0.68);
    }
    for (const mark of this.marks) {
      const age = now - mark.time;
      const duration = mark.pin ? mark.radius : LIFE;
      if (age >= duration) continue;
      project(mark.target, this.target);
      const alpha = opacity * Math.min(1, (duration - age) / (mark.pin ? 105 : 190));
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
      const middle = mark.lane === 0;
      const extra = middle ? Math.min(height * 1.05, height * Math.max(0, this.shaftReach - mark.source.distanceTo(mark.target)) / 105) : 0;
      const through = height * (middle ? 0.92 : 0.60) + extra + (reduced ? 0 : height * 0.22 * Math.min(1, age / 95));
      const clearance = Math.min(distance * 0.33, height * 0.23);
      const spread = mark.lane * height * 0.24;
      const { z } = this.target;
      this.tail.set(this.start.x + ux * clearance - uy * spread, this.start.y + uy * clearance + ux * spread, z);
      const fork = mark.lane * through * 0.62;
      this.end.set(this.target.x + ux * through - uy * fork, this.target.y + uy * through + ux * fork, z);
      this.shaft.copy(this.target).lerp(this.tail, 0.20);
      const width = height * (middle ? 0.252 : 0.181);
      paint(this.tail, this.target, width * 0.89, EDGE, alpha * 0.85, 0.70);
      paint(this.tail, this.target, width * 0.62, GOLD, alpha, 0.62);
      paint(this.shaft, this.end, width * 1.18, GOLD, alpha, 0.43);
      paint(this.shaft, this.end, width * 0.80, HOT_EDGE, alpha, 0.44);
      paint(this.shaft, this.end, width * 0.45, LIGHT, alpha, 0.51);
    }
    // 閃光在槍刃之後寫入同一批次，避免邊刃覆蓋接觸點。
    for (const mark of this.marks) {
      const age = now - mark.time;
      if (mark.pin || age >= FLASH_LIFE) continue;
      project(mark.source, this.start);
      project(mark.target, this.target);
      const dx = this.target.x - this.start.x;
      const dy = this.target.y - this.start.y;
      const distance = Math.hypot(dx, dy) || 1;
      this.drawFlash(dx / distance, dy / distance, height, age / FLASH_LIFE, opacity,
        mark.lane === 0, minimal, quality === 'high', paint);
    }
  }

  /** 交叉白熱尖光從命中點向外伸展，避開浮字中間的密集區域。 */
  private drawFlash(ux: number, uy: number, height: number, life: number, opacity: number,
    middle: boolean, minimal: boolean, full: boolean, paint: TridentPainter): void {
    const { x, y, z } = this.target;
    const alpha = opacity * (1 - life ** 1.65);
    const size = height * (middle ? 1.26 : 0.86) * (minimal ? 0.86 : 1);
    const side = ux >= 0 ? 1 : -1;
    const across = middle ? 1.83 : 0.89;
    const rise = middle ? 1.78 : 1.05;
    this.flashFrom.set(x - side * size * 0.77, y - size * (middle ? 1.37 : 0.54), z);
    this.flashTo.set(x + side * size * 0.65, y + size * rise, z);
    paint(this.flashFrom, this.flashTo, size * 0.20, GOLD, alpha, middle ? 0.43 : 0.37);
    paint(this.flashFrom, this.flashTo, size * 0.085, LIGHT, alpha, middle ? 0.43 : 0.37);
    this.flashFrom.set(x - size * across * 0.97, y + size * (middle ? 0.59 : 0.21), z);
    this.flashTo.set(x + size * across, y - size * (middle ? 0.62 : 0.22), z);
    paint(this.flashFrom, this.flashTo, size * 0.13, GOLD, alpha, 0.46);
    paint(this.flashFrom, this.flashTo, size * 0.054, LIGHT, alpha, 0.46);
    const sparks = minimal ? 2 : full ? SPARKS.length : 4;
    for (let i = 0; i < sparks; i++) {
      const a = SPARKS[i]!;
      const dx = ux * Math.cos(a) - uy * Math.sin(a);
      const dy = uy * Math.cos(a) + ux * Math.sin(a);
      const travel = size * (0.17 + (minimal ? 0 : life * (0.59 + i * 0.13)));
      const length = size * (0.18 + (i % 3) * 0.09);
      this.flashFrom.set(x + dx * travel, y + dy * travel, z);
      this.flashTo.set(this.flashFrom.x + dx * length, this.flashFrom.y + dy * length, z);
      paint(this.flashFrom, this.flashTo, height * (0.021 + i % 3 * 0.012), i % 2 ? GOLD : LIGHT, alpha, 0.35);
    }
  }

  /** 移除地痕的坡面網格，保留已預熱的共用材質。 */
  private removeScars(): void {
    for (const scar of this.scars) {
      scar.removeFromParent();
      scar.geometry.dispose();
    }
    this.scars.length = 0;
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
    this.removeScars();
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
