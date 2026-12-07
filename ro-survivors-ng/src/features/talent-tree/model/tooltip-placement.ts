/** A rectangle in viewport pixels. */
export interface ViewportRect {
  readonly left: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
}

/**
 * Places the talent tooltip like the original talents-C3qgea03.js `A()`:
 * centered under the talent, 8 px below it; above it when it does not fit below.
 * `scale` is the CSS zoom of the tooltip's container. The original divides by `--ui`.
 * The result is in the container's CSS pixels.
 */
export function placeTalentTooltip(
  anchor: ViewportRect,
  box: { readonly width: number; readonly height: number },
  viewport: { readonly width: number; readonly height: number },
  scale = 1,
): { left: number; top: number } {
  const left = Math.max(8, Math.min(viewport.width - box.width - 8, anchor.left + anchor.width / 2 - box.width / 2));
  const below = anchor.bottom + 8;
  const top = below + box.height <= viewport.height - 8 ? below : Math.max(8, anchor.top - box.height - 8);
  const s = scale > 0 && Number.isFinite(scale) ? scale : 1;
  return { left: left / s, top: top / s };
}
