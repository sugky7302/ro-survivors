import { expect, it } from 'vitest';
import { createFieldRoute, FIELD_MINIS } from './first-expedition';

it('新局 5:00 只剩額外事件，小頭目改為固定時間', () => {
  const firsts = new Set<string>();
  for (let seed = 0; seed < 500; seed++) firsts.add(createFieldRoute(seed).first);
  expect([...firsts].sort()).toEqual(['invasion', 'pack']);
  expect(FIELD_MINIS.map(boss => boss.id)).toEqual(['eclipse', 'toad']);
});
