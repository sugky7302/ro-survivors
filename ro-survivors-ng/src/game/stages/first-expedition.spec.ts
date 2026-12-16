import { expect, it } from 'vitest';
import { createFieldRoute } from './first-expedition';

it('5:00 事件一定帶小頭目，藍瘋兔（guard）與蛙王（altar）都可能出現', () => {
  const firsts = new Set<string>();
  for (let seed = 0; seed < 500; seed++) firsts.add(createFieldRoute(seed).first);
  expect([...firsts].sort()).toEqual(['altar', 'guard']);
});
