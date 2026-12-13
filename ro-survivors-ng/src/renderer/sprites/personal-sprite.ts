import type { SpriteAsset, SpriteData } from '../resources/sprite.types';

/** 本機素材的單個圖層。延伸欄位依序是 RGBA、縮放和角度。 */
type SourceLayer = readonly [
  x: number, y: number, frame: number, mirror: number,
  r?: number, g?: number, b?: number, a?: number, scaleX?: number, scaleY?: number, rotation?: number,
];

/** 使用者提供的本機圖集描述。原始動作以八個方向為一組。 */
export interface PersonalSpriteSource {
  readonly sheet: string;
  readonly indexedSheet?: string;
  readonly paletteRows?: readonly string[];
  readonly frames: ReadonlyArray<readonly [number, number, number, number]>;
  readonly actions: ReadonlyArray<{
    readonly delay: number;
    readonly frames: ReadonlyArray<{ readonly anchor?: readonly number[]; readonly layers: readonly SourceLayer[] }>;
  }>;
}

/** 同一圖塊能依動作使用不同的繪圖原點。 */
interface Tile {
  readonly source: PersonalSpriteSource['frames'][number];
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly mirror: boolean;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly rotation: number;
  readonly tint: readonly [number, number, number, number];
}

const ACTIONS = [
  'idle', 'walk', 'sit', 'pickup', 'ready', 'attack', 'hurt',
  'freeze', 'dead', 'freeze2', 'attack2', 'attack3', 'cast',
];
const ATLAS_WIDTH = 1024;

/** 將本機素材的絕對位置與頭部錨點轉換為紙娃娃圖集。 */
export function compilePersonalSprite(source: PersonalSpriteSource): {
  readonly data: SpriteData;
  readonly tiles: readonly Tile[];
  readonly height: number;
} {
  const frames: number[][] = [];
  const tiles: Tile[] = [];
  const tileCache = new Map<string, Tile>();
  const frameCache = new Map<string, number>();
  const actions: Record<string, SpriteData['actions'][string]> = {};
  let x = 0;
  let y = 0;
  let rowHeight = 0;

  /** 圖集的圖塊依來源裁切、翻轉、縮放和顏色去重。 */
  function tileFor(layer: SourceLayer): Tile | undefined {
    const [, , index, mirror, r = 255, g = 255, b = 255, a = 255,
      scaleX = 1, scaleY = 1, degrees = 0] = layer;
    const rect = source.frames[index];
    if (!rect || rect[2] <= 0 || rect[3] <= 0 || a <= 0 || scaleX === 0 || scaleY === 0) return undefined;
    const key = [index, mirror, r, g, b, a, scaleX, scaleY, degrees].join(',');
    const saved = tileCache.get(key);
    if (saved) return saved;
    const rotation = degrees * Math.PI / 180;
    const sin = Math.abs(Math.sin(rotation));
    const cos = Math.abs(Math.cos(rotation));
    const w = Math.abs(rect[2] * scaleX);
    const h = Math.abs(rect[3] * scaleY);
    const width = Math.ceil(w * cos + h * sin - 1e-8);
    const height = Math.ceil(w * sin + h * cos - 1e-8);
    if (x > 0 && x + width > ATLAS_WIDTH) {
      x = 0;
      y += rowHeight;
      rowHeight = 0;
    }
    const tile: Tile = { source: rect, x, y, width, height, mirror: mirror === 1, scaleX, scaleY, rotation, tint: [r, g, b, a] };
    tiles.push(tile);
    tileCache.set(key, tile);
    x += width;
    rowHeight = Math.max(rowHeight, height);
    return tile;
  }

  for (const [index, action] of ACTIONS.entries()) {
    const group = source.actions.slice(index * 8, index * 8 + 8);
    if (group.length === 0) continue;
    actions[action] = {
      delay: Math.max(25, (group[0]?.delay ?? 4) * 25),
      dirs: group.map((direction) => direction.frames.map(({ anchor, layers }) => {
        const layer = layers[0];
        const tile = layer && tileFor(layer);
        if (!tile) return -1;
        const originX = tile.width / 2 - layer[0];
        const originY = tile.height / 2 - layer[1];
        const key = [tile.x, tile.y, originX, originY].join(',');
        let frame = frameCache.get(key);
        if (frame === undefined) {
          frame = frames.length;
          frameCache.set(key, frame);
          frames.push([tile.x, tile.y, tile.width, tile.height, originX, originY]);
        }
        return [frame, anchor?.[0] ?? 0, anchor?.[1] ?? 0];
      })),
    };
  }
  return { data: { frames, actions }, tiles, height: y + rowHeight };
}

/** 套用 RGB 色盤，並使用原圖保留索引圖未記錄的透明度。 */
function colorHair(
  original: HTMLImageElement, indexed: HTMLImageElement, palette: string, createCanvas: () => HTMLCanvasElement,
): HTMLCanvasElement {
  const canvas = createCanvas();
  canvas.width = indexed.width;
  canvas.height = indexed.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('無法建立本機髮色畫布。');
  context.drawImage(indexed, 0, 0);
  const indices = context.getImageData(0, 0, canvas.width, canvas.height).data;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(original, 0, 0);
  const colors = context.getImageData(0, 0, canvas.width, canvas.height);
  const rgb = Uint8Array.from(palette.match(/../g) ?? [], (hex) => Number.parseInt(hex, 16));
  for (let offset = 0; offset < colors.data.length; offset += 4) {
    if (colors.data[offset + 3] === 0) continue;
    const index = indices[offset] * 3;
    colors.data[offset] = rgb[index];
    colors.data[offset + 1] = rgb[index + 1];
    colors.data[offset + 2] = rgb[index + 2];
  }
  context.putImageData(colors, 0, 0);
  return canvas;
}

/** 繪製已編排圖塊，保留原素材的翻轉、旋轉、縮放及染色。 */
export function renderPersonalSprite(
  image: HTMLImageElement,
  indexed: HTMLImageElement | undefined,
  source: PersonalSpriteSource,
  paletteRow: number,
  createCanvas: () => HTMLCanvasElement,
): SpriteAsset {
  const { data, tiles, height } = compilePersonalSprite(source);
  const palette = source.paletteRows?.[paletteRow - 1];
  const pixels = palette && indexed ? colorHair(image, indexed, palette, createCanvas) : image;
  const canvas = createCanvas();
  canvas.width = Math.max(1, ...tiles.map(({ x, width }) => x + width));
  canvas.height = Math.max(1, height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('無法建立本機造型畫布。');
  context.imageSmoothingEnabled = false;
  for (const tile of tiles) {
    const [sx, sy, width, tileHeight] = tile.source;
    const [r, g, b, a] = tile.tint;
    context.save();
    context.translate(tile.x + tile.width / 2, tile.y + tile.height / 2);
    context.rotate(tile.rotation);
    context.scale((tile.mirror ? -1 : 1) * tile.scaleX, tile.scaleY);
    context.globalAlpha = a / 255;
    context.drawImage(pixels, sx, sy, width, tileHeight, -width / 2, -tileHeight / 2, width, tileHeight);
    context.restore();
    if (r === 255 && g === 255 && b === 255) continue;
    const colors = context.getImageData(tile.x, tile.y, tile.width, tile.height);
    for (let offset = 0; offset < colors.data.length; offset += 4) {
      colors.data[offset] *= r / 255;
      colors.data[offset + 1] *= g / 255;
      colors.data[offset + 2] *= b / 255;
    }
    context.putImageData(colors, tile.x, tile.y);
  }
  return { image: canvas, data };
}
