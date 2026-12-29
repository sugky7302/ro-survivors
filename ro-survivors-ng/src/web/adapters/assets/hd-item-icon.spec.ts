import { chestItemsByGroup, ELIXIR_DESCRIPTIONS, EXPANDED_RUN_ITEM_LIST } from '@game/items';
import { expect, it } from 'vitest';
import { officialTalentIconSource, resolveHdItemIcon } from './hd-item-icon';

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
  expect(resolveHdItemIcon(original, 'mage.0.inner_heat')).toBe('hd/talents/v1/mage.0.inner_heat.webp');
  expect(resolveHdItemIcon(original, 'wizard.2.p5')).toBe('hd/talents/v1/mage.2.lord_of_storms.webp');
  expect(resolveHdItemIcon(original, 'common')).toBeNull();
  expect(resolveHdItemIcon(original, '../other')).toBeNull();
  expect(resolveHdItemIcon('assets/icons/unknown.png')).toBeNull();
  expect(resolveHdItemIcon('/custom/icons/mg_firebolt.png', 'mage.0.firebolt_dmg')).toBeNull();
});

it.each([
  ['knight.0.gunpowder_bash', 'gunpowder_bash'],
  ['knight.1.trident_pierce', 'trident_pierce'],
  ['knight.0.ironwall_bash', 'ironwall_bash'],
  ['cross_sonic', 'cross_sonic'],
  ['venom_fangs', 'venom_fangs'],
  ['red_shadow', 'red_shadow'],
  ['icePrison', 'ice_prison'],
  ['thunderIceNeedle', 'thunder_ice_needle'],
  ['doublePageChant', 'double_page_chant'],
])('正式天賦 %s 透過共用圖源解析高清圖', (id, file) => {
  const original = officialTalentIconSource(id);
  expect(original).toMatch(/^talent-icons\//);
  expect(resolveHdItemIcon(original!, id)).toBe('hd/talents/v1/' + file + '.webp');
});

it('保留非標準資源與不存在的正式天賦原圖', () => {
  expect(resolveHdItemIcon('assets/icons/../sm_bash.png')).toBeNull();
  expect(resolveHdItemIcon('assets/icons/sm_bash.png?test=1')).toBeNull();
  expect(resolveHdItemIcon('talent-icons/other/ice-prison.png')).toBeNull();
});

it('使用空手普攻、武器普攻與回血卡的高清圖，以及專屬局內道具圖', () => {
  expect(resolveHdItemIcon('assets/icons/mo_ironhand.png')).toBe('hd/skills/v1/mo_ironhand.webp');
  expect(resolveHdItemIcon('assets/items/1101.png')).toBe('hd/items/v2/1101.webp');
  expect(resolveHdItemIcon('assets/items/1601.png')).toBe('hd/items/v2/1601.webp');
  expect(resolveHdItemIcon('assets/icons/meat.png')).toBe('hd/skills/v1/meat.webp');
  expect(resolveHdItemIcon('assets/runitems/p_regen.png')).toBe('hd/runitems/v1/p_regen.webp');
});

it('依局內道具的目錄 ID 選圖，即使是共用同一張原圖的料理也能區分', () => {
  const items = [
    ...(['potion', 'elixir', 'blessing', 'dish'] as const).flatMap(slot => chestItemsByGroup(slot)),
    ...ELIXIR_DESCRIPTIONS, ...EXPANDED_RUN_ITEM_LIST,
  ];
  expect(items).toHaveLength(47);
  for (const item of items) {
    const source = 'assets/items/' + item.icon + '.png';
    expect(resolveHdItemIcon(source, undefined, item.id)).toBe('hd/runitems/v1/' + item.id + '.webp');
  }
  expect(resolveHdItemIcon('assets/items/12204.png')).toBeNull();
  expect(resolveHdItemIcon('assets/items/12204.png', undefined, '../d_int')).toBeNull();
  expect(resolveHdItemIcon('/custom/items/12204.png', undefined, 'd_int')).toBeNull();
  expect(resolveHdItemIcon('assets/runitems/tower_bonus.png')).toBeNull();
});
