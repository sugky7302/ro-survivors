import { BufferGeometry, Color, Float32BufferAttribute, Path, PlaneGeometry, Shape, type Texture } from 'three';
import { polygon, type AssassinFx, type AssassinFxCanvas, type AssassinFxPiece } from './assassin-fx-art';

/** 建立穿過命中點的弧形薄帶。沿刃長與刃寬淡出，讓連斬交疊時仍能辨識白色刃心。 */
function blade(length: number, width: number, tint: number, offset = 0): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const edge = new Color(tint);
  const segments = 24;
  const bands = [-1, -0.36, -0.14, 0.14, 0.36, 1];
  for (let i = 0; i <= segments; i++) {
    const t = i * 2 / segments - 1;
    const fade = 1 - t * t;
    const center = offset - 15 * t * t + 5 * t;
    for (const [j, band] of bands.entries()) {
      const distance = Math.abs(band);
      positions.push(length * t, center + width * band * (0.22 + 0.78 * fade), 0);
      if (distance < 0.2) colors.push(1, 1, 1, Math.min(1, fade * 1.65));
      else colors.push(edge.r, edge.g, edge.b, distance === 1 ? 0 : fade * 0.77);
      if (i === 0 || j === 0) continue;
      const p = i * bands.length + j;
      const q = p - bands.length;
      indices.push(q - 1, p - 1, p, q - 1, p, q);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  return geometry;
}

/** 在刀刃切線方向加上短閃和離散碎光。貼圖尚未載入時，白色命中點仍可見。 */
function contact(lens: Texture | undefined, finale: boolean): AssassinFxPiece[] {
  const size = finale ? 34 : 23;
  const parts: AssassinFxPiece[] = [
    { shape: polygon([[-size, 0], [0, -2.8], [size, 0], [0, 2.8]]), color: 0xffffff, opacity: 1, feather: 5 },
    { shape: polygon([[-3, 0], [2, -13], [3, 0], [-2, 14]]), color: 0xfffff8, opacity: 0.94, feather: 3 },
    { shape: polygon([[9, 7], [12, 6], [29, 16]]), color: 0xfff5d6, opacity: 0.9 },
    { shape: polygon([[-12, -6], [-15, -5], [-32, -13]]), color: 0xf7f2ff, opacity: 0.86 },
  ];
  if (lens) parts.push({
    geometry: new PlaneGeometry(size * 1.25, size * 2.2), map: lens, additive: true, color: 0xffffff, opacity: 0.56,
  });
  return parts;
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

/** 在每次實際命中時顯示短刀光。末刀保留交叉刃光約 58 毫秒，不暫停戰鬥時鐘。 */
export function drawCrossSonic(view: AssassinFxCanvas, event: AssassinFx, lens?: Texture): void {
  const { x, y, angle = 0 } = event;
  const step = event.assassinEcho?.strikeIndex ?? 0;
  const finale = event.assassinEcho?.finale === true;
  const violet = event.assassinEcho?.lane === 'right';
  const tint = violet ? 0xd5baff : 0xffdf98;
  const length = Math.min(event.radius, 80 + step * 2.5);
  const holdMs = finale ? 58 : 23 - step * 2;
  view.stamp(x, y, 22, finale ? 165 : 126 - step * 7, [
    { geometry: blade(length * 0.92, 3.5, tint, -7), color: tint, opacity: 0.52 },
    { geometry: blade(length * 0.69, 2, tint, -12), color: tint, opacity: 0.32 },
  ], angle, { holdMs: 10, driftX: 24 + step * 2, driftY: 3, detail: true, order: 0.68 });
  view.stamp(x, y, 22, finale ? 184 : 111 - step * 5, [
    { geometry: blade(length, finale ? 12 : 8.5, tint), color: 0xffffff, opacity: 1 },
  ], angle, { holdMs });
  view.stamp(x, y, 25, finale ? 128 : 68, contact(lens, finale), angle, { holdMs, order: 0.8 });
  if (!finale) return;
  view.stamp(x, y, 21, 172, [
    { geometry: blade(length * 0.91, 9, violet ? 0xffdf98 : 0xd5baff), color: 0xffffff, opacity: 0.95 },
  ], angle + Math.PI * 0.55, { holdMs, order: 0.78 });
  view.stamp(x, y, 13, 182, [
    { shape: shockEdge(76, 74.5), color: 0xfff1cf, opacity: 0.46 },
  ], undefined, { holdMs: 28, detail: true, order: 0.7 });
}
