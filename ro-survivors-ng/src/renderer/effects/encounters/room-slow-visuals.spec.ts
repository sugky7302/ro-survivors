import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { RoomSlowVisuals, roomSlowRemaining } from './room-slow-visuals';

it('詛咒與緩速分開到期，增益和其他負面狀態不觸發減速箭頭', () => {
  const curse = { id: 'curse' as const, remainingMs: 5940, durationMs: 5940, stacks: 1 };
  const slow = { ...curse, id: 'slow', value: .35, remainingMs: 400 };
  expect(roomSlowRemaining({ buffs: [slow], statuses: [curse] })).toBe(5940);
  expect(roomSlowRemaining({ buffs: [slow], statuses: [{ ...curse, remainingMs: 0 }] })).toBe(400);
  expect(roomSlowRemaining({ buffs: [{ ...slow, value: 0 }], statuses: [{ ...curse, id: 'poison' }] })).toBe(0);
  expect(roomSlowRemaining({ buffs: [{ ...slow, id: 'speed' }] })).toBe(0);
});

it('箭頭跟隨角色與戰鬥時鐘，暫停或減少動態時不漂移，結束即隱藏', () => {
  const group = new THREE.Group();
  const effect = new RoomSlowVisuals(group);
  const [left, right] = group.children as THREE.Sprite[];
  expect(left.center.x).toBeGreaterThan(1);
  expect(right.center.x).toBeLessThan(0);
  expect(left.material).toBe(right.material);
  const image = (left.material.map as THREE.DataTexture).image;
  if (!image.data) throw new Error('減速圖示缺少像素資料。');
  expect(image.data).toHaveLength(image.width * image.height * 4);
  expect(image.data[3]).toBe(0);
  expect(image.data[5 * 4 + 3]).toBe(255);
  const dispose = vi.spyOn(left.material.map!, 'dispose');
  effect.update(50, 90, 0, 5940, false, 1);
  const start = left.position.clone();
  effect.update(50, 90, 0, 5940, false, 1);
  expect(left.position).toEqual(start);
  effect.update(60, 100, 0, 5740, false, 1);
  expect(left.position.y).toBeLessThan(start.y);
  expect(left.position.x).toBe(60);
  expect(left.position.z).toBe(100);
  effect.update(60, 100, 0, 5740, true, 1);
  const still = left.position.clone();
  effect.update(60, 100, 0, 1200, true, 1);
  expect(left.position).toEqual(still);
  effect.update(60, 100, 0, 0, true, 1);
  expect(group.children.every(child => !child.visible)).toBe(true);
  effect.dispose();
  expect(group.children).toHaveLength(0);
  expect(dispose).toHaveBeenCalledTimes(1);
});
