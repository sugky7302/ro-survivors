import { describe, expect, it } from 'vitest';
import { draftClothRows, generateDraftName, resolveDraftLook } from './draft-appearance';

it('先替換失效髮型，再使用新髮型的調色盤校正髮色', () => {
  const look = { gender: 'm', hair: 99, hairColor: 2, cloth: 5 } as const;
  expect(resolveDraftLook(look, [7], (hair) => hair === 7 ? 3 : 1, [3])).toEqual({ ...look, hair: 7, cloth: 3 });
  expect(resolveDraftLook(look, [], () => 0, [])).toEqual({ ...look, hair: 1, hairColor: 0, cloth: 0 });
});

it('依編號和舊名稱解鎖染色並保留基本色的原順序', () => {
  const dyes = [{ id: 1, name: 'A', row: 2 }, { id: 2, name: 'B', row: 3 }];
  expect(draftClothRows([0, 2], dyes, [1, 'B'])).toEqual([0, 2, 3]);
});

describe('角色名稱隨機組合', () => {
  it('依原作順序組合首尾音節與選用的中間音節', () => {
    expect(generateDraftName([0, 0, 0, 0])).toBe('Karan');
    expect(generateDraftName([0.999, 0.5, 0, 0.999])).toBe('Elus');
  });
});
