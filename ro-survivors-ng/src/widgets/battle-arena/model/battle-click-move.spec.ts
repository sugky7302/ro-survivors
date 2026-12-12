import { describe, expect, it } from 'vitest';
import {
  canBattleClickMove,
  clampToBounds,
  computeBattleClickPath,
  findClickWarp,
  resolveBattleMoveInput,
  type BattleClickBounds,
} from './battle-click-move';
import type { WalkGrid } from '@shared/lib/walk-grid';

/** 建立只開放指定座標的測試行走格。 */
function grid(width: number, height: number, walkable: Array<[number, number]>): WalkGrid {
  const mask = new Uint8Array(width * height);
  for (const [x, y] of walkable) mask[y * width + x] = 1;
  return { width, height, cellSize: 32, mask };
}

const bounds: BattleClickBounds = { x0: 0, y0: 0, x1: 256, y1: 256 };
const player = { x: 16, y: 16 };

describe('戰鬥點擊移動', () => {
  it('點地面走過去：無 grid 回傳單一目標點', () => {
    const path = computeBattleClickPath(null, bounds, player, { x: 100, y: 100 });
    expect(path).toEqual([{ x: 100, y: 100 }]);
  });

  it('點超出邊界：夾回邊界', () => {
    const path = computeBattleClickPath(null, bounds, player, { x: 999, y: -10 });
    expect(path).toEqual([{ x: 256, y: 0 }]);
  });

  it('繞過障礙：有牆時回傳多個路徑點', () => {
    // 3×5 中柱 (1,1..3) 為牆，起點 (0,1) → 終點 (2,1)。
    const walkable: Array<[number, number]> = [];
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 3; x++) {
        if (x === 1 && y >= 1 && y <= 3) continue;
        walkable.push([x, y]);
      }
    }
    const g = grid(3, 5, walkable);
    const path = computeBattleClickPath(g, bounds, { x: 16, y: 48 }, { x: 80, y: 48 })!;
    expect(path).not.toBeNull();
    expect(path.length).toBeGreaterThan(1);
  });

  it('以開放的傳送方向跨越分離的區域，並拒絕被鎖住的路線', () => {
    const g = grid(7, 1, [[0, 0], [1, 0], [3, 0], [5, 0], [6, 0]]);
    const first = { from: { x: 48, y: 16 }, to: { x: 112, y: 16 } };
    const second = { from: { x: 112, y: 16 }, to: { x: 176, y: 16 } };
    const target = { x: 208, y: 16 };
    expect(computeBattleClickPath(g, bounds, player, target)).toBeNull();
    expect(findClickWarp(g, player, target, [first])).toBeUndefined();
    expect(findClickWarp(g, player, target, [second, first])).toBe(first);
    expect(findClickWarp(g, first.to, target, [first, second])).toBe(second);
    expect(findClickWarp(g, target, player, [first, second])).toBeUndefined();
  });

  it('暫停／死亡／選單時不允許點擊移動', () => {
    expect(canBattleClickMove('running', false, false, false, false)).toBe(true);
    expect(canBattleClickMove('paused', false, false, false, false)).toBe(false);
    expect(canBattleClickMove('running', true, false, false, false)).toBe(false);
    expect(canBattleClickMove('running', false, true, false, false)).toBe(false);
    expect(canBattleClickMove('running', false, false, false, true)).toBe(false);
  });

  it('鍵盤／搖桿取消點擊路徑', () => {
    const r = resolveBattleMoveInput({
      inputX: 1,
      inputY: 0,
      yaw: 0,
      player,
      clickPath: [{ x: 100, y: 100 }],
    });
    expect(r.clickPath).toBeNull();
  });

  it('無輸入且有點擊路徑時沿路徑前進', () => {
    const r = resolveBattleMoveInput({
      inputX: 0,
      inputY: 0,
      yaw: 0,
      player,
      clickPath: [{ x: 116, y: 16 }],
    });
    expect(r.moveX).toBeCloseTo(1);
    expect(r.moveY).toBeCloseTo(0);
    expect(r.clickPath).toEqual([{ x: 116, y: 16 }]);
  });

  it('觸控輕點：依地面點計算路徑（tap → pickGround → computeBattleClickPath）', () => {
    const g = grid(5, 5, Array.from({ length: 25 }, (_, i) => [i % 5, Math.floor(i / 5)]));
    const path = computeBattleClickPath(g, bounds, player, { x: 112, y: 16 })!;
    expect(path).not.toBeNull();
    expect(path[path.length - 1]).toEqual({ x: 112, y: 16 });
  });

  it('clampToBounds 夾到 [min, max]', () => {
    expect(clampToBounds(5, 0, 10)).toBe(5);
    expect(clampToBounds(-1, 0, 10)).toBe(0);
    expect(clampToBounds(11, 0, 10)).toBe(10);
  });
});
