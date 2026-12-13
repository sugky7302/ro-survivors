/**
 * 戰鬥 HUD 血條顏色（使用者 2026-12-08 的需求）。
 *
 * - 50% 以上：原作顏色 `hsl(212 85% L)`（L = 22 + 0.4×hp%，見原作 `.bar.hp>div`）。
 * - 50% → 25%：琥珀橘（45°）逐變紅（0°），40% 左右是橘、25% 是紅。
 * - 25% 以下：紅色，只微調飽和度，亮度照原作公式繼續變暗。
 * 色調在 50% 以下每一段都是連續函式，所以血量下降時顏色會逐格變化；
 * 跨過 50% 的藍→暖色切換由填色的 `background-color` transition 過渡，不會瞬間跳色。
 */

/** 血條色調，對應 HUD 上的 `--hp-h`、`--hp-s`、`--hp-l` 三個 CSS 自訂屬性。 */
export interface HpBarTone {
  /** 色相（度）。 */
  readonly h: number;
  /** 飽和度（%）。 */
  readonly s: number;
  /** 亮度（%）。 */
  readonly l: number;
}

/** 原作血條的色相與飽和度（50% 以上維持不變）。 */
export const HP_BASE_HUE = 212;
export const HP_BASE_SATURATION = 85;
/** 剛跨過 50% 的暖色起點（琥珀橘）。 */
export const HP_WARNING_HUE = 45;
export const HP_WARNING_SATURATION = 92;
/** 25% 以下的紅色。 */
export const HP_CRITICAL_HUE = 0;
export const HP_CRITICAL_SATURATION = 88;

/** 暖色由橘走到紅的比例區間。 */
const WARNING_FROM = 0.5;
const CRITICAL_AT = 0.25;

/** 依血量比例在相鄰色階間插值。 */
function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/** 把比例夾在 0..1，非數值視為 0。 */
function clampRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0;
  return Math.max(0, Math.min(1, ratio));
}

/** 原作 `--hp-l = round(22 + 0.4*k)`（k = hp%）；血量越低條身越暗。 */
export function hpBarLightness(ratio: number): number {
  return Math.round(22 + 0.4 * (clampRatio(ratio) * 100));
}

/**
 * 依血量比例（0..1）取得血條色調。
 *
 * 回傳值只描述「當前血量該有的顏色」；50% 的藍→橘切換需要搭配 HUD 的暖色圖層淡入，
 * 才能同時滿足「40% 是橘色」與「不要在門檻瞬間跳色」。
 */
export function hpBarTone(ratio: number): HpBarTone {
  const clamped = clampRatio(ratio);
  const l = hpBarLightness(clamped);
  if (clamped >= WARNING_FROM) {
    return { h: HP_BASE_HUE, s: HP_BASE_SATURATION, l };
  }
  // 50% → 25%：橘（45°）逐變紅（0°）。
  if (clamped > CRITICAL_AT) {
    const t = (WARNING_FROM - clamped) / (WARNING_FROM - CRITICAL_AT);
    return {
      h: Math.round(lerp(HP_WARNING_HUE, HP_CRITICAL_HUE, t)),
      s: HP_WARNING_SATURATION,
      l,
    };
  }
  // 25% 以下：紅色，只微調飽和度，亮度照原作公式繼續變暗。
  const t = (CRITICAL_AT - clamped) / CRITICAL_AT;
  return {
    h: HP_CRITICAL_HUE,
    s: Math.round(lerp(HP_WARNING_SATURATION, HP_CRITICAL_SATURATION, t)),
    l,
  };
}
