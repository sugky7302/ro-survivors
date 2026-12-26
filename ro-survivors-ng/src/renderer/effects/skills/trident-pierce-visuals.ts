import { Color, Vector3 } from 'three';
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

const LIFE = 390;
const EDGE = new Color(0x502a16);
const GOLD = new Color(0xffb024);
const STEEL = new Color(0x253e85);
const BLUE = new Color(0x50ccff);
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

  /** 共用地面高度與槍線畫布，不建立獨立材質。 */
  constructor(private readonly ground: (x: number, y: number) => number) {}

  /** 接收已結算的槍線及定身。落點不會隨怪物離開或倒地而移動。 */
  add(event: Extract<BattleEvent, { type: 'fx' }>, now: number): boolean {
    const pin = event.fx === 'fx_trident_pin';
    if (!pin && event.fx !== 'fx_trident_lance') return false;
    const mark = this.marks[this.cursor]!;
    this.cursor = (this.cursor + 1) % this.marks.length;
    const { x, y, targetX = x, targetY = y } = event;
    mark.source.set(x, this.ground(x, y) + 22, y);
    mark.target.set(targetX, this.ground(targetX, targetY) + (pin ? 5 : 22), targetY);
    mark.time = now;
    mark.lane = event.angle ?? 0;
    mark.pin = pin;
    mark.radius = event.durationMs ?? 250;
    this.contact = now;
    return true;
  }

  /** 判斷這一幀是否應繪製三叉接觸，讓同一命中省略普通連刺的第三刺。 */
  isContact(now: number): boolean {
    return this.contact === now;
  }

  /** 保留低動態下的完整形狀。 */
  active(now: number): boolean {
    return now - this.contact < LIFE;
  }

  /** 槍從角色身前朝落點伸出。近點的延長量放在目標前方，槍尾不退到角色背後。 */
  draw(now: number, height: number, opacity: number, reduced: boolean,
    project: (world: Vector3, result: Vector3) => void, paint: TridentPainter): void {
    for (const mark of this.marks) {
      const age = now - mark.time;
      const duration = mark.pin ? mark.radius : LIFE;
      if (age >= duration) continue;
      project(mark.target, this.target);
      const alpha = opacity * Math.min(1, (duration - age) / (mark.pin ? 95 : 144));
      if (mark.pin) {
        this.drawPin(height, alpha, paint);
        continue;
      }
      project(mark.source, this.start);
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
      this.end.set(this.target.x + ux * through, this.target.y + uy * through, z);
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
    for (const mark of this.marks) mark.time = -Infinity;
  }
}
