import type { GearInstance } from '@game/inventory';
import type { AssetManifest } from '@web/adapters/assets';
import { buildGearDetailFooter } from './gear-detail-footer';

import { describe, expect, it } from 'vitest';

/** 保留語系 key，唯分數標籤使用介面文字格式。 */
const t = (key: string, args?: Record<string, number | string>) =>
  key === 'equipment.tooltip.gsBadge' ? `GS ${args?.['score']}`
    : key === 'equipment.catalogText.t57b783f810ac' ? 'STR' : key;

const manifest = {
  cards: { 4002: { image: 'cards/4002.png' } },
  icons: { jewel_g: 'icons/jewel_g.png' },
} as unknown as AssetManifest;

describe('裝備詳情底部', () => {
  it('逐孔呈現已填內容與空孔，並從原作素材取卡面並忽略舊寶石', () => {
    const gear: GearInstance = {
      uid: 't3', itemId: 1202, tier: 3, quality: 5, cards: [4002, 0],
      jewels: ['g.str.1'],
    };
    const view = buildGearDetailFooter(gear, 53, manifest, t, 'zh-TW');
    const cards = view.rows.filter((row) => row.shape === 'card');
    const gems = view.rows.filter((row) => row.shape === 'gem');
    expect(cards[0]).toMatchObject({ label: 'card.4002.name', icon: 'assets/cards/4002.png', shape: 'card', filled: true });
    expect(cards[1]).toEqual({ label: 'equipment.tooltip.emptyCardSlot', shape: 'card', filled: false });
    expect(gems).toEqual([]);
    expect(view.badge).toBe('GS 53');
  });

  it('舊鑄造裝備不顯示寶石名稱與效果', () => {
    const view = buildGearDetailFooter({
      uid: 'jewels', itemId: 1202, forge: {}, cards: [], jewels: ['o.critDmg.1', 'y.shield_bash.pierce.4'],
    }, 10, null, t, 'zh-TW');
    expect(view.rows).toEqual([]);
  });

  it('沒有孔位時只保留 GS 標籤，零分也會顯示', () => {
    expect(buildGearDetailFooter({ uid: 'none', itemId: 1601, tier: 1, cards: [] }, 0, manifest, t, 'zh-TW'))
      .toEqual({ rows: [], badge: 'GS 0' });
  });
});

it('新基底顯示轉換後的天賦資格，避免同時宣告舊符文數值', () => {
  const view = buildGearDetailFooter({ uid: 'wand', itemId: 1601, cards: [], runes: ['flameHeart'],
    baseProgress: { tier: 2, branch: 'power', fp: 10 } }, 10, null, t, 'zh-TW');
  expect(view.rows.find(row => row.shape === 'gem')).toMatchObject({
    label: 'talent.rune.flameHeart', bonus: 'talent.pool.card',
  });
});
