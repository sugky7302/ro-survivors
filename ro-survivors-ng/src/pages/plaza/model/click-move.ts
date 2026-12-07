/**
 * 廣場點擊移動的純計算規則。
 * 來源：main-B5fPZH1M.js 的廣場 `moveTo(e,t)` @879874、`inPlaza` @880182、
 * 以及 `walk.pathTo` @259779 的尋路（見 @shared/lib/walk-grid）。
 * - 點地面：夾到廣場、找最近可行走格、用 pathTo 走路徑點。
 * - 點 NPC（<60px）：走到離 NPC 0.6×交談距離處，再交談。
 * - 鍵盤／搖桿輸入會取消點擊移動（原作 `h>0||f>0 → movePath=null,talkTo=null`）。
 */
import { nearestWalkableCell, pathTo, type WalkGrid } from '@shared/lib/walk-grid';
import { clampToPlaza, nearestNpc, type PlazaPoint } from './town-engine';

/** 點 NPC 的判定半徑（原作 `Math.hypot(n.x-e,n.y-t)<60`）。 */
export const CLICK_NPC_RADIUS = 60;
/** 抵達路徑點的距離（原作 `Math.hypot(y.x-g.x,y.y-g.y)<6`）。 */
export const CLICK_ARRIVE_RADIUS = 6;
/** 點 NPC 時停下在 0.6×交談距離處（原作 `Math.min(n,T0*.6)`）。 */
export const CLICK_NPC_STOP_FACTOR = 0.6;

export interface ClickTarget {
  readonly target: PlazaPoint;
  readonly talkToId: string | null;
}

export interface ClickTargetInput {
  readonly click: PlazaPoint;
  readonly player: PlazaPoint;
  readonly npcs: readonly (PlazaPoint & { id: string })[];
  readonly center: PlazaPoint;
  readonly radius: number;
  readonly npcTalkDistance: number;
  readonly grid: WalkGrid | null;
}

/** 計算點擊後的目標點與要交談的 NPC。 */
export function computeClickTarget(input: ClickTargetInput): ClickTarget {
  const { click, player, npcs, center, radius, npcTalkDistance, grid } = input;
  let target: PlazaPoint = { ...click };
  let talkToId: string | null = null;

  const npc = nearestNpc(click, npcs, CLICK_NPC_RADIUS);
  if (npc) {
    talkToId = npc.id;
    const dist = Math.hypot(player.x - npc.x, player.y - npc.y) || 1;
    const stop = Math.min(dist, npcTalkDistance * CLICK_NPC_STOP_FACTOR);
    target = {
      x: npc.x + ((player.x - npc.x) / dist) * stop,
      y: npc.y + ((player.y - npc.y) / dist) * stop,
    };
  }

  target = clampToPlaza(target, center, radius);
  if (grid) target = nearestWalkableCell(grid, target.x, target.y);
  return { target, talkToId };
}

/** 依 pathTo 計算路徑點；無 grid 時回傳單一目標點；無路徑回傳 null。 */
export function computeClickPath(
  grid: WalkGrid | null,
  player: PlazaPoint,
  target: PlazaPoint,
): PlazaPoint[] | null {
  if (!grid) return [{ ...target }];
  const path = pathTo(grid, player.x, player.y, target.x, target.y);
  return path ? [...path] : null;
}

/** 移除距離 < 6 的路徑點（原作 while 迴圈 shift）；回傳剩餘路徑與是否已抵達。 */
export function advanceClickPath(
  player: PlazaPoint,
  path: readonly PlazaPoint[],
): { waypoints: PlazaPoint[]; arrived: boolean } {
  let remaining = [...path];
  while (
    remaining.length > 0 &&
    Math.hypot(remaining[0].x - player.x, remaining[0].y - player.y) < CLICK_ARRIVE_RADIUS
  ) {
    remaining = remaining.slice(1);
  }
  return { waypoints: remaining, arrived: remaining.length === 0 };
}

/** 原作 `qT.update` 的按住跟隨倒數（`followIn-=e; followIn<=0 → followIn=mN, go()`）。 */
export function stepMouseFollow(
  accum: number,
  dtSec: number,
  interval: number,
): { accum: number; refire: boolean } {
  const next = accum - Math.max(0, dtSec);
  if (next <= 0) return { accum: interval, refire: true };
  return { accum: next, refire: false };
}
