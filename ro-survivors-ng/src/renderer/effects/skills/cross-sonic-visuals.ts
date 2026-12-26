import { Path, Shape } from 'three';
import { polygon, type AssassinFx, type AssassinFxCanvas, type AssassinFxPiece } from './assassin-fx-art';

/** 斬線的刀腹向外拋開。各色層共用刃尖和接觸方向。 */
function blade(length: number, width: number, offset = 0): Shape {
  const shape = new Shape();
  shape.moveTo(-length, -19 + offset);
  shape.quadraticCurveTo(-20, 25 + width + offset, length, 16 + offset);
  shape.quadraticCurveTo(-18, 25 - width * 0.5 + offset, -length, -19 + offset);
  shape.closePath();
  return shape;
}

/** 抽出衝擊環的中心，露出受擊者與浮字。 */
function shockEdge(radius: number, inner: number): Shape {
  const shape = new Shape();
  shape.absellipse(0, 0, radius, radius * 0.58, 0, Math.PI * 2, false, 0);
  const hole = new Path();
  hole.absellipse(0, 0, inner, inner * 0.58, 0, Math.PI * 2, true, 0);
  shape.holes.push(hole);
  return shape;
}

/** 保留各刀的有色外緣至後半段。白熱核心和接觸星芒只在當刀點亮。 */
export function drawCrossSonic(view: AssassinFxCanvas, event: AssassinFx): void {
  const angle = event.angle ?? 0;
  const step = event.assassinEcho?.strikeIndex ?? 0;
  const finale = event.assassinEcho?.finale === true;
  const violet = event.assassinEcho?.lane === 'right';
  const tint = violet ? 0xb293ff : 0xffa343;
  const shade = violet ? 0x4b209a : 0x97401d;
  const { x, y } = event;
  const length = Math.min(event.radius, 79 + step * 2.4);
  const width = 30 + step * 1.7;
  const trail: AssassinFxPiece[] = [
    { shape: blade(length, width + 7, -5), color: shade, opacity: 0.72, feather: 3 },
    { shape: blade(length * 0.98, width * 0.82, -1), color: tint, opacity: 0.86 },
  ];
  view.stamp(x, y, 22, 730 - step * 20, trail, angle, { holdMs: 215, detail: true, order: 0.68 });
  view.stamp(x, y, 22, finale ? 280 : 210, [
    { shape: blade(length, width + 4, -3), color: tint, opacity: 0.97, feather: 3.6 },
    { shape: blade(length * 0.93, width * 0.50, 4), color: violet ? 0xe3ccff : 0xffd293, opacity: 0.98 },
    { shape: blade(length * 0.83, width * 0.24, 7), color: 0xfffffa, opacity: 1 },
  ], angle, { holdMs: finale ? 84 : 43 });
  const spark = 22 + step * 3;
  view.stamp(x, y, 25, 96 + step * 6, [
    { shape: polygon([[-spark, -5], [-7, -3], [6, -spark * 0.65], [7, -3], [spark, 2],
      [9, 8], [-5, spark * 0.57], [-5, 7]]), color: tint, opacity: 0.97 },
    { shape: polygon([[-spark * 0.65, 0], [-3, -2], [5, -spark * 0.42], [4, 0],
      [spark * 0.63, 1], [5, 5], [-3, spark * 0.4], [-3, 4]]), color: 0xfffff8, opacity: 1 },
  ], angle, { holdMs: 22 + step * 3 });
  if (!finale) return;
  view.stamp(x, y, 21, 235, [
    { shape: blade(length, width + 6), color: 0xb684ff, opacity: 0.92, feather: 3.6 },
    { shape: blade(length * 0.86, width * 0.34, 6), color: 0xfff9dc, opacity: 0.99 },
  ], angle + Math.PI * 0.55, { holdMs: 74, order: 0.78 });
  view.stamp(x, y, 13, 260, [
    { shape: shockEdge(86, 73), color: 0xffb466, opacity: 0.8 },
    { shape: shockEdge(83, 77), color: 0xffffd6, opacity: 0.96 },
  ], undefined, { holdMs: 50, detail: true, order: 0.70 });
}
