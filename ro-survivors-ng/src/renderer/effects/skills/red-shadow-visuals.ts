import { Shape } from 'three';
import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 在追影起點亮出短刃。後續殘光沿紙娃娃的實際移動路線消退。 */
export function drawRedShadowDash(view: AssassinFxCanvas, event: AssassinFx): void {
  const echo = event.assassinEcho;
  if (!echo) return;
  const dx = echo.x - echo.fromX;
  const dy = echo.y - echo.fromY;
  const span = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  view.stamp(echo.fromX, echo.fromY, 20, 142, [
    { shape: polygon([[-23, -4], [9, -10], [44, 0], [17, 6], [-22, 3]]), color: 0xd12550, opacity: 0.94 },
    { shape: polygon([[-13, -2], [12, -5], [38, 0], [12, 2]]), color: 0xffc2d0, opacity: 0.87 },
  ], angle, { holdMs: 32 });
  for (const [index, step] of [0.22, 0.48, 0.77].entries()) {
    const width = Math.min(53, span * (0.22 + index * 0.035));
    view.stamp(echo.fromX + dx * step, echo.fromY + dy * step, 15 + index * 4, 175 + index * 39, [
      { shape: polygon([[-width, 1], [-width * 0.17, 13], [width, 2], [width * 0.2, -8], [-width * 0.4, -5]]),
        color: index === 2 ? 0xec3568 : 0x9f173e, opacity: 0.72 },
    ], angle, { delayMs: index * 30, holdMs: 56 + index * 22, detail: true, order: 0.68 });
  }
}

/** 寬刃與內側白光對準同一接觸點。改變厚度時維持同一對刃尖。 */
function executionArc(length: number, depth: number, edge = 0): Shape {
  const arc = new Shape();
  arc.moveTo(-length, -15 + edge);
  arc.quadraticCurveTo(-20, -32 - depth + edge, length, 23 + edge);
  arc.quadraticCurveTo(6, -19 + depth * 0.46 + edge, -length, -15 + edge);
  arc.closePath();
  return arc;
}

/** 沿同一條曲線裁出雙尖刀痕。將任一側設為零即可沿中線切出半刃。 */
function executionCut(length: number, upper: number, lower: number): Shape {
  const cut = new Shape();
  cut.moveTo(-length, -15);
  cut.quadraticCurveTo(0, -34 + upper, length, 23);
  cut.quadraticCurveTo(0, -34 - lower, -length, -15);
  cut.closePath();
  return cut;
}

/** 命中後收窄成白熱刀痕。一般模式會沿中線分刃，簡化模式只保留刀痕。 */
export function drawRedShadow(view: AssassinFxCanvas, event: AssassinFx): void {
  const { x, y, angle } = event;
  const length = Math.min(event.radius, 108);
  view.stamp(x, y, 24, 96, [
    { shape: executionArc(length, 72), color: 0x590823, opacity: 0.94 },
    { shape: executionArc(length * 0.99, 58, -3), color: 0xe22f51, opacity: 0.98 },
    { shape: executionArc(length * 0.96, 42, -12), color: 0x981136, opacity: 0.96 },
    { shape: executionArc(length * 0.92, 28, -22), color: 0xff6082, opacity: 0.92 },
  ], angle, { holdMs: 24 });
  view.stamp(x, y, 24, 92, [
    { shape: executionArc(length * 0.95, 21, -27), color: 0xffc5cb, opacity: 0.96 },
    { shape: executionArc(length * 0.87, 14, -29), color: 0xfffff0, opacity: 1 },
    { shape: polygon([[-42, -20], [-14, -9], [-6, -29], [4, -8], [41, 3], [8, 5],
      [20, 37], [-3, 16], [-25, 21], [-14, 5]]), color: 0xff5674, opacity: 0.9 },
    { shape: polygon([[-26, -14], [-7, -5], [0, -19], [5, -4], [25, 4], [2, 4],
      [10, 22], [-5, 10], [-14, 15], [-9, 4]]), color: 0xffe0d8, opacity: 1 },
  ], angle, { holdMs: 35, order: 0.79 });
  // 印記的存續與停留時間都從命中起算，包含延遲顯示的時間。
  view.stamp(x, y, 24, 224, [
    { shape: executionCut(length, 10, 10), color: 0x51071a, opacity: 1 },
    { shape: executionCut(length, 6, 6), color: 0xc51837, opacity: 1 },
    { shape: executionCut(length, 2.5, 2.5), color: 0xfff6df, opacity: 1 },
  ], angle, { delayMs: 54, holdMs: 192, order: 0.78 });

  for (const sign of [-1, 1]) {
    const half = sign > 0 ? executionCut(length, 9, 0) : executionCut(length, 0, 9);
    view.stamp(x, y, 24, 326, [
      { shape: half, color: 0x890e27, opacity: 0.96 },
    ], angle, { delayMs: 192, holdMs: 224, driftX: -sign * 14, driftY: sign * 48, detail: true });
    view.stamp(x, y, 24, 352, [
      { shape: polygon([[-length * 0.74, -19], [-length * 0.49, -19 + sign * 4],
        [-length * 0.32, -18]]), color: 0xe42a42, opacity: 0.88 },
      { shape: polygon([[length * 0.28, -7], [length * 0.44, -1 + sign * 5],
        [length * 0.61, 4]]), color: 0xb71230, opacity: 0.94 },
    ], angle, { delayMs: 206, holdMs: 240, driftX: sign * 32, driftY: sign * 82, detail: true });
  }
}
