import { Shape } from 'three';
import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 沿著追影起點留下逐段消退的殘光。紅影本身由紙娃娃推進至背側。 */
export function drawRedShadowDash(view: AssassinFxCanvas, event: AssassinFx): void {
  const echo = event.assassinEcho;
  if (!echo) return;
  const dx = echo.x - echo.fromX;
  const dy = echo.y - echo.fromY;
  const span = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  view.stamp(echo.fromX, echo.fromY, 20, 100, [
    { shape: polygon([[-16, -4], [8, -8], [34, 0], [13, 4], [-22, 3]]), color: 0xc13b5e, opacity: 0.84 },
  ], angle, { holdMs: 20 });
  for (const [index, step] of [0.22, 0.48, 0.77].entries()) {
    const width = Math.min(42, span * (0.21 + index * 0.035));
    view.stamp(echo.fromX + dx * step, echo.fromY + dy * step, 15 + index * 4, 130 + index * 31, [
      { shape: polygon([[-width, 1], [-width * 0.15, 8], [width, 2], [width * 0.2, -5], [-width * 0.4, -3]]),
        color: index === 2 ? 0xd52a53 : 0x651631, opacity: 0.62 },
    ], angle, { delayMs: index * 25, holdMs: 42 + index * 23, detail: true });
  }
}

/** 在接觸影格亮出斬線，再收窄成暗紅裂痕。兩道細光保留敵人輪廓。 */
export function drawRedShadow(view: AssassinFxCanvas, event: AssassinFx): void {
  const arc = new Shape();
  arc.moveTo(-95, -17);
  arc.quadraticCurveTo(-21, -43, 96, 16);
  arc.quadraticCurveTo(9, -11, -95, -17);
  arc.closePath();
  view.stamp(event.x, event.y, 25, 254, [
    { shape: arc, color: 0x72102e, opacity: 0.89 },
    { shape: polygon([[-86, -17], [-30, -25], [91, 15], [-27, -19]]), color: 0xdb365b, opacity: 0.81 },
    { shape: polygon([[-45, -15], [-16, -2], [56, 2], [-1, 4]]), color: 0x991b48, opacity: 0.65 },
  ], event.angle, { holdMs: 72 });
  view.stamp(event.x, event.y, 25, 85, [
    { shape: polygon([[-84, -17], [-23, -24], [88, 14], [-24, -20]]), color: 0xffc2cc, opacity: 0.99 },
    { shape: polygon([[-14, -24], [-4, -5], [22, -6], [4, -1], [13, 13], [-4, 2], [-18, 4]]),
      color: 0xffded8, opacity: 0.9 },
  ], event.angle, { holdMs: 16 });
}
