import { Color, MathUtils, Vector3, type Camera, type Group, type ShaderMaterial } from 'three';
import { impactGroundMark, ImpactParticles, type ImpactGround } from './impact-vfx';
import type { BattleDisplaySettings } from '../../scene/battle-render-services';
import type { BattleEvent } from '@game/presentation';

/** 以畫面平面既有的槍線緩衝區繪製，保留同一層的排序及深度行為。 */
type TridentPainter = (from: Vector3, to: Vector3, width: number, color: Color, alpha: number, center: number) => void;

/** 每條槍線及定身標記都以命中事件的世界座標為基準。 */
interface TridentMark {
  readonly source: Vector3;
  readonly muzzle: Vector3;
  readonly primary: Vector3;
  reach: number;
  readonly target: Vector3;
  time: number;
  lane: number;
  pin: boolean;
  radius: number;
}

const LIFE = 450;
const FLASH_LIFE = 125;
const LANCE_INTERVAL = 35;
const SCAR_LIFE = 620;
const SPARKS = [-1.11, 0.92, -0.45, 0.34, 0.06] as const;
const EDGE = new Color(0x502a16);
const GOLD = new Color(0xffb333);
const HOT_EDGE = new Color(0xffdd78);
const LIGHT = new Color(0xffffe6);

/** 蓄積同一接觸批次的三條槍線與定身標記，依可見戰鬥時間淡出。 */
export class TridentPierceVisuals {
  private readonly marks: TridentMark[] = Array.from({ length: 18 }, () => ({
    source: new Vector3(), muzzle: new Vector3(), primary: new Vector3(), target: new Vector3(),
    time: -Infinity, lane: 0, pin: false, radius: 0, reach: 0,
  }));
  private readonly start = new Vector3();
  private readonly castPoint = new Vector3();
  private readonly mainTarget = new Vector3();
  private readonly primary = new Vector3();
  private readonly target = new Vector3();
  private readonly tail = new Vector3();
  private readonly shaft = new Vector3();
  private readonly end = new Vector3();
  private cursor = 0;
  private contact = -Infinity;
  private anchoredContact = -Infinity;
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
    mark.muzzle.copy(mark.source);
    mark.lane = event.angle ?? 0;
    mark.pin = pin;
    mark.radius = event.durationMs ?? 250;
    if (!pin) {
      if (mark.lane === 0) {
        this.removeScars();
        this.impactX = targetX;
        this.impactY = targetY;
        this.shaftReach = 0;
        this.primary.copy(mark.target);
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

  /** 在接觸格鎖定紙娃娃的槍口，三道槍線共用此點直到消退。 */
  anchorMuzzle(now: number, muzzle?: Vector3): void {
    if (this.anchoredContact === now) return;
    this.anchoredContact = now;
    for (const mark of this.marks) {
      if (mark.pin || mark.time !== now) continue;
      mark.primary.copy(this.primary);
      mark.reach = this.shaftReach;
      if (muzzle) mark.muzzle.copy(muzzle);
      else mark.muzzle.copy(mark.source).lerp(mark.primary, 0.26);
    }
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
      const launchAge = age - (mark.lane + 1) * LANCE_INTERVAL;
      if (launchAge < 0) continue;
      this.drawLance(mark, launchAge, height, alpha, reduced, project, paint);
    }
    // 火花跟著傷害結算的接觸格同時出現，與三道槍線的播放間隔無關。
    for (const mark of this.marks) {
      const age = now - mark.time;
      if (mark.pin || age >= FLASH_LIFE) continue;
      project(mark.source, this.start);
      project(mark.target, this.target);
      const dx = this.target.x - this.start.x;
      const dy = this.target.y - this.start.y;
      const distance = Math.hypot(dx, dy) || 1;
      this.drawFlash(dx / distance, dy / distance, height, age / FLASH_LIFE, opacity, minimal, quality === 'high', paint);
    }
  }

  /** 槍線從同一槍口延伸。短距離共點時仍保留左右夾角。 */
  private drawLance(mark: TridentMark, age: number, height: number, opacity: number, reduced: boolean,
    project: (world: Vector3, result: Vector3) => void, paint: TridentPainter): void {
    project(mark.muzzle, this.start);
    project(mark.source, this.castPoint);
    project(mark.primary, this.mainTarget);
    const axisX = this.mainTarget.x - this.castPoint.x;
    const axisY = this.mainTarget.y - this.castPoint.y;
    const heading = Math.atan2(axisY, axisX);
    const aimX = this.target.x - this.start.x;
    const aimY = this.target.y - this.start.y;
    const turn = Math.atan2(axisX * aimY - axisY * aimX, axisX * aimX + axisY * aimY);
    // 世界地面的 Z 軸朝畫面下方，左右符號要反轉。
    const side = -mark.lane;
    const angle = heading + side * MathUtils.clamp(side * turn, 0.41, 0.90);
    const middle = mark.lane === 0;
    const nominalReach = height * MathUtils.clamp(mark.reach / 62 + 0.68, 2.52, 3.32);
    const aspect = this.camera.projectionMatrix.elements[5]! / this.camera.projectionMatrix.elements[0]!;
    const forwardX = Math.cos(heading);
    const edgeRoom = (aspect * 0.95 - this.start.x * Math.sign(forwardX)) / Math.max(0.01, Math.abs(forwardX));
    const reach = MathUtils.clamp(edgeRoom, Math.min(height, nominalReach), nominalReach);
    const length = reach * (middle ? 1 : 0.78) * (reduced ? 1 : 0.48 + 0.52 * Math.min(1, age / 49));
    this.end.set(this.start.x + Math.cos(angle) * length, this.start.y + Math.sin(angle) * length, this.start.z);
    this.shaft.copy(this.start).lerp(this.end, 0.37);
    const width = height * (middle ? 0.142 : 0.102);
    paint(this.start, this.end, width * 1.27, EDGE, opacity * 0.84, 0.34);
    paint(this.start, this.end, width, GOLD, opacity, 0.34);
    paint(this.start, this.end, width * 0.56, HOT_EDGE, opacity, 0.37);
    paint(this.shaft, this.end, width * 0.34, LIGHT, opacity, 0.48);
  }

  /** 短火花留在命中點附近，只沿槍尖方向散開。 */
  private drawFlash(ux: number, uy: number, height: number, life: number, opacity: number,
    minimal: boolean, full: boolean, paint: TridentPainter): void {
    const { x, y, z } = this.target;
    const alpha = opacity * (1 - life ** 1.3);
    const sparks = minimal ? 2 : full ? SPARKS.length : 3;
    for (let i = 0; i < sparks; i++) {
      const angle = SPARKS[i]!;
      const dx = ux * Math.cos(angle) - uy * Math.sin(angle);
      const dy = uy * Math.cos(angle) + ux * Math.sin(angle);
      const travel = height * (minimal ? 0.05 : life * (0.20 + i * 0.042));
      const length = height * (0.24 + (i % 3) * 0.045);
      this.flashFrom.set(x + ux * height * 0.035 + dx * travel, y + uy * height * 0.035 + dy * travel, z);
      this.flashTo.set(this.flashFrom.x + dx * length, this.flashFrom.y + dy * length, z);
      paint(this.flashFrom, this.flashTo, height * (0.025 + i % 3 * 0.008), i % 2 ? GOLD : LIGHT, alpha, 0.37);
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
    this.anchoredContact = -Infinity;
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
