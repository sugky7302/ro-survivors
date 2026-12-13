import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { EXPANDED_RUN_ITEM_LIST, RUN_ITEM_SPECS } from '@game/items';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { RUN_ITEM_MAX_SLOTS, SKILL_DEITY_UNLOCK_LEVEL, buildRunItemHudView } from './run-item-hud';
import { MOCK_MANIFEST } from '../testing/battle-manifest';

useLocaleFixtures();

describe('局內道具欄', () => {
  it('buildRunItemHudView 輸出原作 6 個固定格與 5 種狀態（filled/empty/pending/locked/hidden）', () => {
    // 1. 等級 < 20：skill 格為 locked（Deity: se elige al llegar a Nv {n}, n=20），同類僅佔 1 格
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
      'blessing',
      'dish',
      'deity',
      'skill',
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
      slot: 'blessing',
      nameKey: 'battle.ui.blessing',
      itemId: null,
      quality: null,
      state: 'empty',
    });
    expect(lockedHud.slots[5]).toMatchObject({
      slot: 'skill',
      nameKey: 'battle.ui.deityChosenOnReachingLvN',
      nameArgs: { n: SKILL_DEITY_UNLOCK_LEVEL },
      state: 'locked',
    });
    expect(lockedHud.runItems).toHaveLength(2);
    expect(lockedHud.runItemSlots).toBe(2);
    expect(lockedHud.runItemMaxSlots).toBe(6);

    // 2. Lv >= 20 且 needsSkillDeity：skill 格為 pending（Elige tu Deity）
    const pendingHud = buildRunItemHudView(
      { runItemSlots: {}, level: 20, isEndless: false, needsSkillDeity: true },
      MOCK_MANIFEST,
    );
    expect(pendingHud.slots[5]).toMatchObject({
      slot: 'skill',
      nameKey: 'skill.picker.chooseDeity',
      state: 'pending',
    });

    // 3. 塔內（endless）：skill 格為 hidden，可見槽位上限為 5
    const endlessHud = buildRunItemHudView(
      { runItemSlots: {}, level: 25, isEndless: true, needsSkillDeity: false },
      MOCK_MANIFEST,
    );
    expect(endlessHud.slots[5]).toMatchObject({
      slot: 'skill',
      state: 'hidden',
    });
    expect(endlessHud.runItemMaxSlots).toBe(5);
  });
});

describe('局內道具的詳細提示', () => {

  it('繁中神器說明顯示整數效果，且沒有舊西班牙文句型', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    const bundle = buildRunItemHudView({
      runItemSlots: { deity: { item: 'g_memory', quality: 3, vals: [10, 10] } },
      translate: (key, args) => i18n.translate(key, args),
      locale: i18n.locale(),
    }, MOCK_MANIFEST);
    const rows = bundle.slots.find((slot) => slot.itemId === 'g_memory')?.tooltip?.body?.effectRows;
    expect(rows).toEqual([
      { label: 'DEX', amount: '+2' },
      { label: '貫穿機率', amount: '+2%' },
      { label: '穿透後下一目標傷害', amount: '+6%' },
    ]);
    expect(rows?.map(({ label }) => label).join(' ')).not.toMatch(/de daño|de zeny|de crítico|máximo|cada|velocidad/u);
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

  it('技能神祇提示使用該階的進化效果和被強化技能的冷卻', () => {
    const bundle = buildRunItemHudView({
      runItemSlots: { skill: { item: 'firebolt', quality: 4, vals: [1, 1] } },
      skillCooldowns: [{ id: 'firebolt', cooldownMs: 1250, maxCooldownMs: 5400 }],
      translate: (key, args) => args ? key + ' ' + Object.values(args).join(' ') : key,
    }, MOCK_MANIFEST);
    const tooltip = bundle.slots.find((slot) => slot.itemId === 'firebolt')?.tooltip;
    expect(tooltip?.body?.lines?.length).toBeGreaterThan(0);
    expect(tooltip?.body?.rows).toContainEqual({
      label: 'hud.runTooltip.cooldown', value: 'hud.runTooltip.cooldownValue 1.3 5.4',
    });
  });

  it('雷爆術的神祇提示顯示目前階級的怒雷強擊', () => {
    const bundle = buildRunItemHudView({
      runItemSlots: { skill: { item: 'thunderstorm', quality: 4, vals: [1, 1, 1, 1] } },
      translate: (key, args) => args ? key + ' ' + Object.values(args).join(' ') : key,
    }, MOCK_MANIFEST);
    const body = bundle.slots.find(({ itemId }) => itemId === 'thunderstorm')?.tooltip?.body;
    expect(body?.lines).toEqual(['skill.deity.6.3', 'battle.skillDeity.thunderstorm 18']);
    expect(body?.maxViewportWidth).toBe(360);
  });
});
