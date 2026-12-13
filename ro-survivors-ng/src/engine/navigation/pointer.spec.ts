import { expect, it } from 'vitest';
import { orbitMoveByYaw, stepMouseFollow } from './pointer';

it('按住時每次最多重新取點一次，負時間不改變倒數', () => {
  expect(stepMouseFollow(0.1, -1)).toEqual({ accum: 0.1, refire: false });
  expect(stepMouseFollow(0.1, 1)).toEqual({ accum: 0.12, refire: true });
});

it('鏡頭旋轉四分之一圈時保留輸入長度', () => {
  const move = orbitMoveByYaw(0.5, 0, Math.PI / 2);
  expect(move.x).toBeCloseTo(0);
  expect(move.y).toBeCloseTo(-0.5);
});
