import { Shape } from 'three';
import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 紅影留下由角色本體通往敵方背側的實心軌跡。 */
export function drawRedShadowDash(view: AssassinFxCanvas, event: AssassinFx): void {
  const echo = event.assassinEcho;
  if (!echo) return;
  const dx = echo.x - echo.fromX;
  const dy = echo.y - echo.fromY;
  const span = Math.hypot(dx, dy) / 2;
  view.stamp(echo.fromX + dx / 2, echo.fromY + dy / 2, 10, 560, [
    { shape: polygon([[-span, 0], [-span * 0.2, 23], [span, 14], [span + 10, -3], [span * 0.1, -19]]),
      color: 0x470e28, opacity: 0.93 },
    { shape: polygon([[-span, 0], [-span * 0.16, 10], [span, 7], [span, -3], [span * 0.1, -6]]),
      color: 0xff184c, opacity: 0.97 },
  ], Math.atan2(dy, dx), { holdMs: 390 });
}

/** 紅刃從分身落腳的背側穿越受擊點。圖形於接觸時完整點亮。 */
export function drawRedShadow(view: AssassinFxCanvas, event: AssassinFx): void {
  const arc = new Shape();
  arc.moveTo(-123, -18);
  arc.quadraticCurveTo(-25, -81, 111, 23);
  arc.quadraticCurveTo(26, -10, -42, 20);
  arc.closePath();
  view.stamp(event.x, event.y, 13, event.durationMs ?? 630, [
    { shape: polygon([[-129, -20], [-60, -53], [-11, -53], [50, -27], [115, 24], [19, 1], [-47, 23]]),
      color: 0x430d2b, opacity: 0.94 },
    { shape: arc, color: 0xff2253, opacity: 1 },
    { shape: polygon([[-113, -19], [-34, -40], [94, 13], [12, -15], [-38, -2]]), color: 0xffd9db, opacity: 1 },
    { shape: polygon([[-62, 13], [-19, 28], [43, 35], [85, 20], [7, 25], [-16, 10]]), color: 0xd6113e, opacity: 0.96 },
  ], event.angle, { holdMs: 430 });
}
