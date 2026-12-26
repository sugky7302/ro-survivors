import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 讓一整列綠色實心牙尖沿命中射線破土。每一枚由各自地面高度錨定。 */
export function drawVenomFangs(view: AssassinFxCanvas, event: AssassinFx): void {
  const angle = event.angle ?? 0;
  for (let index = 0; index < 5; index++) {
    const distance = event.radius * index / 4;
    const x = event.x + Math.cos(angle) * distance;
    const y = event.y + Math.sin(angle) * distance;
    const height = index % 2 === 0 ? 40 : 29;
    view.stamp(x, y, 2, event.durationMs ?? 520, [
      { shape: polygon([[-24, -3], [-10, 6], [-9, height * 0.60], [10, height + 8], [17, height * 0.54],
        [13, 4], [24, -6], [2, -11]]), color: 0x173e21, opacity: 0.98 },
      { shape: polygon([[-12, -3], [-7, height * 0.53], [10, height], [13, height * 0.47], [6, -4]]),
        color: 0x80e04f, opacity: 1 },
      { shape: polygon([[-6, 2], [0, height * 0.57], [10, height], [4, height * 0.38]]),
        color: 0xe5ff9a, opacity: 0.98 },
    ]);
  }
}
