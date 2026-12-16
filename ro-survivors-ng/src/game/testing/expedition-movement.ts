import { MonsterTier } from '../monsters/monster.constants';
import type { BattleInput, BattleMapBounds } from '../runtime/battle-input';

/** 走位決策只讀取當下的位置，不取得波次、技能排程或亂數。 */
interface VisibleBody {
  readonly x: number;
  readonly y: number;
  readonly dead: boolean;
  readonly tier?: MonsterTier;
}

/** 用附近威脅及可撿取物品產生搖桿輸入，實際位移仍由戰鬥核心處理。 */
export function steeringInput(x: number, y: number, bounds: BattleMapBounds,
  monsters: readonly VisibleBody[], pickups: readonly (VisibleBody & { magnetizing: boolean; kind?: string })[], focusBoss = false): BattleInput {
  let nearest = 420;
  let dx = 0;
  let dy = 0;
  let pressureX = 0;
  let pressureY = 0;
  for (const m of monsters) {
    if (m.dead) continue;
    const distance = Math.hypot(m.x - x, m.y - y);
    // 對照組只在視野內有 MVP 時接近停步，仍由遊戲自動瞄準。
    if (focusBoss && m.tier === MonsterTier.Mvp && distance < 420) {
      if (distance <= 55) return { moveX: 0, moveY: 0 };
      return { moveX: (m.x - x) / distance, moveY: (m.y - y) / distance };
    }
    if (distance < nearest) {
      nearest = distance;
      dx = (m.x - x) / (distance || 1);
      dy = (m.y - y) / (distance || 1);
    }
    if (distance < 95) {
      const weight = (95 - distance) / (distance || 1) / 35;
      pressureX -= (m.x - x) * weight;
      pressureY -= (m.y - y) * weight;
    }
  }
  // 遠處先接近，近處沿切線繞行。已進入吸取範圍的物品不改變方向。
  let mx = nearest > 130 ? dx : -dy;
  let my = nearest > 130 ? dy : dx;
  let closest = 180;
  if (nearest > 75) {
    for (const item of pickups) {
      // 樣本不接受詛咒，所以不走向祭壇。
      if (item.dead || item.magnetizing || item.kind === 'shrine') continue;
      const d = Math.hypot(item.x - x, item.y - y);
      if (d < 12 || d >= closest) continue;
      closest = d;
      mx = (item.x - x) / d;
      my = (item.y - y) / d;
    }
  }
  mx += pressureX;
  my += pressureY;
  if (x < 85 || x > bounds.width - 85) mx = x < 85 ? 1 : -1;
  if (y < 85 || y > bounds.height - 85) my = y < 85 ? 1 : -1;
  const length = Math.max(1, Math.hypot(mx, my));
  return { moveX: mx / length, moveY: my / length };
}
