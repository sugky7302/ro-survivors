import { Shape } from 'three';
import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 兩側以不同刀光區分。末刀讓兩道弧線交會於同一個受傷點。 */
export function drawCrossSonic(view: AssassinFxCanvas, event: AssassinFx): void {
  const angle = event.angle ?? 0;
  const side = event.assassinEcho?.lane === 'right' ? 'right' : 'left';
  /** 帶尖端和寬刃腹的封閉弧線，沿刀光朝向放在落點。 */
  function arc(scale: number): Shape {
    const shape = new Shape();
    shape.moveTo(-92 * scale, -18 * scale);
    shape.quadraticCurveTo(-18 * scale, 82 * scale, 96 * scale, 5 * scale);
    shape.quadraticCurveTo(15 * scale, 31 * scale, -92 * scale, -18 * scale);
    return shape;
  }
  /** 同側的下一刀更新刀光，維持整組連斬的清楚輪廓。 */
  function stamp(turn: number, lane: 'left' | 'right'): void {
    const violet = lane === 'right';
    view.stamp(event.x, event.y, 19, event.durationMs ?? 550, [
      { shape: arc(1.09), color: violet ? 0x29134f : 0x592c13, opacity: 0.95 },
      { shape: arc(1), color: violet ? 0xb888ff : 0xffc16a, opacity: 0.93 },
      { shape: polygon([[-65, -10], [-9, 37], [78, 6], [3, 26]]), color: 0xfffde3, opacity: 0.98 },
      { shape: polygon([[-64, -25], [-105, -3], [-80, 9], [-24, 26], [-38, 1]]),
        color: violet ? 0x9d60ef : 0xde842c, opacity: 0.62 },
    ], turn, { channel: 'sonic:' + lane, holdMs: 410 });
  }
  stamp(angle, side);
  if (event.assassinEcho?.finale) stamp(angle + Math.PI * 0.66, side === 'left' ? 'right' : 'left');
}
