import type { SpriteAsset } from '../resources/sprite.types';
import type { PaperdollEquipmentAssets, PaperdollLayer } from '../resources/paperdoll.types';
import { composePaperdollLayers, getSpriteFrameEntry, measurePaperdollBounds } from '../sprites/paperdoll-layers';
import { PlayerPaperdollAtlases, type PlayerPaperdollParts } from '../sprites/player-paperdoll-atlases';
import { enhancePlayerThumbnail } from '../sprites/player-atlas-enhancement';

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

/** 管理單張 2D 畫布的可見尺寸及圖集，縮放與換裝完成時要求重畫。 */
export class PaperdollPreviewSurface {
  private readonly atlases = new PlayerPaperdollAtlases();
  private readonly observer?: ResizeObserver;
  private readonly view: Window | null;
  private cssWidth = 0;
  private cssHeight = 0;

  /** 隨畫布顯示大小調整解析度。呼叫端卸載畫布前須釋放。 */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly redraw: () => void) {
    this.view = canvas.ownerDocument.defaultView;
    this.measure();
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(this.resize);
      this.observer.observe(canvas);
    }
    this.view?.addEventListener('resize', this.resize);
  }

  /** 只處理當前可見外觀，保留原圖至整組可用時重畫。 */
  setAppearance(parts: PlayerPaperdollParts | null): void {
    this.atlases.setAppearance(parts, this.redraw);
  }

  /** 取得同一角色已完成的強化部件。 */
  imageFor(asset: SpriteAsset): HTMLCanvasElement | undefined {
    return this.atlases.imageFor(asset);
  }

  /** 設定繪圖緩衝並保留實際 CSS 佈局。停止放大隱藏或尚未配置的畫布。 */
  density(width: number, height: number): number {
    const zoom = this.cssWidth && this.cssHeight
      ? Math.min(this.cssWidth / width, this.cssHeight / height) : 1;
    return Math.max(0.25, Math.min(4, zoom * (this.view?.devicePixelRatio || 1)));
  }

  /** 離場後斷開尺寸監聽並歸還放大圖集。 */
  dispose(): void {
    this.observer?.disconnect();
    this.view?.removeEventListener('resize', this.resize);
    this.atlases.release();
  }

  /** 只在 CSS 尺寸可能改變時取樣佈局，避免逐幀讀取。 */
  private measure(): void {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.cssWidth = width;
    this.cssHeight = height;
  }

  /** 當顯示盒或 DPR 改變時同步繪圖緩衝。 */
  private readonly resize = (): void => {
    this.measure();
    this.redraw();
  };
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

/** 依畫布顯示尺寸配置實體像素。繪圖仍使用原本的邏輯座標。 */
function playerSurface(canvas: HTMLCanvasElement, width: number, height: number, preview?: PaperdollPreviewSurface):
  CanvasRenderingContext2D | null {
  const density = preview?.density(width, height) ?? 1;
  const backingWidth = Math.max(1, Math.round(width * density));
  const backingHeight = Math.max(1, Math.round(height * density));
  if (canvas.width !== backingWidth) canvas.width = backingWidth;
  if (canvas.height !== backingHeight) canvas.height = backingHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (preview) ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, backingWidth, backingHeight);
  if (preview) ctx.setTransform(backingWidth / width, 0, 0, backingHeight / height, 0, 0);
  return ctx;
}

/** 依部位順序繪製。只有戰鬥頭像要求圖塊寬高對齊整數畫素。 */
function paint(ctx: CanvasRenderingContext2D, layers: readonly PaperdollLayer[],
  anchorX: number, anchorY: number, scale: number, options?: {
    roundSize?: boolean; atlases?: Pick<PlayerPaperdollAtlases, 'imageFor'>; thumbnail?: boolean;
  }): void {
  for (const { asset, entry, dx, dy } of layers) {
    const frame = asset.data.frames[entry[0]];
    if (!frame) continue;
    const [sx, sy, w, h, ox = 0, oy = 0] = frame;
    if (w <= 0 || h <= 0) continue;
    const image = options?.atlases?.imageFor(asset);
    const tile = options?.thumbnail ? enhancePlayerThumbnail(asset, frame) : undefined;
    const density = image || tile ? 2 : 1;
    ctx.imageSmoothingEnabled = Boolean(image || tile);
    ctx.drawImage(tile ?? image ?? asset.image, tile ? 0 : sx * density, tile ? 0 : sy * density, w * density, h * density,
      Math.round(anchorX + (dx - ox) * scale), Math.round(anchorY + (dy - oy) * scale),
      options?.roundSize ? Math.round(w * scale) : w * scale, options?.roundSize ? Math.round(h * scale) : h * scale);
    if (tile) tile.width = 0;
  }
}

/** 依創角畫布高度縮放，保留原動作延遲與腳底位置。 */
export function drawCreationPreview(canvas: HTMLCanvasElement, sprite: PreviewSprite | null,
  action: string, direction: number, timeMs: number,
  preview?: PaperdollPreviewSurface, width = canvas.width, height = canvas.height): void {
  const ctx = playerSurface(canvas, width, height, preview);
  if (!ctx || !sprite) return;
  const delay = Math.max(25, sprite.body.data.actions[action]?.delay ?? 100);
  const layers = composePaperdollLayers(sprite.body, sprite.head, undefined, action, direction, Math.floor(timeMs / delay));
  paint(ctx, layers, width / 2, height * 0.82, height >= 200 ? 2.35 : 1, { atlases: preview });
}

/** 依選角欄位的最小尺寸與裝備邊界留白。未選取時只畫待機影格。 */
export function drawSlotPreview(canvas: HTMLCanvasElement, sprite: MeasuredPreview | null,
  selected: boolean, frame: number, preview?: PaperdollPreviewSurface): void {
  if (!sprite) {
    playerSurface(canvas, 90, 105, preview);
    return;
  }
  const { bounds, body, head, equipment } = sprite;
  const padding = 4;
  const width = Math.max(90, 2 * Math.ceil(Math.max(-bounds.x0, bounds.x1)) + padding * 2);
  const height = Math.max(105, Math.ceil(bounds.y1 - bounds.y0) + padding * 2);
  const ctx = playerSurface(canvas, width, height, preview);
  if (!ctx) return;
  const layers = composePaperdollLayers(body, head, equipment, selected ? sprite.action : 'idle', 0, frame);
  paint(ctx, layers, width / 2, height - padding - bounds.y1, 1, { atlases: preview });
}

/** 保留裝備欄及造型視窗的頭飾空間，陰影以腳底為中心。 */
export function drawEquipmentPreview(canvas: HTMLCanvasElement, sprite: MeasuredPreview | null,
  direction: number, frame: number, showShadow: boolean,
  preview?: PaperdollPreviewSurface, width = canvas.width, height = canvas.height): void {
  const ctx = playerSurface(canvas, width, height, preview);
  if (!ctx || !sprite) return;
  const { bounds, body, head, equipment, action } = sprite;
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
  paint(ctx, composePaperdollLayers(body, head, equipment, action, direction, frame), x, y, scale, { atlases: preview });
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
export function drawBattlePortrait(canvas: HTMLCanvasElement, appearance: PreviewSprite,
  thumbnail = false, density = 1): boolean {
  const layers = composePaperdollLayers(appearance.body, appearance.head, appearance.equipment, 'idle', 0, 0);
  if (layers.length === 0) return false;
  canvas.width = 96 * density;
  canvas.height = 96 * density;
  const ctx = surface(canvas);
  if (!ctx) return false;
  if (density !== 1) ctx.setTransform(density, 0, 0, density, 0, 0);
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
  paint(ctx, layers, anchorX, anchorY, scale, { roundSize: true, thumbnail });
  return true;
}

/** 只處理色票可見的頭部或身體影格，畫完即釋放暫存。 */
export function drawPlayerPaletteSwatch(canvas: HTMLCanvasElement, asset: SpriteAsset): void {
  const entry = getSpriteFrameEntry(asset.data, 'idle', 0, 0);
  const frame = entry && asset.data.frames[entry[0]];
  if (!frame || frame[2] <= 0 || frame[3] <= 0) return;
  const density = Math.min(4, canvas.ownerDocument.defaultView?.devicePixelRatio || 1);
  canvas.width = Math.round(30 * density);
  canvas.height = canvas.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const [sx, sy, width, height] = frame;
  const scale = Math.min(28 / width, 28 / height, 1.5) * canvas.width / 30;
  const tile = enhancePlayerThumbnail(asset, frame);
  ctx.imageSmoothingEnabled = Boolean(tile);
  ctx.drawImage(tile ?? asset.image, tile ? 0 : sx, tile ? 0 : sy,
    tile ? tile.width : width, tile ? tile.height : height,
    (canvas.width - width * scale) / 2, (canvas.height - height * scale) / 2, width * scale, height * scale);
  if (tile) tile.width = 0;
}
