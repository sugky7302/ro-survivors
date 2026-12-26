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

/** 暗紅廣刃短暫停在命中點。白熱刃口退去後，切口分裂並向外彈開。 */
export function drawRedShadow(view: AssassinFxCanvas, event: AssassinFx): void {
  const { x, y, angle } = event;
  const length = Math.min(event.radius, 108);
  view.stamp(x, y, 24, 590, [
    { shape: executionArc(length, 72), color: 0x590823, opacity: 0.94 },
    { shape: executionArc(length * 0.99, 58, -3), color: 0xe22f51, opacity: 0.98 },
    { shape: executionArc(length * 0.96, 42, -12), color: 0x981136, opacity: 0.96 },
    { shape: executionArc(length * 0.92, 28, -22), color: 0xff6082, opacity: 0.92 },
  ], angle, { holdMs: 163 });
  view.stamp(x, y, 24, 226, [
    { shape: executionArc(length * 0.95, 21, -27), color: 0xffc5cb, opacity: 0.96 },
    { shape: executionArc(length * 0.87, 14, -29), color: 0xfffff0, opacity: 1 },
    { shape: polygon([[-42, -20], [-14, -9], [-6, -29], [4, -8], [41, 3], [8, 5],
      [20, 37], [-3, 16], [-25, 21], [-14, 5]]), color: 0xff5674, opacity: 0.9 },
    { shape: polygon([[-26, -14], [-7, -5], [0, -19], [5, -4], [25, 4], [2, 4],
      [10, 22], [-5, 10], [-14, 15], [-9, 4]]), color: 0xffe0d8, opacity: 1 },
  ], angle, { holdMs: 82, order: 0.79 });
  for (const sign of [-1, 1]) {
    view.stamp(x, y, 22, 550, [
      { shape: polygon([[-76, -13], [-27, -29 + sign * 8], [-2, -11], [29, -3],
        [76, 14], [17, 5 + sign * 10], [-21, -16 + sign * 8]]), color: sign < 0 ? 0xfd375e : 0x64132d, opacity: 0.81 },
    ], angle, { delayMs: 112, holdMs: 205, driftY: sign * 25, detail: true, order: 0.78 });
  }
}
