import { expect, it } from 'vitest';
import { stylistDyeOptions, validateStylistLook } from './stylist.rules';

it('塔樓染色依樓層解鎖，保留目前穿戴與舊存檔已取得的染色', () => {
  const dyes = [
    { id: 32, row: 8, name: 'Blood Savage' },
    { id: 33, row: 9, name: 'Bronze Sentry' },
    { id: 23, row: 10, name: 'Black Guard' },
  ];
  const rows = stylistDyeOptions([0], dyes, 10, [], 30);
  expect(rows.map(({ row, locked }) => [row, locked])).toEqual([[0, false], [8, true], [9, false], [10, false]]);
  expect(stylistDyeOptions([0], dyes, 10, [32, 'Bronze Sentry'], 0).every((row) => !row.locked)).toBe(true);
});

it('可保留已移除的個人造型，禁止新套用缺少的部件或超出範圍的髮色', () => {
  const look = { gender: 'm', hair: 1, hairColor: 0, cloth: 0, personal: { hair: 'old' } } as const;
  expect(validateStylistLook(look, look, [1], 1, () => undefined, () => true)).toBe(true);
  expect(validateStylistLook({ ...look, personal: {} }, look, [1], 1, () => undefined, () => true)).toBe(false);
  expect(validateStylistLook(look, { ...look, hairColor: 1 }, [1], 1, () => 1, () => true)).toBe(false);
});
