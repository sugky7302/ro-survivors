import { describe, expect, it } from 'vitest';
import { PLAZA_NPCS } from './npc-registry';
import {
  applyMovement,
  clampToPlaza,
  nearestNpc,
  plazaCenter,
  plazaRoToWorld,
  resolveWalkable,
  TownEngine,
} from './town-movement';

describe('plazaRoToWorld', () => {
  it('RO 座標轉換對齊原作（center=(2048,2048)，spot=center+ro）', () => {
    expect(plazaRoToWorld(0, 0)).toEqual({ x: 2048, y: 2048 });
    expect(plazaRoToWorld(0, 330)).toEqual({ x: 2048, y: 2378 });
    expect(plazaRoToWorld(141, 378)).toEqual({ x: 2189, y: 2426 });
  });
});

describe('town-engine', () => {
  it('plazaCenter 回傳世界中心', () => {
    expect(plazaCenter(4096, 4096)).toEqual({ x: 2048, y: 2048 });
  });

  it('applyMovement 套用移動意圖', () => {
    const pos = applyMovement({ x: 0, y: 0 }, { x: 1, y: 0 }, 100, 1);
    expect(pos.x).toBeCloseTo(100);
    expect(pos.y).toBeCloseTo(0);
  });

  it('applyMovement 把斜向向量正規化', () => {
    const pos = applyMovement({ x: 0, y: 0 }, { x: 1, y: 1 }, 100, 1);
    expect(Math.hypot(pos.x, pos.y)).toBeCloseTo(100);
  });

  it('clampToPlaza 把位置夾回移動圓', () => {
    const clamped = clampToPlaza({ x: 5000, y: 2048 }, { x: 2048, y: 2048 }, 1024);
    expect(Math.hypot(clamped.x - 2048, clamped.y - 2048)).toBeCloseTo(1024);
  });

  it('resolveWalkable 照原作 resolve：直走／滑步分軸／卡住', () => {
    // 目標可行走 → 直接移動。
    expect(resolveWalkable({ x: 1, y: 1 }, { x: 0, y: 0 }, () => true)).toEqual({ x: 1, y: 1 });
    // 目標 (1,1) 不可走，但 (1,0) 可走 → 滑 x 軸。
    /** 將斜向終點標為障礙，允許沿水平軸移動。 */
    const slideX = (x: number, y: number) => !(x === 1 && y === 1);
    expect(resolveWalkable({ x: 1, y: 1 }, { x: 0, y: 0 }, slideX)).toEqual({ x: 1, y: 0 });
    // 目標不可走，但 (0,1) 可走 → 滑 y 軸（x 軸滑步也不可走）。
    /** 阻擋水平軸，驗證可沿垂直軸移動。 */
    const slideY = (x: number, y: number) => x !== 1; // (1,*) 都不可走，(0,1) 可走
    expect(resolveWalkable({ x: 1, y: 1 }, { x: 0, y: 0 }, slideY)).toEqual({ x: 0, y: 1 });
  });

  it('nearestNpc 回傳門檻內最近者', () => {
    const npcs = [
      { id: 'a', x: 0, y: 0 },
      { id: 'b', x: 10, y: 0 },
    ];
    expect(nearestNpc({ x: 1, y: 0 }, npcs, 170)?.id).toBe('a');
    expect(nearestNpc({ x: 1000, y: 1000 }, npcs, 170)).toBeUndefined();
  });

  it('TownEngine 以 RO 座標擺放 NPC 並偵測靠近', () => {
    const engine = new TownEngine(4096, 4096, PLAZA_NPCS, () => true);
    const captain = engine.npcWorlds.find((n) => n.id === 'captain');
    expect(captain?.x).toBe(2048 + 141);
    expect(captain?.y).toBe(2048 + 378);
    expect(engine.nearNpc({ x: captain!.x, y: captain!.y })?.id).toBe('captain');
  });
});
