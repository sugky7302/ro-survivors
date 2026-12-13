import { describe, expect, it } from 'vitest';

import type { SaveV1 } from '../save-v1';
import { buildSavePreviewCounts, equippedUids, previewCharacters, previewGear } from './preview.rules';

/** 建立具有固定匯出時間的舊版測試存檔。 */
function save(data: Record<string, unknown>): SaveV1 {
  return { format: 'ro-survivors-save', version: 1, exportedAt: new Date(2026, 11, 7).toISOString(), data };
}

/** 建立指定欄位的角色，用於檢查預覽排序與合併。 */
const character = (slot: number, id: string, extra: Record<string, unknown> = {}) => ({
  id,
  slot,
  name: `Char ${id}`,
  job: 'swordsman',
  level: 10 + slot,
  jobLevel: 5,
  equipped: {},
  cards: {},
  ...extra,
});

describe('匯出前預覽計算（原作 save-transfer.js preview(save, true)）', () => {
  it('角色依 slot 排序，並計入未完成的關卡數', () => {
    const target = save({
      'ro-survivors.characters.v1': [character(2, 'b'), character(0, 'a'), character(1, 'c')],
      'ro-survivors.run.v1.b': { stage: 'prontera' },
      'ro-survivors.run.v1.c': { stage: 'byalan' },
    });
    expect(previewCharacters(target).map((c) => c.id)).toEqual(['a', 'c', 'b']);
    const counts = buildSavePreviewCounts(target);
    expect(counts.characters).toBe(3);
    expect(counts.runs).toBe(2);
  });

  it('裝備優先使用帳號倉庫，沒有才彙整各角色物品欄', () => {
    const withAccount = save({
      'ro-survivors.characters.v1': [character(0, 'a', { inventory: [{ uid: 'x', itemId: 1 }] })],
      'ro-survivors.account.v1': { inventory: [{ uid: 'g1', itemId: 1101 }, { uid: 'g2', itemId: 1102 }], cards: {} },
    });
    const chars = previewCharacters(withAccount);
    expect(previewGear(withAccount, chars).map((item) => item.uid)).toEqual(['g1', 'g2']);
    expect(buildSavePreviewCounts(withAccount).gear).toBe(2);

    const withoutAccount = save({
      'ro-survivors.characters.v1': [
        character(0, 'a', { inventory: [{ uid: 'x', itemId: 1 }] }),
        character(1, 'b', { inventory: [{ uid: 'y', itemId: 2 }] }),
      ],
    });
    const chars2 = previewCharacters(withoutAccount);
    expect(previewGear(withoutAccount, chars2).map((item) => item.uid)).toEqual(['x', 'y']);
    expect(buildSavePreviewCounts(withoutAccount).gear).toBe(2);
  });

  it('卡片取帳號卡冊，沒有則加總各角色的卡片數量', () => {
    const account = save({
      'ro-survivors.characters.v1': [character(0, 'a')],
      'ro-survivors.account.v1': { inventory: [], cards: { 4001: 2, 4002: 1 } },
    });
    expect(buildSavePreviewCounts(account).cards).toBe(3);

    const perCharacter = save({
      'ro-survivors.characters.v1': [
        character(0, 'a', { cards: { 4001: 2 } }),
        character(1, 'b', { cards: { 4002: 3 } }),
      ],
    });
    expect(buildSavePreviewCounts(perCharacter).cards).toBe(5);
  });

  it('寵物與外觀數量取自存檔資料', () => {
    const target = save({
      'ro-survivors.characters.v1': [character(0, 'a')],
      'ro-survivors.pets.v1': { pets: { poring: {}, drops: {} } },
      'ro-survivors.cosmetics.v1': { owned: [5016, 5017, 5018], worn: {} },
    });
    const counts = buildSavePreviewCounts(target);
    expect(counts.pets).toBe(2);
    expect(counts.cosmetics).toBe(3);
  });

  it('空存檔與缺少欄位時回傳 0，不會拋錯', () => {
    expect(buildSavePreviewCounts(null)).toEqual({
      characters: 0, runs: 0, gear: 0, cards: 0, pets: 0, cosmetics: 0,
    });
    expect(buildSavePreviewCounts(save({}))).toEqual({
      characters: 0, runs: 0, gear: 0, cards: 0, pets: 0, cosmetics: 0,
    });
  });

  it('已穿戴裝備的 uid 只取有效字串', () => {
    const c = character(0, 'a', { equipped: { weapon: 'w1', armor: '', shield: undefined } }) as never;
    expect(equippedUids(c)).toEqual(['w1']);
  });
});
