import { expect, it } from 'vitest';
import { DEFAULT_MAP_BOUNDS } from '../combat/battle-constants';
import { legacyExpedition } from './legacy-expedition';
import { steeringInput } from './expedition-movement';
import { simulateExpedition } from './expedition-simulation';

it('接近遠敵、繞過中距離目標、避開近敵且不超過搖桿上限', () => {
  for (const [range, sign] of [[250, 1], [110, 0], [40, -1]]) {
    const input = steeringInput(300, 300, DEFAULT_MAP_BOUNDS, [{ x: 300 + range, y: 300, dead: false }], []);
    expect(Math.sign(input.moveX) || 0).toBe(sign);
    expect(Math.hypot(input.moveX, input.moveY)).toBeCloseTo(1);
  }
});

it('忽略死亡怪和吸取中物品，靠近地圖角落時往內移動', () => {
  const items = [{ x: 340, y: 300, dead: false, magnetizing: true }];
  expect(steeringInput(300, 300, DEFAULT_MAP_BOUNDS, [{ x: 310, y: 310, dead: true }], items))
    .toEqual({ moveX: 0, moveY: 0 });
  expect(steeringInput(300, 300, DEFAULT_MAP_BOUNDS, [], [...items, { ...items[0], magnetizing: false }]))
    .toEqual({ moveX: 1, moveY: 0 });
  const corner = steeringInput(30, 30, DEFAULT_MAP_BOUNDS, [], []);
  expect(corner.moveX).toBeGreaterThan(0);
  expect(corner.moveY).toBeGreaterThan(0);
});

it('走位只改變操作輸入，固定種子重跑與完整投影的結算相同', { timeout: 60000 }, () => {
  const { setup, first } = legacyExpedition();
  const config = { ...setup, stageId: 'prontera', character: first, seed: 42,
    phasedSkills: true, firstExpedition: true };
  const options = { stepMs: 50, steer: true };
  const moving = simulateExpedition(config, options);
  expect(moving.distance).toBeGreaterThan(0);
  expect(moving).toEqual(simulateExpedition(config, { ...options, fullView: true }));
  expect(simulateExpedition(config, { stepMs: 50 })).toEqual(simulateExpedition(config, { ...options, steer: false }));
});

it('首領對照只在可見時接近，進入近戰距離便停步，死亡後恢復一般走位', () => {
  const boss = { x: 800, y: 300, dead: false, tier: 'mvp' } as const;
  const input = (x: number, dead = false) => steeringInput(300, 300, DEFAULT_MAP_BOUNDS, [{ ...boss, x, dead }], [], true);
  expect(input(800).moveX).toBe(0);
  expect(input(500).moveX).toBe(1);
  expect(input(340)).toEqual({ moveX: 0, moveY: 0 });
  expect(input(500, true).moveX).toBe(0);
});
