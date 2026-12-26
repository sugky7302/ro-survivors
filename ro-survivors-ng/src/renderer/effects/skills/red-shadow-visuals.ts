import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 在命中方向後方留下一具紅色分身。弧刃的尖端經過實際受傷點。 */
export function drawRedShadow(view: AssassinFxCanvas, event: AssassinFx): void {
  const angle = event.angle ?? 0;
  const x = event.x - Math.cos(angle) * event.radius * 0.57;
  const y = event.y - Math.sin(angle) * event.radius * 0.57;
  view.stamp(x, y, 8, event.durationMs ?? 460, [
    { shape: polygon([[-40, -14], [-18, 19], [-15, 37], [-7, 51], [10, 53], [22, 43], [21, 32],
      [11, 22], [17, 11], [35, -6], [17, -5], [0, 3], [-15, -18], [-14, -5]]), color: 0x6e111f, opacity: 0.97 },
    { shape: polygon([[-26, -9], [-11, 23], [-8, 39], [10, 48], [18, 39], [8, 28], [5, 16], [17, 3],
      [-3, 8], [-12, -8]]), color: 0xfa4a58, opacity: 0.95 },
    { shape: polygon([[0, 37], [16, 40], [14, 34], [4, 32]]), color: 0xffe4b4, opacity: 0.95 },
  ]);
  view.stamp(event.x, event.y, 11, 320, [
    { shape: polygon([[-54, -18], [-16, 4], [14, 13], [55, 5], [21, -4], [-9, -8]]), color: 0xa1263b, opacity: 0.98 },
    { shape: polygon([[-40, -12], [13, 9], [49, 5], [13, 1], [-13, -4]]), color: 0xffb09a, opacity: 1 },
  ], angle);
}
