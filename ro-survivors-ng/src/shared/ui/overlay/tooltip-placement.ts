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
  const view = anchor.ownerDocument.defaultView;
  if (!view) return;
  const hasPopover = typeof panel.showPopover === 'function';
  if (hasPopover) {
    if (!panel.matches(':popover-open')) panel.showPopover();
  } else {
    panel.removeAttribute('popover');
    panel.style.left = '0px';
    panel.style.top = '0px';
  }
  const visible = view.visualViewport;
  const viewport = { width: visible?.width ?? view.innerWidth, height: visible?.height ?? view.innerHeight };
  const offsetLeft = visible?.offsetLeft ?? 0;
  const offsetTop = visible?.offsetTop ?? 0;
  const rect = anchor.getBoundingClientRect();
  const box = panel.getBoundingClientRect();
  const measuredScale = panel.offsetWidth > 0 ? box.width / panel.offsetWidth : 1;
  const scale = panel.currentCSSZoom || measuredScale || 1;
  panel.style.maxWidth = Math.max(0, Math.min(viewport.width - 16, maxViewportWidth)) / scale + 'px';
  panel.style.maxHeight = Math.max(0, viewport.height - 16) / scale + 'px';
  const trigger = { left: rect.left - offsetLeft, top: rect.top - offsetTop, bottom: rect.bottom - offsetTop, width: rect.width };
  const { left, top } = placeRoTooltip(trigger, panel.getBoundingClientRect(), viewport, scale, prefer);
  // 未進入頂層時，固定定位原點可能受祖先元素影響。
  const originLeft = hasPopover ? 0 : box.left;
  const originTop = hasPopover ? 0 : box.top;
  panel.style.left = left + (offsetLeft - originLeft) / scale + 'px';
  panel.style.top = top + (offsetTop - originTop) / scale + 'px';
}
