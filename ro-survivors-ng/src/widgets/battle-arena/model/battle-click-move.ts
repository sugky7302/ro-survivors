/**
 * 戰鬥點擊移動的純計算規則。
 * 來源：main-B5fPZH1M.js 的戰鬥 `moveTo(e,t)` @581099：
 * `vo(e,x0,x1)` 夾到場地邊界 → `nearestWalkable` → `pathTo`。
 * 鍵盤／搖桿取消、暫停／選單／對話時不移動的解析也在這裡。
 */
import { advanceClickPath, cellIndexOf, nearestWalkableCell, pathTo, WalkFlowField, type WalkGrid } from '@shared/lib/walk-grid';
import { orbitMoveByYaw } from '@shared/lib/orbit-camera';
import type { StoryWarp } from './story/story-runtime';

export interface BattleClickBounds {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

export interface Point2 {
  readonly x: number;
  readonly y: number;
}

/** 原作 `vo`：夾到 [min, max]。 */
export function clampToBounds(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 計算點擊後的尋路路徑點；無 grid 回單一目標；無路徑回 null。 */
export function computeBattleClickPath(
  grid: WalkGrid | null,
  bounds: BattleClickBounds,
  player: Point2,
  click: Point2,
): Point2[] | null {
  const target = {
    x: clampToBounds(click.x, bounds.x0, bounds.x1),
    y: clampToBounds(click.y, bounds.y0, bounds.y1),
  };
  if (!grid) return [{ ...target }];
  const snapped = nearestWalkableCell(grid, target.x, target.y);
  const path = pathTo(grid, player.x, player.y, snapped.x, snapped.y);
  return path ? [...path] : null;
}

/** 找出跨區點擊路線的第一個傳送入口。每次傳送後由呼叫端從實際落點重算。 */
export function findClickWarp(
  grid: WalkGrid, player: Point2, target: Point2, warps: readonly StoryWarp[],
): StoryWarp | undefined {
  const destination = nearestWalkableCell(grid, target.x, target.y);
  const towardDestination = new WalkFlowField(grid);
  const towardPlayer = new WalkFlowField(grid);
  const playerCell = cellIndexOf(grid, player.x, player.y);
  const exits = [destination];
  const visited = new Set<StoryWarp>();
  for (const exit of exits) {
    const exitCell = cellIndexOf(grid, exit.x, exit.y);
    for (const warp of warps) {
      if (visited.has(warp)) continue;
      const landingCell = cellIndexOf(grid, warp.to.x, warp.to.y);
      if (landingCell !== exitCell && !towardDestination.nextPoint(warp.to, exit)) continue;
      const entranceCell = cellIndexOf(grid, warp.from.x, warp.from.y);
      if (entranceCell === playerCell || towardPlayer.nextPoint(warp.from, player)) return warp;
      visited.add(warp);
      exits.push(warp.from);
    }
  }
  return undefined;
}

/** 是否允許點擊移動（原作 `state!=="playing"||player.dead` 以及選單／對話時忽略）。 */
export function canBattleClickMove(
  phase: string,
  dead: boolean,
  hasReward: boolean,
  hasDropReveal: boolean,
  hasDialogue: boolean,
): boolean {
  return phase === 'running' && !dead && !hasReward && !hasDropReveal && !hasDialogue;
}

export interface ResolveMoveInput {
  readonly inputX: number;
  readonly inputY: number;
  readonly yaw: number;
  readonly player: Point2;
  readonly clickPath: readonly Point2[] | null;
}

/** 移動意圖解析：鍵盤／搖桿優先並取消點擊路徑，否則沿路徑前進（<6 換下一點）。 */
export function resolveBattleMoveInput(args: ResolveMoveInput): {
  moveX: number;
  moveY: number;
  clickPath: Point2[] | null;
} {
  const { inputX, inputY, yaw, player, clickPath } = args;
  if (inputX !== 0 || inputY !== 0) {
    const move = orbitMoveByYaw(inputX, inputY, yaw);
    return { moveX: move.x, moveY: move.y, clickPath: null };
  }
  if (clickPath) {
    const advanced = advanceClickPath(player, clickPath);
    if (advanced.arrived) return { moveX: 0, moveY: 0, clickPath: null };
    const waypoint = advanced.waypoints[0];
    const dx = waypoint.x - player.x;
    const dy = waypoint.y - player.y;
    const dist = Math.hypot(dx, dy) || 1;
    return { moveX: dx / dist, moveY: dy / dist, clickPath: advanced.waypoints };
  }
  return { moveX: 0, moveY: 0, clickPath: null };
}
