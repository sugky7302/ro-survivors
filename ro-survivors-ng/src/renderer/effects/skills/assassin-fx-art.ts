import { type BufferGeometry, Float32BufferAttribute, type Texture, Shape, ShapeGeometry, ShapeUtils, Vector2 } from 'three';
import type { BattleEvent } from '@game/presentation';

/** 刺客天賦的落點。座標、方向及範圍由實際結算事件提供。 */
export type AssassinFx = Extract<BattleEvent, { type: 'fx' }>;

/**
 * 使用世界座標錨定的一片光效。傳入網格時由 stamp 接管並釋放，貼圖仍由素材快取持有。
 */
export type AssassinFxPiece = {
  readonly color: number;
  readonly opacity: number;
  readonly map?: Texture;
  readonly additive?: boolean;
} & (
  | { readonly shape: Shape; readonly feather?: number; readonly geometry?: never }
  | { readonly geometry: BufferGeometry; readonly shape?: never; readonly feather?: never }
);

/** 以封閉輪廓建立剪影，保留交接點的尖角。 */
export function polygon(points: readonly (readonly [number, number])[]): Shape {
  const shape = new Shape();
  for (const [index, [x, y]] of points.entries()) {
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/**
 * 讓刀刃輪廓外濺出窄而透明的外光。填色面與外光共用同一網格，保持原刃形和排序。
 */
export function assassinPieceGeometry(shape: Shape, feather?: number): ShapeGeometry {
  const geometry = new ShapeGeometry(shape);
  if (!feather) return geometry;

  const outline = shape.extractPoints(12).shape;
  if (outline[0]?.equals(outline.at(-1)!)) outline.pop();
  const outward = ShapeUtils.isClockWise(outline) ? -1 : 1;
  const points = Array.from(geometry.getAttribute('position').array);
  const triangles = Array.from(geometry.index!.array);
  const colors = Array<number>(points.length / 3 * 4).fill(1);
  const start = points.length / 3;
  const normal = new Vector2();
  for (let i = 0; i < outline.length; i++) {
    const prev = outline[(i + outline.length - 1) % outline.length]!;
    const next = outline[(i + 1) % outline.length]!;
    const p = outline[i]!;
    normal.set(next.y - prev.y, prev.x - next.x).normalize().multiplyScalar(outward * feather);
    points.push(p.x, p.y, 0, p.x + normal.x, p.y + normal.y, 0);
    colors.push(1, 1, 1, 0.76, 1, 1, 1, 0);
    const inner = start + i * 2;
    const wrapped = start + ((i + 1) % outline.length) * 2;
    const edge = [inner, wrapped, inner + 1, inner + 1, wrapped, wrapped + 1];
    if (outward > 0) edge.reverse();
    triangles.push(...edge);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  geometry.setIndex(triangles);
  return geometry;
}

/** 控制接觸圖形的持續時間、地底出入與可覆蓋的同側筆畫。 */
export interface AssassinStampMotion {
  readonly channel?: string;
  readonly delayMs?: number;
  /** 從中心向外擴張的終點倍率。減少動態時停用。 */
  readonly expand?: number;
  readonly rise?: number;
  readonly liftAtMs?: number;
  readonly holdMs?: number;
  readonly driftX?: number;
  readonly driftY?: number;
  readonly detail?: boolean;
  readonly order?: number;
}

/** 依世界落點與方向擺放剪影，由技能圖層管理其生命週期。 */
export interface AssassinFxCanvas {
  stamp(x: number, y: number, lift: number, duration: number, parts: readonly AssassinFxPiece[], angle?: number, motion?: AssassinStampMotion): void;
}
