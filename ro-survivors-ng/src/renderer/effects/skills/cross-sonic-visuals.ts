import { Shape } from 'three';
import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 以帶缺口的刀背勾勒單次斬擊。較短的內刃留出受擊者的輪廓。 */
function blade(scale: number): Shape {
  const shape = new Shape();
  shape.moveTo(-72 * scale, -16 * scale);
  shape.quadraticCurveTo(-19 * scale, 43 * scale, 80 * scale, 13 * scale);
  shape.lineTo(48 * scale, 9 * scale);
  shape.lineTo(28 * scale, 14 * scale);
  shape.quadraticCurveTo(-16 * scale, 14 * scale, -72 * scale, -16 * scale);
  shape.closePath();
  return shape;
}

/** 交替使用冷暖刀光。上一刀只保留薄殘光，避免相鄰方向疊成亮塊。 */
export function drawCrossSonic(view: AssassinFxCanvas, event: AssassinFx): void {
  const angle = event.angle ?? 0;
  const violet = event.assassinEcho?.lane === 'right';
  const hue = violet ? 0xb3a0ff : 0xffbd79;
  const { x, y } = event;
  view.stamp(x, y, 22, 135, [
    { shape: blade(1.16), color: violet ? 0x352353 : 0x543220, opacity: 0.81 },
    { shape: blade(1), color: hue, opacity: 0.93 },
    { shape: polygon([[-56, -5], [-17, 22], [62, 13], [-12, 16]]), color: 0xfff4dd, opacity: 0.95 },
  ], angle, { holdMs: 18 });
  view.stamp(x, y, 22, 170, [
    { shape: blade(0.84), color: hue, opacity: 0.36 },
  ], angle - 0.18, { delayMs: 23, holdMs: 47, driftX: 14, driftY: -8, detail: true, order: 0.69 });
  view.stamp(x, y, 25, 75, [
    { shape: polygon([[-22, -7], [-5, -3], [10, -19], [5, -2], [33, 2], [5, 5], [-6, 15], [-3, 5]]),
      color: 0xfff4da, opacity: 0.9 },
  ], angle, { holdMs: 12 });
  if (event.assassinEcho?.finale) {
    view.stamp(x, y, 21, 156, [{ shape: blade(0.94), color: 0xf4cd9b, opacity: 0.76 }],
      angle + Math.PI * 0.63, { holdMs: 27 });
  }
}
