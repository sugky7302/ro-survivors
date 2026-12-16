import { expect, it } from 'vitest';
import { bossMovementInput } from './boss-movement';

const map = { width: 1000, height: 1000, spawnX: 500, spawnY: 500 };
const boss = { x: 500, y: 500 };
const circle = {
  id: 1, kind: 'circle', x: 500, y: 500, radius: 100, fx: '', totalMs: 1000, remainingMs: 400,
} as const;

it('無預警時靠近遠處目標，進入近距離後沿切線繞行', () => {
  expect(bossMovementInput(800, 500, boss, map, 140, []).moveX).toBeLessThan(-0.8);
  const input = bossMovementInput(572, 500, boss, map, 140, []);
  expect(input.moveY).toBeLessThan(-0.8);
  expect(Math.hypot(input.moveX, input.moveY)).toBeCloseTo(1);
});

it('圓形攻擊落地前向外移動，環形攻擊則能退回內圈', () => {
  expect(bossMovementInput(572, 500, boss, map, 140, [circle]).moveX).toBeGreaterThan(0.8);
  const ring = { ...circle, kind: 'ring', innerRadius: 64, radius: 160 } as const;
  expect(bossMovementInput(572, 500, boss, map, 140, [ring]).moveX).toBeLessThan(-0.8);
});

it('不因安全區或已過期的預警改變繞行方向', () => {
  const input = bossMovementInput(572, 500, boss, map, 140, [
    { ...circle, tint: 'safe' }, { ...circle, remainingMs: 0 },
  ]);
  expect(input).toEqual(bossMovementInput(572, 500, boss, map, 140, []));
});

it('避讓時排除障礙，沒有可走方向則停止', () => {
  const blocked = { ...map, isWalkable: (x: number) => x <= 572 };
  expect(bossMovementInput(572, 500, boss, blocked, 140, [circle]).moveX).toBeLessThan(0.001);
  expect(bossMovementInput(572, 500, boss, { ...map, isWalkable: () => false }, 140, [circle]))
    .toEqual({ moveX: 0, moveY: 0 });
});
