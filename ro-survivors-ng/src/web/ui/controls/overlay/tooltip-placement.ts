import { clampTooltipPosition } from './overlay-state';

/** 錨點在視窗座標中的外框，供提示與畫面邊緣對齊。 */
export interface TooltipAnchorRect {
  readonly left: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
}

/** 已套用畫面縮放後的尺寸。 */
interface Size {
  readonly width: number;
  readonly height: number;
}

/** 以視窗像素避開邊緣，再換回提示容器的 CSS 像素。 */
export function placeRoTooltip(
  anchor: TooltipAnchorRect,
  box: Size,
  viewport: Size,
  scale = 1,
  prefer: 'below' | 'above' = 'below',
  gap = 8,
): { left: number; top: number } {
  const left = Math.max(8, Math.min(viewport.width - box.width - 8, anchor.left + (anchor.width - box.width) / 2));
  const below = anchor.bottom + gap;
  const above = anchor.top - box.height - gap;
  const fitsBelow = below + box.height <= viewport.height - 8;
  const preferredTop = prefer === 'above' && above >= 8 ? above : fitsBelow ? below : above;
  const top = Math.max(8, Math.min(viewport.height - box.height - 8, preferredTop));
  const validScale = scale > 0 && Number.isFinite(scale) ? scale : 1;
  return { left: left / validScale, top: top / validScale };
}

/** 讀取錨點所在介面所指定的絕對倍率，供移出原容器的提示使用。 */
export function readRoAnchoredTooltipZoom(anchor: HTMLElement): number | null {
  const value = anchor.ownerDocument.defaultView?.getComputedStyle(anchor)
    .getPropertyValue('--ro-anchored-tooltip-zoom');
  const zoom = Number(value);
  return Number.isFinite(zoom) && zoom > 0 ? zoom : null;
}

/** 顯示並定位提示容器，依可視視窗與實際 CSS 縮放限制提示範圍。 */
export function layoutRoTooltip(
  anchor: HTMLElement,
  panel: HTMLElement,
  prefer: 'below' | 'above' = 'above',
  maxViewportWidth = Infinity,
): void {
  const hasPopover = typeof panel.showPopover === 'function';
  if (hasPopover) {
    if (!panel.matches(':popover-open')) panel.showPopover();
  } else {
    panel.removeAttribute('popover');
    panel.style.left = '0px';
    panel.style.top = '0px';
  }
  const anchorZoom = readRoAnchoredTooltipZoom(anchor);
  panel.style.removeProperty('--ro-tooltip-zoom');
  panel.style.overflowY = anchorZoom === null ? '' : 'auto';
  if (anchorZoom !== null) {
    // 個別提示也可能仍在縮放過的視窗內，先取得祖先倍率，避免重複縮放。
    panel.style.setProperty('--ro-tooltip-zoom', '1');
    const inheritedZoom = measureTooltipContext(panel)?.scale ?? 1;
    panel.style.setProperty('--ro-tooltip-zoom', String(anchorZoom / inheritedZoom));
  }
  const context = measureTooltipContext(panel);
  if (!context) return;
  const { viewport, offsetLeft, offsetTop, scale, origin } = context;
  const rect = anchor.getBoundingClientRect();
  const gap = 8 * (anchorZoom ?? 1);
  panel.style.maxWidth = Math.max(0, Math.min(viewport.width - 16, maxViewportWidth * (anchorZoom ?? 1))) / scale + 'px';
  panel.style.maxHeight = Math.max(0, viewport.height - 16) / scale + 'px';
  const trigger = { left: rect.left - offsetLeft, top: rect.top - offsetTop, bottom: rect.bottom - offsetTop, width: rect.width };
  const box = panel.getBoundingClientRect();
  const { left, top } = placeRoTooltip(trigger, box, viewport, scale, prefer, gap);
  const safe = anchorZoom === null ? { left, top } : avoidTooltipControl(anchor, panel, context, box, left, top, gap);
  // 未進入頂層時，固定定位原點可能受祖先元素影響。
  const originLeft = hasPopover ? 0 : origin.left;
  const originTop = hasPopover ? 0 : origin.top;
  panel.style.left = safe.left + (offsetLeft - originLeft) / scale + 'px';
  panel.style.top = safe.top + (offsetTop - originTop) / scale + 'px';
}

/** 提示優先避開整個控制區。上下空間不足時，可改放在按鈕欄之間。 */
function avoidTooltipControl(
  anchor: HTMLElement,
  panel: HTMLElement,
  context: NonNullable<ReturnType<typeof measureTooltipContext>>,
  box: Size,
  left: number,
  top: number,
  gap: number,
): { left: number; top: number } {
  const control = anchor.closest('[data-ro-tooltip-region]')?.querySelector<HTMLElement>('[data-ro-tooltip-avoid]');
  if (!control || control.ownerDocument.defaultView?.getComputedStyle(control).visibility === 'hidden') return { left, top };
  const { scale, offsetLeft, offsetTop, viewport } = context;
  const rect = control.getBoundingClientRect();
  const x = left * scale;
  const y = top * scale;
  const upper = rect.top - offsetTop;
  const lower = rect.bottom - offsetTop;
  if (!rect.width || !rect.height ||
      x + box.width <= rect.left - offsetLeft || x >= rect.right - offsetLeft ||
      y + box.height <= upper || y >= lower) return { left, top };

  const above = Math.max(0, upper - gap - 8);
  const below = Math.max(0, viewport.height - 8 - lower - gap);
  if (control.dataset['roTooltipAvoid'] === 'buttons' && box.height > Math.max(above, below)) {
    // 矮螢幕仍可容納完整說明時，沿用最大欄間距，不縮小文字或遮住加減按鈕。
    const buttons = Array.from(control.querySelectorAll('button'), button => button.getBoundingClientRect())
      .filter(button => button.width > 0).sort((a, b) => a.left - b.left);
    let start = 8;
    let widest = 0;
    let column = 0;
    for (const button of buttons) {
      const width = button.left - offsetLeft - gap - start;
      if (width > widest) {
        widest = width;
        column = start;
      }
      start = Math.max(start, button.right - offsetLeft + gap);
    }
    if (viewport.width - 8 - start > widest) {
      widest = viewport.width - 8 - start;
      column = start;
    }
    if (widest > 0) {
      const previousWidth = panel.style.maxWidth;
      panel.style.maxWidth = Math.min(widest, box.width) / scale + 'px';
      const height = panel.getBoundingClientRect().height;
      if (height <= viewport.height - 16 && panel.scrollHeight <= panel.clientHeight) {
        return { left: column / scale, top: Math.min(top, (viewport.height - height - 8) / scale) };
      }
      panel.style.maxWidth = previousWidth;
    }
  }
  const placeAbove = above >= below;
  panel.style.maxHeight = Math.max(above, below) / scale + 'px';
  const height = panel.getBoundingClientRect().height;
  return { left, top: (placeAbove ? Math.max(8, upper - gap - height) : lower + gap) / scale };
}

/** 將版面視窗座標的提示限於可視範圍，並換算成固定定位的實際 CSS 座標。 */
export function layoutRoPointTooltip(
  point: { readonly x: number; readonly y: number },
  panel: HTMLElement,
  maxViewportWidth = Infinity,
): void {
  // 全域提示可能從錨定切換成游標定位，先清除上一個錨點的倍率。
  panel.style.removeProperty('--ro-tooltip-zoom');
  panel.style.overflowY = '';
  // 先量測 CSS 原點，避免祖先的定位偏移或前一次座標影響尺寸。
  panel.style.left = '0px';
  panel.style.top = '0px';
  const context = measureTooltipContext(panel);
  if (!context) return;
  const { viewport, offsetLeft, offsetTop, scale, origin } = context;
  const padding = 12;
  const maxWidth = Math.max(0, Math.min(viewport.width - padding * 2, maxViewportWidth)) / scale;
  panel.style.maxWidth = `min(300px, ${maxWidth}px)`;
  panel.style.maxHeight = Math.max(0, viewport.height - padding * 2) / scale + 'px';
  const { width, height } = panel.getBoundingClientRect();
  const { left, top } = clampTooltipPosition(
    point.x - offsetLeft, point.y - offsetTop, viewport.width, viewport.height, width, height, padding,
  );
  panel.style.left = (left + offsetLeft - origin.left) / scale + 'px';
  panel.style.top = (top + offsetTop - origin.top) / scale + 'px';
}

/** 取得可視視窗與實際 CSS 縮放，供兩種提示共用座標換算。 */
function measureTooltipContext(panel: HTMLElement) {
  const view = panel.ownerDocument.defaultView;
  if (!view) return null;
  const visible = view.visualViewport;
  const origin = panel.getBoundingClientRect();
  const measuredScale = panel.offsetWidth > 0 ? origin.width / panel.offsetWidth : 1;
  return {
    viewport: { width: visible?.width ?? view.innerWidth, height: visible?.height ?? view.innerHeight },
    offsetLeft: visible?.offsetLeft ?? 0,
    offsetTop: visible?.offsetTop ?? 0,
    scale: panel.currentCSSZoom || measuredScale || 1,
    origin,
  };
}
