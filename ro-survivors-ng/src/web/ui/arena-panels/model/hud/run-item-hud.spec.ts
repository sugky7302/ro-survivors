import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { EXPANDED_RUN_ITEM_LIST, RUN_ITEM_SPECS } from '@game/items';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { RUN_ITEM_MAX_SLOTS, buildRunItemHudView } from './run-item-hud';
import { MOCK_MANIFEST } from '../testing/battle-manifest';

useLocaleFixtures();

describe('局內道具欄', () => {
  it('已持有道具保留堆疊，舊神祇槽不顯示', () => {
    const lockedHud = buildRunItemHudView(
      {
        runItemSlots: {
          potion: { item: 'p_regen', vals: [1, 2, 3], quality: 3 },
          elixir: { item: 'e_crit', vals: [0.05], quality: 1 },
        },
        level: 10,
        isEndless: false,
        needsSkillDeity: false,
      },
      MOCK_MANIFEST,
    );
    expect(lockedHud.slots).toHaveLength(RUN_ITEM_MAX_SLOTS);
    expect(lockedHud.slots.map((s) => s.slot)).toEqual([
      'potion',
      'elixir',
      'bag1', 'bag2', 'bag3', 'bag4',
    ]);
    expect(lockedHud.slots[0]).toMatchObject({
      slot: 'potion',
      nameKey: RUN_ITEM_SPECS['p_regen'].name,
      itemId: 'p_regen',
      icon: 'assets/items/501.png',
      quality: 3,
      qualityCls: 'r3',
      level: 2,
      state: 'filled',
    });
    expect(lockedHud.slots[2]).toMatchObject({
      slot: 'bag1',
      nameKey: 'skill.picker.items',
      itemId: null,
      quality: null,
      state: 'empty',
    });
    expect(lockedHud.runItems).toHaveLength(2);
    expect(lockedHud.runItemSlots).toBe(2);
    expect(lockedHud.runItemMaxSlots).toBe(RUN_ITEM_MAX_SLOTS);
  });
});

describe('局內道具的詳細提示', () => {

  it('舊神器不再顯示圖示或提示', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    const bundle = buildRunItemHudView({
      runItemSlots: { deity: { item: 'g_memory', quality: 3, vals: [10, 10] } },
      translate: (key, args) => i18n.translate(key, args),
      locale: i18n.locale(),
    }, MOCK_MANIFEST);
    expect(bundle.runItems).toEqual([]);
    expect(bundle.slots.some(slot => slot.slot === 'deity')).toBe(false);
  });

  it('所有寶箱道具都提供原作效果、品質與累積層數', () => {
    for (const item of [...Object.values(RUN_ITEM_SPECS), ...EXPANDED_RUN_ITEM_LIST]) {
      const bundle = buildRunItemHudView({
        runItemSlots: { [item.slot]: { item: item.id, quality: 3, vals: [item.range[0], item.range[1]] } },
        translate: (key, args) => args ? key + ' ' + Object.values(args).join(' ') : key,
      }, MOCK_MANIFEST);
      const tooltip = bundle.slots.find((slot) => slot.itemId === item.id)?.tooltip;
      expect(tooltip?.quality, item.id).toBe(3);
      expect(tooltip?.body?.subtitle, item.id).toContain('hud.runTooltip.category.' + item.slot);
      expect(tooltip?.body?.effectRows?.length, item.id).toBeGreaterThan(0);
      expect(tooltip?.body?.rows, item.id).toContainEqual({ label: 'hud.runTooltip.stacks', value: '2' });
    }
  });

  it('舊版待選和已選技能不會顯示神祇圖示', () => {
    const hud = buildRunItemHudView({
      runItemSlots: { skill: { item: 'firebolt', quality: 4, vals: [1] } }, needsSkillDeity: true, level: 40,
    }, MOCK_MANIFEST);
    expect(hud.runItems).toHaveLength(0);
    expect(hud.slots.some(slot => slot.slot === 'skill')).toBe(false);
  });
});
