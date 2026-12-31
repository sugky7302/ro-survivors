import { describe, expect, it } from 'vitest';
import { localeFixtureTranslator, useLocaleFixtures } from '@web/adapters/locale/testing';
import { buildDropRevealItemView } from './drop-reveal';
import { buildSummaryDps } from '../summary/summary-dps';
import { buildSummaryLootItems } from './summary-loot';
import { MOCK_MANIFEST } from '@web/ui/arena-panels/testing';

useLocaleFixtures();

describe('戰利品與傷害結算', () => {
  it('詞綴碎片與底材石使用圖示庫圖示', () => {
    const manifest = {
      ...MOCK_MANIFEST,
      icons: { ...MOCK_MANIFEST.icons, sp_amethyst_fragment: 'icons/sp_amethyst_fragment.png', acc_stone_2: 'icons/acc_stone_2.png' },
    };
    const { items } = buildSummaryLootItems(
      {
        fieldRewards: { materials: {}, baseStones: { 2: 1 }, affixShards: { str: 2 }, salvaged: 0 },
        lootGear: [], lootCards: [], lootJewels: [], runBalls: [], lootEggs: [],
      },
      manifest, localeFixtureTranslator('zh-TW'), 'zh-TW',
    );
    expect(items[0]?.icon).toContain('acc_stone_2.png');
    expect(items[1]?.icon).toContain('sp_amethyst_fragment.png');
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
    expect(items.map((l) => l.quality)).toEqual([2, 0, 3]);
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
    expect(items[1]).toMatchObject({ icon: 'assets/items/22682.png', title: '[festival.fragment.standard]', quality: 0 });
    expect(items[2]).toMatchObject({ icon: 'assets/items/9001.png', title: 'Poring Egg', quality: 3 });
    expect(items[2]?.details?.[0]).toContain('battle.ui.itHatchesWhenTheRunEndsTakeItAlongFromTheCharacterSPets');
    expect(cards[0]).toMatchObject({ icon: 'assets/cards/4001.png', title: 'Poring Card', quality: 3 });
    expect(cards[0]?.subtitle).toContain('battle.ui.slotsInto');
    expect(cards[0]?.details?.length).toBeGreaterThan(0);

    const { dps, totalDamage } = buildSummaryDps([
      { skillId: 'bash', totalDamage: 600, hits: 10, kills: 3, maxHit: 90, sinceSec: 1, byPart: {} },
      { skillId: 'magnum', totalDamage: 400, hits: 5, kills: 2, maxHit: 120, sinceSec: 2, byPart: {} },
    ], 10000);
    expect(totalDamage).toBe(1000);
    expect(dps[0]).toEqual({ name: 'skill.bash.name', damage: 600, dps: 600 / 10, ratio: 0.6 });
    expect(dps[1]).toEqual({ name: 'skill.magnum.name', damage: 400, dps: 400 / 10, ratio: 0.4 });
  });
});

it('王房機關反擊使用正式語系名稱且只計一次總傷害', () => {
  const result = buildSummaryDps([
    { skillId: 'roomCounter', totalDamage: 230, hits: 1, kills: 0, maxHit: 230, sinceSec: 1, byPart: {} },
  ], 10_000);
  expect(result.totalDamage).toBe(230);
  expect(result.dps).toEqual([{ name: 'battle.rooms.counterDamage', damage: 230, dps: 23, ratio: 1 }]);
});
