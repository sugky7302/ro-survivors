import { describe, expect, it } from 'vitest';
import type { BattleState, StoryFrame } from '@game/presentation';
import { BattleInterpolation, interpolateStoryFrame } from './battle-interpolation';

/** 建立相同物件在不同座標的影格，方便分辨插值與即時欄位。 */
function sample(x: number): BattleState {
  return {
    player: { x, y: 0, hp: x },
    monsters: [{ id: 5, x, y: 60, bossElevation: x, bossAttackAnimMs: x }],
    projectiles: [{ id: 3, x, y: 70 }],
    pickups: [{ id: 4, x, y: 80 }],
    zones: [{ id: 3, x, y: 90 }],
    wave: { mapId: 'prontera' },
  } as unknown as BattleState;
}

describe('戰鬥呈現的步間插值', () => {
  it('插值全部場上位置、頭目高度與攻擊影格時間，採用當前的非位置狀態', () => {
    const history = new BattleInterpolation();
    const previous = sample(10);
    const current = sample(30);
    const displayed = history.sample(previous, current, 0.25);
    expect(displayed.player).toMatchObject({ x: 15, hp: 30 });
    expect(displayed.monsters[0]).toMatchObject({ x: 15, bossElevation: 15, bossAttackAnimMs: 15 });
    expect(displayed.projectiles[0]?.x).toBe(15);
    expect(displayed.pickups[0]?.x).toBe(15);
    expect(displayed.zones[0]?.x).toBe(15);
    expect(current.player.x).toBe(30);
    expect(previous.player.x).toBe(10);
  });

  it('依 ID 抓取上一個位置。生成、瞬移、已移除的物件直接採用目前名單', () => {
    const history = new BattleInterpolation();
    const previous = sample(10);
    const current = {
      ...sample(400),
      monsters: [{ ...sample(60).monsters[0]!, id: 8 }, sample(400).monsters[0]!],
      pickups: [],
      zones: [{ ...sample(22).zones[0]!, x: 22 }],
    };
    const displayed = history.sample(previous, current, 0.5);
    expect(displayed.player.x).toBe(400);
    expect(displayed.monsters.map((monster) => [monster.id, monster.x])).toEqual([[8, 60], [5, 400]]);
    expect(displayed.pickups).toEqual([]);
    expect(displayed.zones[0]?.x).toBe(16);
    expect(history.sample(previous, { ...current, wave: { ...current.wave, mapId: 'other' } }, 0)).toMatchObject({
      zones: [{ x: 22 }],
    });
  });

  it('交替重用畫面緩衝區，保留前一幀並清除替換來源的選填欄位', () => {
    const history = new BattleInterpolation();
    const initial = sample(10);
    const current = sample(30);
    const first = history.sample(initial, current, 0.25);
    const previousMonsters = first.monsters;
    const second = history.sample(initial, current, 0.5);
    expect(previousMonsters[0]?.x).toBe(15);
    expect(second.monsters[0]?.x).toBe(20);

    const third = history.sample(initial, current, 0.75);
    expect(third.monsters).toBe(previousMonsters);
    expect(third.monsters[0]?.x).toBe(25);
    expect(second.monsters[0]?.x).toBe(20);

    const withOpacity = { ...sample(40), monsters: [{ ...sample(40).monsters[0]!, bossOpacity: 0.2 }] };
    const displayed = history.sample(current, withOpacity, 0.5);
    expect(displayed.monsters[0]?.bossOpacity).toBe(0.2);
    const last = sample(50);
    expect(history.sample(withOpacity, last, 1)).toBe(last);
    history.sample(withOpacity, last, 0.25);
    expect(history.sample(withOpacity, last, 0.5).monsters[0]).not.toHaveProperty('bossOpacity');
    expect(last.monsters[0]?.x).toBe(50);
  });

  it('平滑移動劇情鏡頭目標，遇到剪接時直接切換', () => {
    /** 建立僅改變鏡頭位置的劇情影格，用來比對平移與剪接。 */
    const frame = (x: number): StoryFrame => ({
      actors: [{ id: 'hero', kind: 'paladin', x, y: 3, facingX: 1, facingY: 0, action: 'attack', actionMs: x }],
      camera: { target: { x, y: 10 }, eye: { x, y: 80 }, height: 48, fov: 38 },
      player: { x, y: 0 },
    });
    const middle = interpolateStoryFrame(frame(20), frame(40), 0.5);
    expect(middle?.camera?.target.x).toBe(30);
    expect(middle?.player?.x).toBe(30);
    expect(middle?.actors[0]?.actionMs).toBe(30);
    expect(interpolateStoryFrame(frame(20), frame(400), 0.5)?.camera?.target.x).toBe(400);
  });
});
