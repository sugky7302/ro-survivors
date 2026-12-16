import { expect, it } from 'vitest';
import { mayaWorldGear } from './maya-world-loot';

it('蟻后專屬裝備依 4／3／3 的權重抽取', () => {
  expect(mayaWorldGear(() => 0)).toBe(2234);
  expect(mayaWorldGear(() => 0.39)).toBe(2234);
  expect(mayaWorldGear(() => 0.4)).toBe(2235);
  expect(mayaWorldGear(() => 0.69)).toBe(2235);
  expect(mayaWorldGear(() => 0.7)).toBe(2615);
  expect(mayaWorldGear(() => 0.999)).toBe(2615);
});
