import { describe, expect, it } from 'vitest';
import { convertLegacyAccountZeny } from './account-stash';
import { zenyToKafra } from './zeny-to-kafra';

describe('舊版 Zeny 轉換', () => {
  it.each([[0, 0], [1, 1], [8, 1], [9, 2], [98, 13], [400, 50], [NaN, 0], [-3, 0]])(
    '以 8 比 1 換算 %d Zeny 為 %d 點', (zeny, kafra) => expect(zenyToKafra(zeny)).toBe(kafra),
  );
});

it('點數接近上限時只通知實際入帳的數量，重讀不重複補發', () => {
  const old = { kafra: Number.MAX_SAFE_INTEGER - 1, zeny: 64 };
  const converted = convertLegacyAccountZeny(old);
  expect(converted).toEqual({
    kafra: Number.MAX_SAFE_INTEGER,
    legacyZenyNotice: { zeny: 64, kafra: 1 },
  });
  expect(convertLegacyAccountZeny(converted)).toBe(converted);
  expect(old.zeny).toBe(64);
});
