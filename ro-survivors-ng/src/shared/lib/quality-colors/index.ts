/** 使用者指定的品質原色。DOM 樣式使用同名變數，供介面和 Three.js 共用。 */
export const QUALITY_PALETTE = {
  poor: '#9D9D9D',
  common: '#FFFFFF',
  uncommon: '#1EFF00',
  rare: '#0070DD',
  epic: '#A335EE',
  legendary: '#FF8000',
  artifact: '#E6CC80',
  heirloom: '#00CCFF',
} as const;

/** 一般品質由 0 起算。粗糙低於普通，自 -1 取得。 */
export const QUALITY_ORDER = [
  'common', 'uncommon', 'rare', 'epic', 'legendary', 'artifact', 'heirloom',
] as const;

/** 提供同一品質的 CSS 色碼與 Three.js 使用的 sRGB 數值。 */
export function qualityColors(rank: number): { readonly hex: string; readonly color: number } {
  const hex = QUALITY_PALETTE[rank === -1 ? 'poor' : (QUALITY_ORDER[rank] ?? 'common')];
  return { hex, color: Number.parseInt(hex.slice(1), 16) };
}
