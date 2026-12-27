import { expect, it } from 'vitest';
import { resolveHdItemIcon } from './hd-item-icon';

it('只替換清單內的物品小圖示，保留大圖、未知圖示、卡片與自訂素材', () => {
  expect(resolveHdItemIcon('assets/items/1104.png')).toBe('hd/items/v2/1104.webp');
  for (const path of [
    'assets/items/999999.png', 'assets/items/1104_art.png', 'assets/icons/1104.png',
    'assets/cards/1104.png', 'assets/runitems/1104.png', '/custom/items/1104.png',
  ]) {
    expect(resolveHdItemIcon(path)).toBeNull();
  }
});

it('同一個舊圖依顯示情境分開解析技能、天賦與共通卡', () => {
  const original = 'assets/icons/mg_firebolt.png';
  expect(resolveHdItemIcon(original)).toBe('hd/skills/v1/mg_firebolt.webp');
  expect(resolveHdItemIcon(original, 'mage.0.firebolt_dmg')).toBe('hd/talents/v1/mage.0.firebolt_dmg.webp');
  expect(resolveHdItemIcon(original, 'advanced_spiral.mastery')).toBe('hd/talents/v1/advanced_spiral.mastery.webp');
  expect(resolveHdItemIcon(original, 'mage.0.inner_heat')).toBe('hd/talents/v1/swordsman.0.tempered.webp');
  expect(resolveHdItemIcon(original, 'common')).toBeNull();
  expect(resolveHdItemIcon(original, '../other')).toBeNull();
  expect(resolveHdItemIcon('assets/icons/unknown.png')).toBeNull();
  expect(resolveHdItemIcon('/custom/icons/mg_firebolt.png', 'mage.0.firebolt_dmg')).toBeNull();
});

it('正式天賦沿用試玩資源路徑作為原圖', () => {
  expect(resolveHdItemIcon('talent-icons/trident-pierce.svg')).toBe('hd/talents/v1/trident_pierce.webp');
  expect(resolveHdItemIcon('talent-icons/ice-prison.png')).toBe('hd/talents/v1/ice_prison.webp');
  expect(resolveHdItemIcon('talent-icons/red_shadow.png')).toBe('hd/talents/v1/red_shadow.webp');
  expect(resolveHdItemIcon('talent-icons/unknown.png')).toBeNull();
});

it('保留非標準資源與不存在的正式天賦原圖', () => {
  expect(resolveHdItemIcon('assets/icons/../sm_bash.png')).toBeNull();
  expect(resolveHdItemIcon('assets/icons/sm_bash.png?test=1')).toBeNull();
  expect(resolveHdItemIcon('talent-icons/other/ice-prison.png')).toBeNull();
});
