import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 讓五枚毒牙沿實際命中射線依序拔起。中央主牙最高，兩側短牙留出辨識目標的空間。 */
export function drawVenomFangs(view: AssassinFxCanvas, event: AssassinFx): void {
  const angle = event.angle ?? 0;
  const duration = Math.min(event.durationMs ?? 460, 460);
  for (let index = 0; index < 5; index++) {
    const distance = event.radius * index / 4;
    const x = event.x + Math.cos(angle) * distance;
    const y = event.y + Math.sin(angle) * distance;
    const height = [78, 64, 109, 68, 82][index]!;
    view.stamp(x, y, 2, duration, [
      { shape: polygon([[-22, -3], [-17, 12], [-15, height * 0.48], [-7, height * 0.76],
        [23, height], [9, height * 0.56], [11, height * 0.26], [22, 5], [2, -5]]),
        color: 0x330d55, opacity: 0.98 },
      { shape: polygon([[-17, 2], [-12, height * 0.45], [-3, height * 0.73],
        [23, height], [1, height * 0.58], [-4, height * 0.24], [3, 3]]),
        color: 0x8443c3, opacity: 0.94 },
      { shape: polygon([[23, height], [10, height * 0.53], [13, height * 0.24], [22, 5],
        [3, 12], [-4, height * 0.35], [2, height * 0.58]]), color: 0xbbec77, opacity: 1 },
      { shape: polygon([[23, height], [10, height * 0.53], [12, height * 0.27],
        [1, height * 0.50]]), color: 0xf2ffe0, opacity: 1 },
    ], undefined, { delayMs: index * 29, rise: height, liftAtMs: 242, holdMs: 258 });
  }

  // 刀光沿射線切過第一個命中點。後續牙尖仍以各自的地面高度定位。
  const tip = event.radius;
  view.stamp(event.x, event.y, 18, Math.min(duration, 190), [
    { shape: polygon([[-50, -7], [tip * 0.32, 16], [tip, 6], [tip * 0.46, -10]]), color: 0xab48ff, opacity: 0.78 },
    { shape: polygon([[-44, -4], [tip * 0.35, 9], [tip, 6], [tip * 0.4, -3]]), color: 0xc8ffb7, opacity: 1 },
    { shape: polygon([[-23, 1], [-4, 4], [3, 25], [5, 5], [31, 3], [5, -2],
      [-3, -17], [-5, -3]]), color: 0xf7ffdf, opacity: 0.98 },
  ], angle, { holdMs: 36 });
  sprayVenom(view, event, duration, 8);
}

/** 在命中點向兩側噴出有尖端的毒滴。精簡模式省略碎屑，保留主刀光。 */
function sprayVenom(view: AssassinFxCanvas, event: AssassinFx, duration: number, count: number): void {
  for (let index = 0; index < count; index++) {
    const side = index % 2 === 0 ? 1 : -1;
    const tier = Math.floor(index / 2);
    const dx = side * (26 + tier * 11);
    const dy = 52 - tier * 13 + side * 4;
    const length = Math.hypot(dx, dy);
    const px = -5 * dy / length;
    const py = 5 * dx / length;
    view.stamp(event.x, event.y, 13, Math.min(duration, 235 + tier * 24), [
      { shape: polygon([[dx * 0.22, dy * 0.22], [dx * 0.35 + px, dy * 0.35 + py],
        [dx * 0.68, dy * 0.68], [dx * 0.35 - px, dy * 0.35 - py]]),
        color: tier % 2 === 0 ? 0x9edb85 : 0xbd78ef, opacity: 0.92 },
    ], undefined, { detail: true, driftX: dx, driftY: dy, holdMs: 72 });
  }
}

/** 毒傷提前結算時，補上一層從第一個目標飛出的毒液。 */
export function drawVenomBurst(view: AssassinFxCanvas, event: AssassinFx): void {
  const duration = Math.min(event.durationMs ?? 420, 420);
  sprayVenom(view, event, duration, 8);
}
