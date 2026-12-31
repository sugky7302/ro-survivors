import type { BattleState } from '@game';

/** 只讀取房間北牆與原點，不需要完整戰鬥場次。 */
type PortalRoom = Pick<NonNullable<BattleState['roomCombat']>, 'layout' | 'centerX' | 'centerY'>;

/** 以門下方第一個可走格作為傳送門的行走目標。 */
export function portalTargets(room: PortalRoom): readonly { x: number; y: number }[] {
  const { rows, tileSize } = room.layout;
  const y = room.centerY - (rows.length - 3) * tileSize / 2;
  return Array.from(rows[0]).flatMap((tile, col) => tile === 'D'
    ? [{ x: room.centerX + (col - (rows[0].length - 1) / 2) * tileSize, y }] : []);
}

/** 以清房當下的角色座標為準。先選靠房間中央的側邊，路徑有牆就換方向，受困時留在腳邊。 */
export function nearbyChest(room: PortalRoom, player: { x: number; y: number }, walkable?: (x: number, y: number) => boolean) {
  const { tileSize, rows } = room.layout;
  const side = player.x > room.centerX ? -1 : 1;
  const toward = player.y < room.centerY ? 1 : -1;
  const threshold = room.centerY - (rows.length - 3) * tileSize / 2;
  /** 直線上每四分之一格檢查一次，避免把寶箱放到柱後或門口的傳送範圍。 */
  const clear = (x: number, y: number) => {
    const row = Math.round((y - room.centerY) / tileSize + (rows.length - 1) / 2);
    const col = Math.round((x - room.centerX) / tileSize + (rows[0]!.length - 1) / 2);
    const tile = rows[row]?.[col];
    return (tile === '.' || tile === 'P') && (!walkable || walkable(x, y));
  };
  for (const [dx, dy] of [[side,0], [-side,0], [0,toward], [0,-toward],
      [.7*side,.7*toward], [-.7*side,.7*toward], [.7*side,-.7*toward], [-.7*side,-.7*toward]] as const) {
    const x = player.x + dx * tileSize, y = player.y + dy * tileSize;
    if (y < threshold + tileSize * .75) continue;
    if ([.25,.5,.75,1].every(t => clear(player.x + dx * t * tileSize, player.y + dy * t * tileSize))) return { x, y };
  }
  return { x: player.x, y: player.y };
}

/** 門洞中央的地板位置，以及模型一個世界單位對應的螢幕像素數。 */
export interface PortalAnchor {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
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
    anchors.push({ x: center.x, y: center.y - 8 * scale, scale });
  }
  return anchors;
}
