import { expect, it } from 'vitest';
import { canStartRoom } from './room-destination';

it('僅允許原野第一層與通關原野後的斐揚一至五層', () => {
  expect(canStartRoom('prontera', 1)).toBe(true);
  expect(canStartRoom('prontera', 2)).toBe(false);
  expect(canStartRoom('payon_cave', 1, ['payon_cave'])).toBe(false);
  for (const floor of [1, 2, 3, 4, 5]) expect(canStartRoom('payon_cave', floor, ['prontera'])).toBe(true);
  for (const floor of [0, 1.5, 6, NaN]) expect(canStartRoom('payon_cave', floor, ['prontera'])).toBe(false);
  expect(canStartRoom('sewer', 1, ['prontera', 'payon_cave'])).toBe(false);
});
