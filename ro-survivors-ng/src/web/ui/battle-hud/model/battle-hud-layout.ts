/** 戰鬥 HUD 的可用視野版型。直長大視窗沿用桌面輸入方式。 */
export type BattleHudLayout = 'desktop' | 'portrait' | 'landscape' | 'tall';

/** 窄版共用同一個抽屜，讓戰場其餘範圍維持可操作。 */
export type BattleHudDrawer = 'map' | 'damage' | 'status' | 'quest' | 'stats' | 'chat' | 'items';

/** 以實際 CSS 視窗尺寸判斷 HUD 版型，適用滑鼠遠端檢視。 */
export function resolveBattleHudLayout(width: number, height: number): BattleHudLayout {
  if (width <= 760 || (width <= 1024 && height <= 520)) {
    return height >= width ? 'portrait' : 'landscape';
  }
  return height > width ? 'tall' : 'desktop';
}
