import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 在命中方向後方留下一具紅色分身。弧刃的尖端經過實際受傷點。 */
export function drawRedShadow(view: AssassinFxCanvas, event: AssassinFx): void {
  const angle = event.angle ?? 0;
  const x = event.x - Math.cos(angle) * event.radius * 0.57;
  const y = event.y - Math.sin(angle) * event.radius * 0.57;
  view.stamp(x, y, 8, event.durationMs ?? 460, [
    { shape: polygon([[-34, -10], [-15, 17], [-13, 30], [-6, 42], [8, 43], [18, 35], [17, 26],
      [9, 17], [14, 9], [28, -5], [13, -4], [0, 2], [-13, -14], [-12, -4]]), color: 0x6e111f, opacity: 0.97 },
    { shape: polygon([[-21, -7], [-9, 19], [-7, 32], [8, 39], [15, 32], [6, 23], [4, 13], [14, 2],
      [-2, 6], [-10, -6]]), color: 0xf64450, opacity: 0.88 },
    { shape: polygon([[0, 30], [13, 33], [11, 28], [3, 26]]), color: 0xffe4b4, opacity: 0.95 },
  ]);
  view.stamp(event.x, event.y, 11, 320, [
    { shape: polygon([[-54, -18], [-16, 4], [14, 13], [55, 5], [21, -4], [-9, -8]]), color: 0xa1263b, opacity: 0.98 },
    { shape: polygon([[-40, -12], [13, 9], [49, 5], [13, 1], [-13, -4]]), color: 0xffb09a, opacity: 1 },
  ], angle);
}
