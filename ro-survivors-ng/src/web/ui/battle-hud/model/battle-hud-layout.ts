export const BattleHudLayout = {
  Desktop: 'desktop',
  Portrait: 'portrait',
  Landscape: 'landscape',
  Tall: 'tall',
} as const;

/** 戰鬥 HUD 的可用視野版型。直長大視窗沿用桌面輸入方式。 */
export type BattleHudLayout = (typeof BattleHudLayout)[keyof typeof BattleHudLayout];

export const BattleHudDrawer = {
  Map: 'map',
  Damage: 'damage',
  Status: 'status',
  Quest: 'quest',
  Stats: 'stats',
  Chat: 'chat',
  Items: 'items',
} as const;

/** 窄版共用同一個抽屜，讓戰場其餘範圍維持可操作。 */
export type BattleHudDrawer = (typeof BattleHudDrawer)[keyof typeof BattleHudDrawer];

/** 以實際 CSS 視窗尺寸判斷 HUD 版型，適用滑鼠遠端檢視。 */
export function resolveBattleHudLayout(width: number, height: number): BattleHudLayout {
  if (width >= 821 && height > width) return 'tall';
  if (width <= 820 || (width <= 1024 && height <= 520)) {
    return height >= width ? 'portrait' : 'landscape';
  }
  return 'desktop';
}

/** 以 390 CSS px 的可見寬度為準，放大遠端檢視的戰鬥介面。其他視窗沿用原有倍率。 */
export function battleHudUiScale(layout: BattleHudLayout, width: number): number | null {
  return layout === BattleHudLayout.Tall ? width / 390 : null;
}
