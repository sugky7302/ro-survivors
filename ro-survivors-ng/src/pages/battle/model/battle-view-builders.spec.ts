import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { EXPANDED_RUN_ITEM_LIST } from '@entities/run-item';
import type { LocalTowerReplay } from '@entities/tower';
import type { AssetManifest } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { localeFixtureTranslator, useLocaleFixtures } from '@shared/lib/i18n/testing';

import {
  RUN_ITEM_MAX_SLOTS,
  SKILL_DEITY_UNLOCK_LEVEL,
  buildDropRevealItemView,
  buildHudBosses,
  buildRunItemHudView,
  buildSummaryDps,
  buildSummaryLootItems,
  resolveBattleAreaName,
} from './battle-view-builders';
import { RUN_ITEM_SPECS } from '@widgets/battle-arena';
import { DemoBarComponent } from '../ui/demo-bar.component';

const MOCK_MANIFEST: AssetManifest = {
  sprites: {},
  icons: { card: 'icons/card.png', jewel_g: 'icons/jewel_g.png' },
  sounds: {},
  bgm: {},
  maps: {},
  characters: { bodies: {}, heads: { m: {}, f: {} } },
  items: {
    '501': { name: 'Red Potion', slots: 0, icon: 'items/501.png', description: [] },
    '656': { name: 'Awakening Potion', slots: 0, icon: 'items/656.png', description: [] },
    '1104': { name: 'Falchion', slots: 3, icon: 'items/1104.png', description: [] },
    '9001': { name: 'Poring Egg', slots: 0, icon: 'items/9001.png', description: [] },
    '25761': { name: 'Red Dragon Orb', slots: 0, icon: 'items/25761.png', description: [] },
  },
  cards: {
    '4001': { name: 'Poring Card', image: 'cards/4001.png', description: [] },
  },
  equipment: { headgear: {}, weapons: {}, shields: {}, dual: {} },
  carts: [],
  str: {},
  fxTextures: {},
};

useLocaleFixtures();

describe('battle-view-builders 與 DemoBarComponent 翻譯檢視', () => {
  it('resolveBattleAreaName 將 endless 翻譯為塔的顯示名稱而非原始 stageId', async () => {
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['stage']);
    await i18n.setLocale('zh-TW');
    const name = resolveBattleAreaName('endless', 'endless', (k) => i18n.translate(k));
    expect(name).toBe('魔物終結塔');
    expect(name).not.toBe('endless');
  });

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

  it('buildHudBosses 依 activeBossIds 與實例 id 對應頭目血條，並忽略普通怪', () => {
    const bosses = buildHudBosses(
      [10, 11, 12],
      [
        { id: 10, name: 'monster.mastering.name', tier: 'mvp', hp: 4000, maxHp: 5000 } as never,
        { id: 11, name: 'monster.bitingTarou.name', tier: 'mini', hp: 1200, maxHp: 5500 } as never,
        { id: 12, name: 'monster.poring.name', tier: 'normal', hp: 20, maxHp: 30 } as never,
      ],
    );
    expect(bosses).toEqual([
      { id: 10, nameKey: 'monster.mastering.name', tier: 'mvp', hp: 4000, maxHp: 5000 },
      { id: 11, nameKey: 'monster.bitingTarou.name', tier: 'mini', hp: 1200, maxHp: 5500 },
    ]);
  });

  it('buildDropRevealItemView 正確組裝 gear / card / egg 三種揭曉檢視', () => {
    const gearView = buildDropRevealItemView(
      {
        type: 'drop_reveal',
        id: 'drop_1',
        kind: 'gear',
        itemId: 1104,
        quality: 4,
        tier: 1,
        affixes: [{ stat: 'str', value: 3 }, { stat: 'crit', value: 0.0005 }],
      },
      MOCK_MANIFEST,
      localeFixtureTranslator('es'),
    );
    expect(gearView).toMatchObject({
      id: 'drop_1',
      nameKey: 'equipment.1104.name',
      name: 'Falchion of Strength',
      kind: 'gear',
      quality: 4,
    });
    expect(gearView.gearTooltip?.body?.gearItemId).toBe(1104);
    expect(gearView.gearTooltip?.body?.lines).toContain('◇ +3 STR');
    expect(gearView.gearTooltip?.body?.detailFooter?.rows.filter(({ shape }) => shape === 'card').length).toBeGreaterThan(0);

    const cardView = buildDropRevealItemView(
      { type: 'drop_reveal', id: 'card_1', kind: 'card', itemId: 4001, quality: 2 },
      MOCK_MANIFEST,
    );
    expect(cardView).toMatchObject({
      id: 'card_1',
      nameKey: 'card.4001.name',
      kind: 'card',
      quality: 2,
      artUrl: 'assets/cards/4001.png',
      iconUrl: 'assets/icons/card.png',
    });
    expect((cardView.details?.length ?? 0) > 0).toBe(true);

    const eggView = buildDropRevealItemView(
      { type: 'drop_reveal', id: 'egg_1', kind: 'egg', itemId: 9001, quality: 3 },
      MOCK_MANIFEST,
    );
    expect(eggView).toMatchObject({
      id: 'egg_1',
      nameKey: 'Poring Egg',
      kind: 'egg',
      quality: 3,
      iconUrl: 'assets/items/9001.png',
    });
  });

  it('結算裝備提示依詞綴屬性取用正式語系 key', () => {
    const { items } = buildSummaryLootItems(
      {
        lootGear: [{ uid: 'g1', itemId: 1104, quality: 2, cards: [], affixes: [{ stat: 'crit', value: 0.05 }] }],
        lootCards: [],
        lootJewels: [],
        runBalls: [],
        lootEggs: [],
      },
      MOCK_MANIFEST,
      localeFixtureTranslator('zh-TW'),
      'zh-TW',
    );
    expect(items[0]?.gearTooltip?.body?.lines).toContain('◆ +1% 範圍');
    expect(items[0]?.gearTooltip?.body?.lines).toContain('◇ +5% 暴擊');
  });

  it('鋼鐵面具在揭曉與結算共用提示，保留兩孔且省略空白攻防列', () => {
    const gear = {
      uid: 'mask', itemId: 2292, tier: 1, quality: 4, cards: [null, null] as const, gearEffects: ['vigil'],
    };
    const t = localeFixtureTranslator('zh-TW');
    const reveal = buildDropRevealItemView(
      { type: 'drop_reveal', kind: 'gear', id: gear.uid, itemId: gear.itemId, quality: 4 },
      MOCK_MANIFEST, t, 'zh-TW', gear, 'mage',
    );
    const summary = buildSummaryLootItems({
      lootGear: [gear], lootCards: [], lootJewels: [], runBalls: [], lootEggs: [],
    }, MOCK_MANIFEST, t, 'zh-TW', 'mage');
    expect(reveal.gearTooltip).toEqual(summary.items[0]?.gearTooltip);
    expect(reveal.gearTooltip?.body?.lines).not.toContain('—');
    expect(reveal.gearTooltip?.body?.descriptions).toEqual([{
      label: '守夜', description: '受傷後 5 秒內護甲 +6%。', emphasized: false,
    }]);
    expect(reveal.gearTooltip?.body?.detailFooter?.rows).toMatchObject([
      { shape: 'card', filled: false }, { shape: 'card', filled: false },
    ]);
  });

  it('buildSummaryLootItems 與 buildSummaryDps 正確組裝 5 類戰利品與各技能 DPS', () => {
    const localize = localeFixtureTranslator('es');
    const tr = (k: string, args?: Readonly<Record<string, string | number>>) =>
      /^(equipment|card)\./.test(k) ? localize(k, args) : `[${k}]`;
    const { items, cards } = buildSummaryLootItems(
      {
        lootGear: [{ uid: 'g1', itemId: 1104, quality: 2, refine: 3, cards: [4001, null] }],
        lootCards: [4001],
        lootJewels: ['g.str.2'],
        runBalls: [0],
        lootEggs: [9001],
      },
      MOCK_MANIFEST,
      tr,
    );
    expect(items.map((l) => l.quality)).toEqual([2, 2, 0, 3]);
    expect(items[0]).toMatchObject({ title: '+3 Falchion', quality: 2 });
    const tooltip = items[0]?.gearTooltip?.body;
    expect(tooltip?.gearItemId).toBe(1104);
    expect(tooltip?.subtitle).toMatch(/^Raro · Arma$/u);
    expect(tooltip?.lines?.[0]).toContain('ATK');
    expect(tooltip?.detailFooter?.rows.slice(0, 2)).toMatchObject([
      { label: 'Poring Card', shape: 'card', filled: true },
      { label: 'Ranura de carta vacía', shape: 'card', filled: false },
    ]);
    expect(tooltip?.detailFooter?.badge).toBeTruthy();
    expect(items[1]?.icon).toBe('assets/icons/jewel_g.png');
    expect(items[1]?.details?.[0]).toMatch(/\+\d.*STR/);
    expect(items[2]).toMatchObject({ icon: 'assets/items/25761.png', title: '[festival.ball.standard]', quality: 0 });
    expect(items[3]).toMatchObject({ icon: 'assets/items/9001.png', title: 'Poring Egg', quality: 3 });
    expect(items[3]?.details?.[0]).toContain('battle.ui.itHatchesWhenTheRunEndsTakeItAlongFromTheCharacterSPets');
    expect(cards[0]).toMatchObject({ icon: 'assets/cards/4001.png', title: 'Poring Card', quality: 3 });
    expect(cards[0]?.subtitle).toContain('battle.ui.slotsInto');
    expect(cards[0]?.details?.length).toBeGreaterThan(0);

    const { dps, totalDamage } = buildSummaryDps([
      { skillId: 'bash', totalDamage: 600, hits: 10, kills: 3, maxHit: 90, sinceSec: 1, byPart: {} },
      { skillId: 'magnum', totalDamage: 400, hits: 5, kills: 2, maxHit: 120, sinceSec: 2, byPart: {} },
    ], 10000);
    expect(totalDamage).toBe(1000);
    expect(dps[0]).toEqual({ name: 'skill.bash.name', damage: 600, dps: 600 / 9, ratio: 0.6 });
    expect(dps[1]).toEqual({ name: 'skill.magnum.name', damage: 400, dps: 400 / 8, ratio: 0.4 });
  });

  it('DemoBarComponent Build 面板顯示翻譯後的職業、技能與塔強化名稱（不顯示原始 ID）', async () => {
    await TestBed.configureTestingModule({ imports: [DemoBarComponent] }).compileComponents();
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['battle', 'skill', 'equipment', 'talent', 'job', 'tower']);

    const replay: LocalTowerReplay = {
      id: 'demo-i18n',
      characterId: 'qa1',
      characterName: 'TowerKnight',
      job: 'swordsman',
      promotion: 'knight',
      startedAt: 1765000000000,
      startFloor: 1,
      maxFloor: 60,
      floorReached: 12,
      score: 48200,
      seed: 1,
      totalTicks: 900,
      runs: [],
      picks: [],
      build: {
        level: 55,
        jobLevel: 50,
        stats: { str: 60 },
        talents: { 'swordsman.0.magnum_inferno': 1 },
        skills: ['bash', 'magnum'],
        towerUps: { damage: 2, haste: 1, boss: 1 },
        equippedItemIds: [],
      },
    };
    const fixture = TestBed.createComponent(DemoBarComponent);
    fixture.componentRef.setInput('replay', replay);
    fixture.componentRef.setInput('tick', 0);
    fixture.componentRef.setInput('totalTicks', 900);
    fixture.componentRef.setInput('playing', false);
    fixture.componentRef.setInput('speed', 1);
    fixture.componentInstance.showBuild.set(true);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('騎士');
    expect(text).toContain('狂擊');
    expect(text).toContain('怒爆');
    expect(text).toContain('傷害');
    expect(text).toContain('冷卻縮減');
    expect(text).toContain('對頭目與菁英傷害');
    expect(text).not.toContain('magnum');
    expect(text).not.toContain('damage');
    expect(text).not.toContain('haste');
  });
});

  it('分段血條扣減：受擊後 buildHudBosses 的 hp 下降，maxHp 不變', () => {
    const before = buildHudBosses([10], [{ id: 10, name: 'Drake', tier: 'mvp', hp: 5000, maxHp: 5000 } as never]);
    const after = buildHudBosses([10], [{ id: 10, name: 'Drake', tier: 'mvp', hp: 3250, maxHp: 5000 } as never]);
    expect(before[0]).toMatchObject({ hp: 5000, maxHp: 5000 });
    expect(after[0]).toMatchObject({ hp: 3250, maxHp: 5000 });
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
