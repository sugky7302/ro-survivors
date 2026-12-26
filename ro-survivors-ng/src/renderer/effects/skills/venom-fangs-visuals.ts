import { polygon, type AssassinFx, type AssassinFxCanvas } from './assassin-fx-art';

/** 逐枚破土，保留整列輪廓後同時拔起。世界座標沿毒刃的實際射線。 */
export function drawVenomFangs(view: AssassinFxCanvas, event: AssassinFx): void {
  const angle = event.angle ?? 0;
  for (let index = 0; index < 5; index++) {
    const distance = event.radius * index / 4;
    const x = event.x + Math.cos(angle) * distance;
    const y = event.y + Math.sin(angle) * distance;
    const height = index % 2 === 0 ? 68 : 52;
    view.stamp(x, y, 2, event.durationMs ?? 740, [
      { shape: polygon([[-44, -8], [-15, 9], [-13, height * 0.6], [14, height + 10], [24, height * 0.57],
        [17, 5], [40, -9], [3, -15]]), color: 0x143c27, opacity: 0.99 },
      { shape: polygon([[-18, -3], [-11, height * 0.52], [15, height], [18, height * 0.49], [8, -6]]),
        color: 0x91f545, opacity: 1 },
      { shape: polygon([[-7, 4], [3, height * 0.57], [15, height], [6, height * 0.45]]),
        color: 0xf5ff9d, opacity: 0.99 },
    ], undefined, { delayMs: index * 29, rise: height, liftAtMs: 470, holdMs: 474 });
  }
}

/** 提前結算毒傷時，在毒層真正受影響的位置爆開亮綠毒氣。 */
export function drawVenomBurst(view: AssassinFxCanvas, event: AssassinFx): void {
  const splashes = Array.from({ length: 20 }, (_, index) => {
    const angle = index * Math.PI / 10;
    const length = index % 2 === 0 ? event.radius : event.radius * 0.48;
    return [Math.cos(angle) * length, Math.sin(angle) * length * 0.72] as const;
  });
  view.stamp(event.x, event.y, 18, event.durationMs ?? 665, [
    { shape: polygon(splashes), color: 0x31942b, opacity: 0.66 },
    { shape: polygon(splashes.map(([x, y]) => [x * 0.67, y * 0.67])), color: 0x8eff39, opacity: 0.76 },
    { shape: polygon(splashes.map(([x, y]) => [x * 0.36, y * 0.36])), color: 0xeaff9e, opacity: 0.83 },
  ], undefined, { holdMs: 390 });
}
