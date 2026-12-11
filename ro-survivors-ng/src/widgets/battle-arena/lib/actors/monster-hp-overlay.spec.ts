import { MonsterTier } from '@entities/monster';
import { describe, expect, it, vi } from 'vitest';
import type { BattleMonsterState } from '../../model/battle-state';
import { MonsterHpOverlay, monsterHpStyle } from './monster-hp-overlay';

describe('怪物血條', () => {
  it('滿血時顯示菁英與兩種首領，普通怪物與已死亡怪物略過', () => {
    const normal = { hp: 100, tier: MonsterTier.Normal, elite: false };
    expect(monsterHpStyle(normal)).toBeUndefined();
    expect(monsterHpStyle({ ...normal, elite: true })).toEqual({ color: '#ffc83c', width: 46, height: 5 });
    expect(monsterHpStyle({ ...normal, tier: MonsterTier.Mini })).toMatchObject({ width: 66, skull: true });
    expect(monsterHpStyle({ ...normal, tier: MonsterTier.Mvp })).toMatchObject({ width: 84, skull: true });
    expect(monsterHpStyle({ ...normal, elite: true, isT3Unit: true })).toMatchObject({ color: '#b98cff', below: true });
    expect(monsterHpStyle({ ...normal, tier: MonsterTier.Mvp, hp: 0 })).toBeUndefined();
  });

  it('保留最高影格，受傷時直接更新寬度，並清除已移除怪物的血條', () => {
    const ctx = {
      arc: vi.fn(), beginPath: vi.fn(), clearRect: vi.fn(), fill: vi.fn(), fillRect: vi.fn(),
      restore: vi.fn(), roundRect: vi.fn(), save: vi.fn(), scale: vi.fn(), setTransform: vi.fn(),
      translate: vi.fn(),
    };
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const overlay = new MonsterHpOverlay(canvas);
    const monster = { id: 1, hp: 100, maxHp: 100, tier: MonsterTier.Normal, elite: true } as BattleMonsterState;
    const sample = { monster, style: monsterHpStyle(monster)!, anchor: { x: 200, y: 200, scale: 1.4 }, height: 40 };

    overlay.render(400, 300, 800, 600, [sample]);
    expect(ctx.setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
    expect(ctx.translate).toHaveBeenLastCalledWith(200, 130);
    expect(ctx.fillRect).toHaveBeenCalledWith(-23, 0, 46, 5);

    overlay.render(400, 300, 800, 600, [{ ...sample, height: 20, monster: { ...monster, hp: 50 } }]);
    expect(ctx.translate).toHaveBeenLastCalledWith(200, 130);
    expect(ctx.fillRect).toHaveBeenCalledWith(-23, 0, 23, 5);

    overlay.render(400, 300, 800, 600, [{ ...sample, anchor: null, height: 50 }]);
    overlay.render(400, 300, 800, 600, [sample]);
    expect(ctx.translate).toHaveBeenLastCalledWith(200, 116);

    ctx.fillRect.mockClear();
    overlay.render(400, 300, 800, 600, []);
    expect(ctx.clearRect).toHaveBeenLastCalledWith(0, 0, 400, 300);
    expect(ctx.fillRect).not.toHaveBeenCalled();
    overlay.render(400, 300, 800, 600, [{ ...sample, height: 20 }]);
    expect(ctx.translate).toHaveBeenLastCalledWith(200, 158);
  });

  it('暴擊浮字在菁英和帶骷髏標記的首領血條之後繪製', () => {
    const ctx = {
      arc: vi.fn(), beginPath: vi.fn(), clearRect: vi.fn(), fill: vi.fn(), fillRect: vi.fn(),
      restore: vi.fn(), roundRect: vi.fn(), save: vi.fn(), scale: vi.fn(), setTransform: vi.fn(),
      translate: vi.fn(),
    };
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const overlay = new MonsterHpOverlay(canvas);
    const elite = { id: 1, hp: 100, maxHp: 100, tier: MonsterTier.Normal, elite: true } as BattleMonsterState;
    const mvp = { ...elite, id: 2, tier: MonsterTier.Mvp };
    const floats = vi.fn();
    overlay.render(400, 300, 400, 300, [elite, mvp].map((monster) => ({
      monster, style: monsterHpStyle(monster)!, anchor: { x: 200, y: 200, scale: 1 }, height: 40,
    })), floats);
    expect(floats).toHaveBeenCalledWith(ctx);
    expect(floats.mock.invocationCallOrder[0]).toBeGreaterThan(ctx.fillRect.mock.invocationCallOrder.at(-1)!);
    expect(floats.mock.invocationCallOrder[0]).toBeGreaterThan(ctx.arc.mock.invocationCallOrder.at(-1)!);
  });

});
