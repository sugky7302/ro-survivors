import { expect, it } from 'vitest';
import { resolveHdItemIcon } from './hd-item-icon';

it('只替換清單內的物品小圖示，保留大圖、技能、卡片與自訂素材', () => {
  expect(resolveHdItemIcon('assets/items/1104.png')).toBe('hd/items/v2/1104.webp');
  for (const path of [
    'assets/items/999999.png', 'assets/items/1104_art.png', 'assets/icons/1104.png',
    'assets/cards/1104.png', 'assets/runitems/1104.png', '/custom/items/1104.png',
  ]) {
    expect(resolveHdItemIcon(path)).toBeNull();
  }
});
