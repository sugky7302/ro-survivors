import { Shape } from 'three';
import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 畫出有深色外輪廓的銀紫斬弧。最後一刀補上已到場分身的交叉刃。 */
export function drawCrossSonic(view: AssassinFxCanvas, event: AssassinFx): void {
  const angle = event.angle ?? 0;
  const arc = (scale: number): Shape => {
    const shape = new Shape();
    shape.moveTo(-63 * scale, -14 * scale);
    shape.quadraticCurveTo(-12 * scale, 48 * scale, 64 * scale, 4 * scale);
    shape.quadraticCurveTo(13 * scale, 13 * scale, -63 * scale, -14 * scale);
    return shape;
  };
  const stamp = (turn: number, duration: number) => view.stamp(event.x, event.y, 10, duration, [
    { shape: arc(1.11), color: 0x31154d, opacity: 0.94 },
    { shape: arc(1), color: 0xc9a5ff, opacity: 0.96 },
    { shape: polygon([[-45, -9], [-1, 20], [53, 5], [5, 11]]), color: 0xfff2cf, opacity: 0.96 },
    { shape: polygon([[-50, -15], [-66, 0], [-57, 14], [-47, 10], [-45, 1], [-32, -8]]),
      color: 0x8660cc, opacity: 0.85 },
  ], turn);
  stamp(angle, event.durationMs ?? 240);
  if (event.targetX !== undefined) stamp(angle + Math.PI * 0.62, 205);
}
