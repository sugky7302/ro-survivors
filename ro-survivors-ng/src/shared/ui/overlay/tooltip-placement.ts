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
  const context = measureTooltipContext(panel);
  if (!context) return;
  const { viewport, offsetLeft, offsetTop, scale, origin } = context;
  const rect = anchor.getBoundingClientRect();
  panel.style.maxWidth = Math.max(0, Math.min(viewport.width - 16, maxViewportWidth)) / scale + 'px';
  panel.style.maxHeight = Math.max(0, viewport.height - 16) / scale + 'px';
  const trigger = { left: rect.left - offsetLeft, top: rect.top - offsetTop, bottom: rect.bottom - offsetTop, width: rect.width };
  const { left, top } = placeRoTooltip(trigger, panel.getBoundingClientRect(), viewport, scale, prefer);
  // 未進入頂層時，固定定位原點可能受祖先元素影響。
  const originLeft = hasPopover ? 0 : origin.left;
  const originTop = hasPopover ? 0 : origin.top;
  panel.style.left = left + (offsetLeft - originLeft) / scale + 'px';
  panel.style.top = top + (offsetTop - originTop) / scale + 'px';
}

/** 將版面視窗座標的提示限於可視範圍，並換算成固定定位的實際 CSS 座標。 */
export function layoutRoPointTooltip(
  point: { readonly x: number; readonly y: number },
  panel: HTMLElement,
  maxViewportWidth = Infinity,
): void {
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
