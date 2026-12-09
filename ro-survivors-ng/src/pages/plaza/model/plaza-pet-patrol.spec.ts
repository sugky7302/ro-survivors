import { describe, expect, it, vi } from 'vitest';
import { isWalkableCell, lineClear, type WalkGrid } from '@shared/lib/walk-grid';
import { PlazaPetPatrol } from './plaza-pet-patrol';

/** 建立和廣場同樣以 32 世界單位為一格的測試地圖。 */
function openGrid(): WalkGrid {
  return { width: 64, height: 64, cellSize: 32, mask: new Uint8Array(64 * 64).fill(1) };
}

describe('廣場寵物巡邏', () => {
  it('在 60～140 單位內選點，抵達後按亂數閒置再走，方向來自自己的位移', () => {
    const player = { x: 300, y: 300 };
    const grid = openGrid();
    const rng = vi.fn(() => 0).mockReturnValueOnce(0).mockReturnValueOnce(0.25)
      .mockReturnValueOnce(0.5).mockReturnValueOnce(0.8);
    const pet = new PlazaPetPatrol(rng);
    expect(pet.advance(player, grid, 0, false)).toMatchObject({ position: { x: 380, y: 300 }, moving: false });
    expect(pet.advance(player, grid, 1.49, false).moving).toBe(false);
    expect(pet.advance(player, grid, 0.02, false)).toMatchObject({
      facing: { x: expect.closeTo(-0.625, 2), y: expect.closeTo(0.781, 2) }, moving: true,
    });
    expect(pet.advance(player, grid, 2, false).position).toEqual({ x: 300, y: 400 });
    expect(pet.advance(player, grid, 3.49, false).moving).toBe(false);
    expect(pet.advance(player, grid, 0.02, false).moving).toBe(true);
  });

  it('距離等於 180 時留在原地，超過門檻以 360 單位每秒追趕，進入 100 單位後休息', () => {
    const pet = new PlazaPetPatrol(() => 0);
    const grid = openGrid();
    pet.advance({ x: 300, y: 300 }, grid, 0, false);
    expect(pet.advance({ x: 560, y: 300 }, grid, 0.1, false).moving).toBe(false);
    const player = { x: 561, y: 300 };
    const chase = pet.advance(player, grid, 0.1, false);
    expect(chase).toMatchObject({ position: { x: 416, y: 300 }, facing: { x: 1, y: 0 }, moving: true });
    pet.advance(player, grid, 0.2, false);
    expect(pet.advance(player, grid, 0.1, false)).toMatchObject({ position: { x: 488, y: 300 }, moving: false });
  });

  it('距離超過 600 才瞬移，並選擇角色附近的行走格', () => {
    const pet = new PlazaPetPatrol(() => 0);
    const grid = openGrid();
    pet.advance({ x: 300, y: 300 }, grid, 0, false);
    expect(pet.advance({ x: 980, y: 300 }, grid, 0.1, false)).toMatchObject({
      position: { x: 416, y: 300 }, moving: true,
    });
    grid.mask[9 * grid.width + 34] = 0;
    const teleported = pet.advance({ x: 1017, y: 300 }, grid, 0.1, false);
    expect(teleported).toMatchObject({ position: { x: 1017, y: 380 }, moving: false });
    expect(isWalkableCell(grid, teleported.position.x, teleported.position.y)).toBe(true);
  });

  it('繞過擋路的花圃並逐步遵守行走格，停在指定巡邏點', () => {
    const pet = new PlazaPetPatrol(vi.fn(() => 0).mockReturnValueOnce(0)
      .mockReturnValueOnce(0).mockReturnValueOnce(0.75));
    const grid = openGrid();
    for (let row = 8; row <= 11; row++) grid.mask[row * grid.width + 10] = 0;
    const player = { x: 256, y: 320 };
    let previous = pet.advance(player, grid, 0, false);
    expect(previous.position).toEqual({ x: 256, y: 400 });
    let reached = false;
    for (let frame = 0; frame < 120; frame++) {
      const next = pet.advance(player, grid, 0.05, false);
      expect(lineClear(grid, previous.position.x, previous.position.y, next.position.x, next.position.y)).toBe(true);
      if (next.position.x > 375 && next.position.y === 320) {
        reached = true;
        break;
      }
      previous = next;
    }
    expect(reached).toBe(true);
  });

  it('啟用減少動態時停在附近，角色小幅移動不改變寵物的位置', () => {
    const rng = vi.fn(() => 0.5);
    const pet = new PlazaPetPatrol(rng);
    const grid = openGrid();
    const first = pet.advance({ x: 300, y: 300 }, grid, 0, true);
    expect(pet.advance({ x: 340, y: 310 }, grid, 4, true)).toEqual(first);
    const moved = pet.advance({ x: 531, y: 300 }, grid, 4, true);
    expect(moved).toMatchObject({ position: { x: 611, y: 300 }, moving: false });
    expect(rng).not.toHaveBeenCalled();
  });
});
