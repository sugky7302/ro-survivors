import type { GearInstance } from '@entities/account-stash';
import type { AssetManifest } from '@shared/lib/assets';
import { describe, expect, it } from 'vitest';
import { buildGearDetailFooter } from './gear-detail-footer';

/** 保留語系 key，唯分數標籤使用介面文字格式。 */
const t = (key: string, args?: Record<string, number | string>) =>
  key === 'equipment.tooltip.gsBadge' ? `GS ${args?.['score']}`
    : key === 'equipment.catalogText.t57b783f810ac' ? 'STR' : key;

const manifest = {
  cards: { 4002: { image: 'cards/4002.png' } },
  icons: { jewel_g: 'icons/jewel_g.png' },
} as unknown as AssetManifest;

describe('裝備詳情底部', () => {
  it('逐孔呈現已填內容與空孔，並從原作素材取卡面及寶石', () => {
    const gear: GearInstance = {
      uid: 't3', itemId: 1202, tier: 3, quality: 5, cards: [4002, 0],
      jewels: ['g.str.1'],
    };
    const view = buildGearDetailFooter(gear, 53, manifest, t, 'zh-TW');
    const cards = view.rows.filter((row) => row.shape === 'card');
    const gems = view.rows.filter((row) => row.shape === 'gem');
    expect(cards[0]).toMatchObject({ label: 'card.4002.name', icon: 'assets/cards/4002.png', shape: 'card', filled: true });
    expect(cards[1]).toEqual({ label: 'equipment.tooltip.emptyCardSlot', shape: 'card', filled: false });
    expect(gems).toMatchObject([
      { label: 'npc.jeweler.color.emerald · STR', icon: 'assets/icons/jewel_g.png', shape: 'gem', filled: true, quality: 1, bonus: '+2' },
      { label: 'equipment.tooltip.emptyInlay', shape: 'gem', filled: false },
    ]);
    expect(view.badge).toBe('GS 53');
  });

  it('已鑲嵌寶石的名稱與效果沿用已翻譯的鍵', () => {
    const view = buildGearDetailFooter({
      uid: 'jewels', itemId: 1202, forge: {}, cards: [], jewels: ['o.critDmg.1', 'y.shield_bash.pierce.4'],
    }, 10, null, t, 'zh-TW');
    expect(view.rows.every(({ bonus }) => bonus?.endsWith('%'))).toBe(true);
    expect(view.rows.map((row) => row.label)).toEqual([
      'npc.jeweler.color.topaz · equipment.affix.critMult',
      'npc.jeweler.color.citrine · skill.shieldBash.name (wiki.skillAspect.pierce)',
    ]);
  });

  it('沒有孔位時只保留 GS 標籤，零分也會顯示', () => {
    expect(buildGearDetailFooter({ uid: 'none', itemId: 1601, tier: 1, cards: [] }, 0, manifest, t, 'zh-TW'))
      .toEqual({ rows: [], badge: 'GS 0' });
  });

  it('鑄造裝備只列出已開孔位，舊存檔的未知符文保留為已鑲嵌', () => {
    const gear: GearInstance = {
      uid: 'forge', itemId: 1202, tier: 3, quality: 5, forge: {},
      cards: [], runes: [null, 'old-rune'],
    };
    expect(buildGearDetailFooter(gear, 4, null, t, 'zh-TW')).toEqual({
      rows: [
        { label: 'equipment.tooltip.emptyInlay', shape: 'gem', filled: false },
        { label: 'equipment.rune.unknown', shape: 'gem', filled: true, quality: 5 },
      ],
      badge: 'GS 4',
    });
  });
});
