import type { SpriteAsset } from '../resources/sprite.types';
import type { PaperdollEquipmentAssets, PaperdollLayer } from '../resources/paperdoll.types';
import { composePaperdollLayers, getSpriteFrameEntry, measurePaperdollBounds } from '../sprites/paperdoll-layers';

/** 預覽只借用已解碼的圖像，不持有遊戲中的角色或裝備欄。 */
export interface PreviewSprite {
  readonly body: SpriteAsset;
  readonly head?: SpriteAsset;
  readonly equipment?: PaperdollEquipmentAssets;
}

/** 合併待機和選取動作的邊界，播放時維持相同尺寸。 */
export interface MeasuredPreview extends PreviewSprite {
  readonly action: 'idle' | 'ready' | 'walk';
  readonly bounds: ReturnType<typeof measurePaperdollBounds>;
}

/** 武器與盾牌的待機影格透明。選取角色時改用備戰姿勢。 */
export function previewPose(equipment?: Pick<PaperdollEquipmentAssets, 'weapon' | 'shield'>): 'ready' | 'walk' {
  return equipment?.weapon || equipment?.shield ? 'ready' : 'walk';
}

/** 只在素材或指定姿勢變更時量測，避免每一幀都掃描整組圖集。 */
export function measurePreview(sprite: PreviewSprite, pose: 'idle' | 'ready' | 'walk' = previewPose(sprite.equipment)): MeasuredPreview {
  const { body, head, equipment } = sprite;
  return { ...sprite, action: pose, bounds: measurePaperdollBounds(body, head, equipment, ['idle', pose], 0) };
}

/** 清除上一幀並保留像素邊界。畫布大小由各種預覽決定。 */
function surface(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

/** 依部位順序繪製。只有戰鬥頭像要求圖塊寬高對齊整數畫素。 */
function paint(ctx: CanvasRenderingContext2D, layers: readonly PaperdollLayer[],
  anchorX: number, anchorY: number, scale: number, options?: { roundSize: boolean }): void {
  for (const { asset, entry, dx, dy } of layers) {
    const frame = asset.data.frames[entry[0]];
    if (!frame) continue;
    const [sx, sy, w, h, ox = 0, oy = 0] = frame;
    if (w <= 0 || h <= 0) continue;
    ctx.drawImage(asset.image, sx, sy, w, h,
      Math.round(anchorX + (dx - ox) * scale), Math.round(anchorY + (dy - oy) * scale),
      options?.roundSize ? Math.round(w * scale) : w * scale, options?.roundSize ? Math.round(h * scale) : h * scale);
  }
}

/** 依創角畫布高度縮放，保留原動作延遲與腳底位置。 */
export function drawCreationPreview(canvas: HTMLCanvasElement, sprite: PreviewSprite | null,
  action: string, direction: number, timeMs: number): void {
  const ctx = surface(canvas);
  if (!ctx || !sprite) return;
  const delay = Math.max(25, sprite.body.data.actions[action]?.delay ?? 100);
  const layers = composePaperdollLayers(sprite.body, sprite.head, undefined, action, direction, Math.floor(timeMs / delay));
  paint(ctx, layers, canvas.width / 2, canvas.height * 0.82, canvas.height >= 200 ? 2.35 : 1);
}

/** 依選角欄位的最小尺寸與裝備邊界留白。未選取時只畫待機影格。 */
export function drawSlotPreview(canvas: HTMLCanvasElement, sprite: MeasuredPreview | null,
  selected: boolean, frame: number): void {
  if (!sprite) {
    surface(canvas);
    return;
  }
  const { bounds, body, head, equipment } = sprite;
  const padding = 4;
  const width = Math.max(90, 2 * Math.ceil(Math.max(-bounds.x0, bounds.x1)) + padding * 2);
  const height = Math.max(105, Math.ceil(bounds.y1 - bounds.y0) + padding * 2);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = surface(canvas);
  if (!ctx) return;
  const layers = composePaperdollLayers(body, head, equipment, selected ? sprite.action : 'idle', 0, frame);
  paint(ctx, layers, width / 2, height - padding - bounds.y1, 1);
}

/** 保留裝備欄及造型視窗的頭飾空間，陰影以腳底為中心。 */
export function drawEquipmentPreview(canvas: HTMLCanvasElement, sprite: MeasuredPreview | null,
  direction: number, frame: number, showShadow: boolean): void {
  const ctx = surface(canvas);
  if (!ctx || !sprite) return;
  const { bounds, body, head, equipment, action } = sprite;
  const { width, height } = canvas;
  const padTop = 10;
  const padBottom = showShadow ? 24 : 12;
  const contentWidth = Math.max(80, Math.max(-bounds.x0, bounds.x1) * 2);
  const contentHeight = Math.max(92, bounds.y1 - bounds.y0);
  const scale = Math.min(Math.max(1, width - 12) / contentWidth,
    Math.max(1, height - padTop - padBottom) / contentHeight, 2.15);
  const x = width / 2;
  const y = Math.max(padTop - bounds.y0 * scale, height - padBottom - bounds.y1 * scale);
  if (showShadow) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y, 34, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  paint(ctx, composePaperdollLayers(body, head, equipment, action, direction, frame), x, y, scale);
}

/** 將寵物待機影格置中，預留四像素邊距。 */
export function drawPetPreview(canvas: HTMLCanvasElement, asset: SpriteAsset, size: number): void {
  const ctx = surface(canvas);
  const entry = getSpriteFrameEntry(asset.data, 'idle', 0, 0);
  const frame = entry && asset.data.frames[entry[0]];
  if (!ctx || !frame) return;
  const [x, y, width, height] = frame;
  if (!width || !height) return;
  const scale = Math.min((size - 4) / width, (size - 4) / height, 2.4);
  ctx.drawImage(asset.image, x, y, width, height,
    (size - width * scale) / 2, (size - height * scale) / 2, width * scale, height * scale);
}

/** 依頭部錨點裁切戰鬥頭像，缺少頭部圖像時以身體預設位置取景。 */
export function drawBattlePortrait(canvas: HTMLCanvasElement, appearance: PreviewSprite): boolean {
  const layers = composePaperdollLayers(appearance.body, appearance.head, appearance.equipment, 'idle', 0, 0);
  if (layers.length === 0) return false;
  canvas.width = 96;
  canvas.height = 96;
  const ctx = surface(canvas);
  if (!ctx) return false;
  const scale = 2.2;
  const headLayer = layers.find((layer) => layer.role === 'head');
  const headFrame = headLayer ? headLayer.asset.data.frames[headLayer.entry[0]] : undefined;
  const headCenterX = headLayer && headFrame
    ? headLayer.dx - (headFrame[4] ?? 0) + (headFrame[2] ?? 0) / 2
    : 0;
  const headCenterY = headLayer && headFrame
    ? headLayer.dy - (headFrame[5] ?? 0) + (headFrame[3] ?? 0) / 2
    : -70;
  const anchorX = 96 / 2 - headCenterX * scale;
  const anchorY = 96 * 0.44 - headCenterY * scale;
  paint(ctx, layers, anchorX, anchorY, scale, { roundSize: true });
  return true;
}
