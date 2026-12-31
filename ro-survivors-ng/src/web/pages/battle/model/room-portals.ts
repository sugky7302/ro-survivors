import type { BattleState } from '@game';

/** 只讀取房間北牆與原點，不需要完整戰鬥場次。 */
type PortalRoom = Pick<NonNullable<BattleState['roomCombat']>, 'layout' | 'centerX' | 'centerY'>;

/** 傳送門的行走目標。寶箱比門再往房內一格，避免領獎後直接誤入下一房。 */
export function portalTargets(room: PortalRoom): readonly { x: number; y: number }[] {
  const { rows, tileSize } = room.layout;
  const y = room.centerY - (rows.length - 3) * tileSize / 2;
  return Array.from(rows[0]).flatMap((tile, col) => tile === 'D'
    ? [{ x: room.centerX + (col - (rows[0].length - 1) / 2) * tileSize, y }] : []);
}

/** 門洞中央的地板位置，以及模型一個世界單位對應的螢幕像素數。 */
export interface PortalAnchor {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly chestY: number;
}

/** 地板投影可能還沒就緒。整排延後顯示，避免部分門錯配到其他獎勵。 */
export function projectPortals(
  room: PortalRoom,
  project: (x: number, y: number) => { x: number; y: number } | null,
): readonly PortalAnchor[] {
  const { rows, tileSize } = room.layout;
  const north = rows[0];
  const y = room.centerY - (rows.length - 1) * tileSize / 2;
  // 清房時鏡頭已回正。用同一排兩點取得真實縮放，避免沿用角色血條的最小倍率。
  const left = project(room.centerX - tileSize, y);
  const right = project(room.centerX + tileSize, y);
  if (!left || !right || right.x <= left.x) return [];
  const scale = (right.x - left.x) / (2 * tileSize);
  const anchors: PortalAnchor[] = [];
  for (let i = 0; i < north.length; i++) {
    if (north[i] !== 'D') continue;
    const center = project(room.centerX + (i - (north.length - 1) / 2) * tileSize, y);
    if (!center) return [];
    // 腳下血條多加了 8 個世界單位，還原為門檻位置。
    const chest = project(room.centerX + (i - (north.length - 1) / 2) * tileSize, y + tileSize * 2);
    if (!chest) return [];
    anchors.push({ x: center.x, y: center.y - 8 * scale, scale, chestY: chest.y - 8 * scale });
  }
  return anchors;
}
