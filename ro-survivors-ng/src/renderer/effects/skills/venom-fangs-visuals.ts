import { Shape } from 'three';
import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 讓五枚毒牙沿實際命中射線依序拔起。短刃與長刃交錯，露出敵人的輪廓。 */
export function drawVenomFangs(view: AssassinFxCanvas, event: AssassinFx): void {
  const angle = event.angle ?? 0;
  const duration = Math.min(event.durationMs ?? 460, 460);
  for (let index = 0; index < 5; index++) {
    const distance = event.radius * index / 4;
    const x = event.x + Math.cos(angle) * distance;
    const y = event.y + Math.sin(angle) * distance;
    const height = index % 2 === 0 ? 57 : 41;
    view.stamp(x, y, 2, duration, [
      { shape: polygon([[-24, -3], [-12, 6], [-8, height * 0.56], [19, height + 5],
        [10, height * 0.48], [12, 7], [20, 1], [1, -5]]), color: 0x602398, opacity: 0.82 },
      { shape: polygon([[-12, 0], [-5, height * 0.54], [19, height + 5],
        [4, height * 0.46], [3, 4]]), color: 0x9df943, opacity: 0.96 },
      { shape: polygon([[-12, 0], [-5, height * 0.54], [19, height + 5],
        [-1, height * 0.52]]), color: 0xf1ffcb, opacity: 1 },
    ], undefined, { delayMs: index * 29, rise: height, liftAtMs: 242, holdMs: 215 });
  }

  // 刀光沿射線切過第一個命中點。後續牙尖仍以各自的地面高度定位。
  view.stamp(event.x, event.y, 18, Math.min(duration, 155), [
    { shape: polygon([[-44, -10], [6, 7], [98, 12], [12, -5]]), color: 0xab48ff, opacity: 0.78 },
    { shape: polygon([[-31, -5], [9, 4], [98, 12], [15, 0]]), color: 0xd4ff76, opacity: 1 },
    { shape: polygon([[-23, 1], [-4, 4], [3, 25], [5, 5], [31, 3], [5, -2],
      [-3, -17], [-5, -3]]), color: 0xf7ffdf, opacity: 0.98 },
  ], angle, { holdMs: 36 });
  sprayVenom(view, event, duration, 4);
  drawVenomMist(view, event, 44, Math.min(duration, 320), 0.17);
}

/** 在命中點向兩側噴出有尖端的毒滴。精簡模式省略碎屑，保留主刀光。 */
function sprayVenom(view: AssassinFxCanvas, event: AssassinFx, duration: number, count: number): void {
  for (let index = 0; index < count; index++) {
    const side = index % 2 === 0 ? 1 : -1;
    const tier = Math.floor(index / 2);
    const dx = side * (18 + tier * 10);
    const dy = 31 - tier * 13 + side * 4;
    const length = Math.hypot(dx, dy);
    const px = -3 * dy / length;
    const py = 3 * dx / length;
    view.stamp(event.x, event.y, 13, Math.min(duration, 235 + tier * 24), [
      { shape: polygon([[dx * 0.22, dy * 0.22], [dx * 0.35 + px, dy * 0.35 + py],
        [dx * 0.68, dy * 0.68], [dx * 0.35 - px, dy * 0.35 - py]]),
        color: tier % 2 === 0 ? 0xbfff53 : 0xc877ff, opacity: 0.92 },
    ], undefined, { detail: true, driftX: dx, driftY: dy, holdMs: 72 });
  }
}

/** 毒傷提前結算時，在受影響的目標兩側留下一層低矮毒霧。 */
export function drawVenomBurst(view: AssassinFxCanvas, event: AssassinFx): void {
  const duration = Math.min(event.durationMs ?? 420, 420);
  sprayVenom(view, event, duration, 8);
  drawVenomMist(view, event, event.radius * 0.68, duration, 0.28);
}

/** 將紫綠霧分散至接觸點兩側，在中央保留辨識角色的空間。 */
function drawVenomMist(
  view: AssassinFxCanvas, event: AssassinFx, width: number, duration: number, opacity: number,
): void {
  for (const side of [-1, 1]) {
    const mist = new Shape();
    mist.moveTo(0, 0);
    mist.bezierCurveTo(side * width * 0.18, 15, side * width * 0.36, 34, side * width * 0.55, 20);
    mist.bezierCurveTo(side * width * 0.87, 26, side * width, 10, side * width, 3);
    mist.quadraticCurveTo(side * width * 0.64, -8, 0, 0);
    view.stamp(event.x, event.y, 5, duration, [
      { shape: mist, color: side === 1 ? 0x91ec49 : 0xab55eb, opacity },
    ], undefined, { driftX: side * 12, driftY: 9, holdMs: 70 });
  }
}
