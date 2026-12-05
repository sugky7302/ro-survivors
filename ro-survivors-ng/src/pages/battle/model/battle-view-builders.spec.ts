import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import type { LocalTowerReplay } from '@entities/tower';
import type { AssetManifest } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';

import {
  RUN_ITEM_MAX_SLOTS,
  buildRunItemHudView,
  buildSummaryDps,
  buildSummaryLootItems,
  resolveBattleAreaName,
} from './battle-view-builders';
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

describe('battle-view-builders 與 DemoBarComponent 翻譯檢視', () => {
  it('resolveBattleAreaName 將 endless 翻譯為塔的顯示名稱而非原始 stageId', async () => {
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    const name = resolveBattleAreaName('endless', 'endless', (k) => i18n.translate(k));
    expect(name).toBe('魔物終結塔');
    expect(name).not.toBe('endless');
  });

  it('buildRunItemHudView 依 RUN_ITEM_SPECS 產生最多 5 格且 level = vals.length - 1', () => {
    const hud = buildRunItemHudView(
      {
        p_regen: { stacks: 3, vals: [0.5, 0.5, 0.5] },
        p_cd: { stacks: 1, vals: [0.1] },
      },
      MOCK_MANIFEST,
    );
    expect(hud.runItemMaxSlots).toBe(RUN_ITEM_MAX_SLOTS);
    expect(hud.runItemSlots).toBe(2);
    expect(hud.runItems.some((item) => item.id === 'Poción de regeneración' && item.icon === 'assets/items/501.png' && item.level === 2)).toBe(true);
    expect(hud.runItems.some((item) => item.level === 0)).toBe(true);
  });

  it('buildSummaryLootItems 與 buildSummaryDps 正確組裝 5 類戰利品與各技能 DPS', () => {
    const tr = (k: string) => `[${k}]`;
    const loot = buildSummaryLootItems(
      {
        lootGear: [{ uid: 'g1', itemId: 1104, quality: 2, refine: 0, cards: [] }],
        lootCards: [4001],
        lootJewels: ['g.str.2'],
        runBalls: [0],
        lootEggs: [9001],
      },
      MOCK_MANIFEST,
      tr,
    );
    expect(loot.map((l) => l.kind)).toEqual(['gear', 'card', 'jewel', 'ball', 'egg']);
    expect(loot[0]).toEqual({ kind: 'gear', icon: 'assets/items/1104.png', name: '[Falchion]' });
    expect(loot[1]).toEqual({ kind: 'card', icon: 'assets/cards/4001.png', name: '[Poring Card]' });
    expect(loot[2]?.icon).toBe('assets/icons/jewel_g.png');
    expect(loot[3]).toEqual({ kind: 'ball', icon: 'assets/items/25761.png', name: '[Bola del Festival]' });
    expect(loot[4]).toEqual({ kind: 'egg', icon: 'assets/items/9001.png', name: '[Poring Egg]' });

    const { dps, totalDamage } = buildSummaryDps([
      { skillId: 'bash', totalDamage: 600, hits: 10, kills: 3, maxHit: 90, sinceSec: 1, byPart: {} },
      { skillId: 'magnum', totalDamage: 400, hits: 5, kills: 2, maxHit: 120, sinceSec: 2, byPart: {} },
    ]);
    expect(totalDamage).toBe(1000);
    expect(dps[0]).toEqual({ skillKey: 'Bash', damage: 600, ratio: 0.6 });
    expect(dps[1]).toEqual({ skillKey: 'Magnum Break', damage: 400, ratio: 0.4 });
  });

  it('DemoBarComponent Build 面板顯示翻譯後的職業、技能與塔強化名稱（不顯示原始 ID）', async () => {
    await TestBed.configureTestingModule({ imports: [DemoBarComponent] }).compileComponents();
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');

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
        towerUps: { damage: 2, haste: 1 },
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
    expect(text).not.toContain('magnum');
    expect(text).not.toContain('damage');
    expect(text).not.toContain('haste');
  });
});
