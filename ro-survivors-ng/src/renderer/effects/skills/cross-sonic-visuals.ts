import { BufferGeometry, Color, Float32BufferAttribute, Path, PlaneGeometry, Shape, type Texture } from 'three';
import { polygon, type AssassinFx, type AssassinFxCanvas, type AssassinFxPiece } from './assassin-fx-art';

/** 建立穿過命中點的弧形薄帶。沿刃長與刃寬淡出，讓連斬交疊時仍能辨識白色刃心。 */
function blade(length: number, width: number, tint: number, bend = 22): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const edge = new Color(tint);
  const segments = 24;
  const bands = [-1, -0.58, -0.26, -0.08, 0.08, 0.26, 0.58, 1];
  for (let i = 0; i <= segments; i++) {
    const t = i * 2 / segments - 1;
    const fade = 1 - t * t;
    const center = -bend * t * t + 6 * t;
    for (const [j, band] of bands.entries()) {
      const distance = Math.abs(band);
      positions.push(length * t, center + width * band * Math.sqrt(fade), 0);
      if (distance < 0.1) colors.push(1, 1, 1, Math.min(1, fade * 3.6));
      else colors.push(edge.r, edge.g, edge.b, distance === 1 ? 0 : Math.min(1, fade * 2) * (distance < 0.3 ? 0.92 : 0.38));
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

/** 將同一波碎光合成單一網格。一般刀沿切線噴射，末刀衝擊向四面散開。 */
function fragments(radial: boolean): BufferGeometry {
  const points: number[] = [];
  const colors: number[] = [];
  const count = radial ? 36 : 13;
  for (let i = 0; i < count; i++) {
    const a = radial ? i * 2.4 : Math.sin(i * 7.13) * 0.53;
    const r = 46 + (i * 41) % (radial ? 149 : 108);
    const length = 8 + (i * 17) % 30;
    const width = 1.2 + i % 3;
    const c = Math.cos(a);
    const s = Math.sin(a);
    for (const [x, y, alpha] of [[r, -width, 0.9], [r + length, 0, 0], [r, width, 0.9]] as const) {
      points.push(c * x - s * y, s * x + c * y, 0);
      colors.push(1, 0.92, 0.75, alpha);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  return geometry;
}

/** 以實際命中點疊加八向弧光。末刀只延後交叉刃與衝擊環，命中閃光仍與扣血同步。 */
export function drawCrossSonic(view: AssassinFxCanvas, event: AssassinFx, lens?: Texture): void {
  const { x, y, angle = 0 } = event;
  const step = event.assassinEcho?.strikeIndex ?? 0;
  const finale = event.assassinEcho?.finale === true;
  const violet = event.assassinEcho?.lane === 'right';
  const tint = violet ? 0xbc96ff : 0xffcf72;
  const length = 172 + step * 3;
  const order = 0.64 + step * 0.012;
  // 留下逐漸變淡的刃線，讓首刀在第八刀到達時仍可辨識。
  view.stamp(x, y, 22, 810, [
    { geometry: blade(length, 30, tint), color: 0xffffff, opacity: 0.94 },
  ], angle, { holdMs: 270, order });
  view.stamp(x, y, 22, 205, [
    { geometry: fragments(false), color: 0xfff3cf, opacity: 1, additive: true },
  ], angle, { expand: 1.35, holdMs: 64, detail: true, order: 0.79 });
  view.stamp(x, y, 25, 105, contact(lens, finale), angle, { holdMs: 35, order: 0.8 });
  if (!finale) return;
  for (const direction of [-1, 1]) {
    view.stamp(x, y, 22, 480, [
      { geometry: blade(241, 43, direction === 1 ? 0xffdc86 : 0xc6a4ff, 10), color: 0xffffff, opacity: 1 },
    ], angle + direction * Math.PI / 4, { delayMs: 30, holdMs: 130, order: 0.76 });
  }
  view.stamp(x, y, 22, 430, [
    { shape: shockEdge(142, 139), feather: 6, color: 0xffe3ad, opacity: 0.8 },
    { geometry: fragments(true), color: 0xffffff, opacity: 1, additive: true },
  ], undefined, { delayMs: 130, holdMs: 175, expand: 1.55, detail: true, order: 0.77 });
}
