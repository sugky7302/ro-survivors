import { describe, expect, it } from 'vitest';
import {
  collectExpandedCardModifiers,
  collectExpandedCardStatusInflictors,
  computeCardAttackMultiplier,
  computeCardDefenseMultiplier,
  computeCardDefenseReduction,
  type CardAttackModifier,
  type CardDefenseModifier,
  type ExpandedCardDefinition,
} from './card-modifiers';
import { getOriginalCardExpandedStatusInflicts } from './card.rules';
import { EXPANDED_CARD_CATALOG, ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS } from './data/expanded-cards.data';

describe('擴充卡片種族／屬性／體型傷害倍率（RO 同類相加、不同類相乘）', () => {
  it('沒有擴充卡片、沒有目標或條件不符時倍率皆為 1', () => {
    expect(computeCardAttackMultiplier([], { race: 'demihuman', element: 'fire', size: 'medium' })).toBe(1);
    expect(
      computeCardAttackMultiplier([{ kind: 'race', target: 'demihuman', value: 0.2 }], undefined),
    ).toBe(1);
    expect(
      computeCardAttackMultiplier(
        [
          { kind: 'race', target: 'demihuman', value: 0.2 },
          { kind: 'element', target: 'fire', value: 0.2 },
          { kind: 'size', target: 'large', value: 0.15 },
        ],
        { race: 'plant', element: 'water', size: 'small' },
      ),
    ).toBe(1);
  });

  it('同類卡片加成採加法疊加（2 張對人形 +20% = 1.4x，3 張 = 1.6x）', () => {
    const twoRace: CardAttackModifier[] = [
      { kind: 'race', target: 'demihuman', value: 0.2 },
      { kind: 'race', target: 'demihuman', value: 0.2 },
    ];
    expect(computeCardAttackMultiplier(twoRace, { race: 'demihuman' })).toBeCloseTo(1.4, 6);

    const threeRace: CardAttackModifier[] = [
      ...twoRace,
      { kind: 'race', target: 'demihuman', value: 0.2 },
    ];
    expect(computeCardAttackMultiplier(threeRace, { race: 'demihuman' })).toBeCloseTo(1.6, 6);

    const twoSize: CardAttackModifier[] = [
      { kind: 'size', target: 'large', value: 0.15 },
      { kind: 'size', target: 'large', value: 0.15 },
    ];
    expect(computeCardAttackMultiplier(twoSize, { size: 'large' })).toBeCloseTo(1.3, 6);
  });

  it('不同類卡片加成採乘法疊加（種族 × 屬性 × 體型）', () => {
    // 1 張人形 +20% × 1 張火屬 +20% = 1.44x
    expect(
      computeCardAttackMultiplier(
        [
          { kind: 'race', target: 'demihuman', value: 0.2 },
          { kind: 'element', target: 'fire', value: 0.2 },
        ],
        { race: 'demihuman', element: 'fire', size: 'medium' },
      ),
    ).toBeCloseTo(1.44, 6);

    // 2 張人形 +20%（1.4x）× 2 張中型 +15%（1.3x）= 1.82x
    expect(
      computeCardAttackMultiplier(
        [
          { kind: 'race', target: 'demihuman', value: 0.2 },
          { kind: 'race', target: 'demihuman', value: 0.2 },
          { kind: 'size', target: 'medium', value: 0.15 },
          { kind: 'size', target: 'medium', value: 0.15 },
        ],
        { race: 'demihuman', element: 'neutral', size: 'medium' },
      ),
    ).toBeCloseTo(1.82, 6);

    // 三類同時生效：(1 + 0.20) × (1 + 0.20) × (1 + 0.15) = 1.656x
    expect(
      computeCardAttackMultiplier(
        [
          { kind: 'race', target: 'brute', value: 0.2 },
          { kind: 'element', target: 'fire', value: 0.2 },
          { kind: 'size', target: 'large', value: 0.15 },
        ],
        { race: 'brute', element: 'fire', size: 'large' },
      ),
    ).toBeCloseTo(1.656, 6);
  });

  it('非擴充模式（expanded = false）忽略擴充卡片修正並維持倍率 1', () => {
    const mods: CardAttackModifier[] = [
      { kind: 'race', target: 'demihuman', value: 0.2, expanded: true },
      { kind: 'element', target: 'water', value: 0.2 },
    ];
    expect(
      computeCardAttackMultiplier(mods, { race: 'demihuman', element: 'water', size: 'medium' }, false),
    ).toBe(1);
  });
});

describe('擴充卡片防禦端屬性／種族／體型減傷', () => {
  it('無減傷卡片、無攻擊屬性或非擴充模式時承受倍率為 1（減傷為 0）', () => {
    expect(computeCardDefenseMultiplier([], 'fire')).toBe(1);
    expect(computeCardDefenseReduction([], 'fire')).toBe(0);
    expect(
      computeCardDefenseMultiplier([{ kind: 'elementResist', target: 'water', value: 0.3 }], undefined),
    ).toBe(1);
    expect(
      computeCardDefenseMultiplier(
        [{ kind: 'elementResist', target: 'water', value: 0.3, expanded: true }],
        'water',
        false,
      ),
    ).toBe(1);
  });

  it('同類屬性抗性相加、不同類（屬性 × 種族 × 體型）抗性相乘', () => {
    // 單張水抗 30% → 承受 0.70x（減傷 0.30）
    const singleWater: CardDefenseModifier[] = [
      { kind: 'elementResist', target: 'water', value: 0.3 },
    ];
    expect(computeCardDefenseMultiplier(singleWater, 'water')).toBeCloseTo(0.7, 6);
    expect(computeCardDefenseReduction(singleWater, 'water')).toBeCloseTo(0.3, 6);
    expect(computeCardDefenseMultiplier(singleWater, 'fire')).toBe(1);

    // 同類相加：30% + 30% = 60% 減傷 → 0.40x
    const doubleWater: CardDefenseModifier[] = [
      { kind: 'elementResist', target: 'water', value: 0.3 },
      { kind: 'elementResist', target: 'water', value: 0.3 },
    ];
    expect(computeCardDefenseMultiplier(doubleWater, 'water')).toBeCloseTo(0.4, 6);

    // 不同類相乘：水抗 30%（0.70）× 惡魔抗 30%（0.70）× 大型抗 25%（0.75）= 0.3675x
    const mixed: CardDefenseModifier[] = [
      { kind: 'elementResist', target: 'water', value: 0.3 },
      { kind: 'raceResist', target: 'demon', value: 0.3 },
      { kind: 'sizeResist', target: 'large', value: 0.25 },
    ];
    expect(
      computeCardDefenseMultiplier(mixed, { element: 'water', race: 'demon', size: 'large' }),
    ).toBeCloseTo(0.3675, 6);
  });

  it('支援負抗性（易傷）與抗性超過 100% 時承受倍率夾於 0', () => {
    const devilingLike: CardDefenseModifier[] = [
      { kind: 'elementResist', target: 'neutral', value: 0.5 },
      { kind: 'elementResist', target: 'fire', value: -0.5 },
    ];
    expect(computeCardDefenseMultiplier(devilingLike, 'neutral')).toBeCloseTo(0.5, 6);
    expect(computeCardDefenseMultiplier(devilingLike, 'fire')).toBeCloseTo(1.5, 6);
    expect(computeCardDefenseReduction(devilingLike, 'fire')).toBeCloseTo(-0.5, 6);

    const overCap: CardDefenseModifier[] = [
      { kind: 'elementResist', target: 'wind', value: 0.75 },
      { kind: 'elementResist', target: 'wind', value: 0.5 },
    ];
    expect(computeCardDefenseMultiplier(overCap, 'wind')).toBe(0);
    expect(computeCardDefenseReduction(overCap, 'wind')).toBe(1);
  });
});

describe('collectExpandedCardModifiers 擴充卡片收集與開關隔離', () => {
  const sampleCatalog: Readonly<Record<number, ExpandedCardDefinition>> = {
    99001: {
      id: 99001,
      name: 'Sample Race Card',
      monster: 'sample_race',
      compound: 'weapon',
      tier: 2,
      bonuses: [],
      expanded: true,
      source: 'unit test fixture',
      attackModifiers: [{ kind: 'race', target: 'demihuman', value: 0.2 }],
    },
    99002: {
      id: 99002,
      name: 'Sample Resist Card',
      monster: 'sample_resist',
      compound: 'garment',
      tier: 2,
      bonuses: [],
      expanded: true,
      source: 'unit test fixture',
      defenseModifiers: [{ kind: 'elementResist', target: 'fire', value: 0.3 }],
    },
  };

  it('擴充模式開啟時依插槽重複張數收集詞綴，關閉時回傳空清單', () => {
    const enabled = collectExpandedCardModifiers([99001, 99001, 99002, null, 4001], sampleCatalog, true);
    expect(enabled.attackModifiers).toHaveLength(2);
    expect(enabled.defenseModifiers).toHaveLength(1);
    expect(computeCardAttackMultiplier(enabled.attackModifiers, { race: 'demihuman' })).toBeCloseTo(1.4, 6);
    expect(computeCardDefenseMultiplier(enabled.defenseModifiers, 'fire')).toBeCloseTo(0.7, 6);

    const disabled = collectExpandedCardModifiers([99001, 99002], sampleCatalog, false);
    expect(disabled.attackModifiers).toEqual([]);
    expect(disabled.defenseModifiers).toEqual([]);
  });

  it('收集擴充卡片對怪異常狀態施加詞綴（支援多槽累加，非擴充模式回傳空陣列）', () => {
    const statusCatalog: Record<number, ExpandedCardDefinition> = {
      99010: {
        id: 99010,
        name: 'Sample Sleep Card',
        monster: 'sample_sleep',
        compound: 'weapon',
        tier: 2,
        bonuses: [],
        expanded: true,
        source: 'unit test fixture',
        statusInflicts: [{ statusId: 'sleep', chance: 0.05 }],
      },
      99011: {
        id: 99011,
        name: 'Sample Silence Card',
        monster: 'sample_silence',
        compound: 'weapon',
        tier: 2,
        bonuses: [],
        expanded: true,
        source: 'unit test fixture',
        statusInflicts: [{ statusId: 'silence', chance: 0.08 }],
      },
    };
    const enabled = collectExpandedCardStatusInflictors([99010, 99010, 99011, null, 4001], statusCatalog, true);
    expect(enabled).toHaveLength(3);
    expect(enabled.map((e) => e.statusId)).toEqual(['sleep', 'sleep', 'silence']);

    const disabled = collectExpandedCardStatusInflictors([99010, 99011], statusCatalog, false);
    expect(disabled).toEqual([]);
  });

  it('擴充模式開啟時為原作 #4024 浮游生物卡片賦予 5% 睡眠詞綴，關閉時維持空陣列', () => {
    expect(ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS[4024]).toEqual([
      {
        statusId: 'sleep',
        chance: 0.05,
        expanded: true,
        text: '+5% de probabilidad de dormir al golpear',
      },
    ]);
    expect(getOriginalCardExpandedStatusInflicts(4024, true)).toHaveLength(1);
    expect(getOriginalCardExpandedStatusInflicts(4024, false)).toEqual([]);
    expect(getOriginalCardExpandedStatusInflicts(4001, true)).toEqual([]);

    const collected = collectExpandedCardStatusInflictors(
      [4024, 4024, 4001, null],
      EXPANDED_CARD_CATALOG,
      true,
      ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS,
    );
    expect(collected).toHaveLength(2);
    expect(collected.every((entry) => entry.statusId === 'sleep' && entry.chance === 0.05)).toBe(true);

    expect(
      collectExpandedCardStatusInflictors(
        [4024, 4024],
        EXPANDED_CARD_CATALOG,
        false,
        ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS,
      ),
    ).toEqual([]);
  });
});
