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
  const top = prefer === 'above' && above >= 8 ? above : fitsBelow ? below : Math.max(8, above);
  const validScale = scale > 0 && Number.isFinite(scale) ? scale : 1;
  return { left: left / validScale, top: top / validScale };
}
