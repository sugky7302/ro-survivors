import { describe, expect, it } from 'vitest';

import { initialStats } from '../../characters/character-growth.rules';
import { createCharacter } from '../../characters/character.rules';
import { getCardSlotCount } from '../equipment.rules';
import { ForgeQuality } from '../forge.constants';
import { readForgeState, rollForgePilot } from '../forge.rules';
import {
  blacksmithUpgradeDraft, dismantleBlacksmithGear, dismantleShardPool, performBlacksmithUpgrade,
} from './blacksmith-upgrade.rules';
import {
  craftForgeOre, settleForgeAffix, getBlacksmithRefinePreview, isRefinableGear, performLocalRefine,
} from './blacksmith.rules';
import { listGearEffects } from '../gear-effects.catalog';
import { getGearStatEffects } from '../gear-effects.rules';
import { computeRefinedBaseStats } from '../refine.rules';
import { normalizeAccountStash, type GearInstance } from '../../inventory/account-stash';

/** 建立可在測試庫存穿戴武器與盾牌的角色。 */
function makeChar() {
  return createCharacter(
    {
      name: 'Smithy',
      slot: 0,
      job: 'swordsman',
      look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
      stats: initialStats(),
    },
    { id: 'c1', createdAt: 1000, characters: [] },
  );
}

describe('widgets/blacksmith 精煉純規則', () => {
  it('排除不可精煉的部位，報價判斷礦石與卡普拉點數', () => {
    const gear = { uid: 'w', itemId: 1104, refine: 4, cards: [] };
    expect(isRefinableGear({ uid: 's', itemId: 1101, cards: [] }, 'c1')).toBe(false);
    expect(isRefinableGear({ uid: 'a', itemId: 2629, cards: [] }, 'c1')).toBe(false);
    expect(isRefinableGear(gear, 'c1')).toBe(true);
    const stash = normalizeAccountStash({ kafra: 13 });
    expect(getBlacksmithRefinePreview(gear, stash)).toMatchObject({
      maxLevel: 15, nextLevel: 5, successRate: 90, kafra: 14, ore: 1011, oreCount: 1, canRefine: false,
    });
    expect(getBlacksmithRefinePreview(gear, { ...stash, kafra: 14 })?.canRefine).toBe(false);
    expect(getBlacksmithRefinePreview(gear, { ...stash, kafra: 14, materials: { 1011: 1 } })?.canRefine).toBe(true);
  });

  it.each([2357, 2104, 2502, 2404, 2207])('防具 %i 從 +1 至 +15 的預覽與實際扣款只使用鋁', itemId => {
    const character = makeChar();
    const gear = { uid: 'armor', itemId, refine: 0, cards: [] };
    const others = { 1010: 30, 1011: 30, 984: 30, 7619: 30, 7620: 30 };
    const empty = normalizeAccountStash({ inventory: [gear], materials: others, kafra: 5000 });
    expect(performLocalRefine(character, empty, gear.uid).stash).toBe(empty);
    let stash = normalizeAccountStash({ inventory: [gear], materials: { ...others, 985: 25 }, kafra: 5000 });
    const counts = [1, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 2, 2, 3, 4];
    for (const [index, count] of counts.entries()) {
      const owned = stash.materials[985]!;
      const preview = getBlacksmithRefinePreview(stash.inventory[0]!, stash)!;
      expect(preview).toMatchObject({ nextLevel: index + 1, ore: 985, oreCount: count, oreOwned: owned, canRefine: true });
      const result = performLocalRefine(character, stash, gear.uid, [], () => 0);
      expect(result).toMatchObject({ attempted: true, success: true, newRefine: index + 1 });
      expect(result.stash.kafra).toBe(stash.kafra - preview.kafra);
      expect(result.stash.materials).toEqual({ ...others, ...(owned > count && { 985: owned - count }) });
      stash = result.stash;
    }
    expect(stash.materials).toEqual(others);
  });

  it('防具失敗消耗鋁，缺少鋁時不以強化武器金屬或濃縮鋁替代', () => {
    const character = makeChar();
    const gear = { uid: 'coat', itemId: 2357, refine: 6, cards: [] };
    const stash = normalizeAccountStash({
      inventory: [gear], kafra: 5000, materials: { 985: 3, 1011: 5, 7619: 5 },
    });
    const result = performLocalRefine(character, stash, gear.uid, [], () => 0.99);
    expect(result).toMatchObject({ attempted: true, success: false, newRefine: 6 });
    expect(result.stash.materials).toEqual({ 985: 1, 1011: 5, 7619: 5 });
    expect(getBlacksmithRefinePreview(result.stash.inventory[0]!, result.stash)).toMatchObject({
      ore: 985, oreOwned: 1, oreCount: 2, canRefine: false, failures: 1,
    });
    expect(performLocalRefine(character, result.stash, gear.uid).stash).toBe(result.stash);
  });

  it('武器仍按目標等級選擇兩級強化武器金屬、神之金屬和濃縮神之金屬', () => {
    const stash = normalizeAccountStash({});
    const ores = Array.from({ length: 15 }, (_, refine) =>
      getBlacksmithRefinePreview({ uid: 'sword', itemId: 1104, cards: [], refine }, stash)?.ore);
    expect(ores).toEqual([1010, 1010, 1010, 1010, 1011, 1011, 1011, 984, 984, 984, 7620, 7620, 7620, 7620, 7620]);
  });

  it('一般裝備沿用方案 C。失敗保留穿戴與插卡，成功只提升基礎攻擊', () => {
    const char = { ...makeChar(), equipped: { weapon: 'w1' } };
    const gear = { uid: 'w1', itemId: 1104, refine: 4, quality: 2, cards: [4001], affixes: [{ stat: 'str', value: 10 }] };
    let stash = normalizeAccountStash({ inventory: [gear], materials: { 1011: 10, 984: 10, 7620: 20 }, kafra: 5000 });
    const effects = getGearStatEffects(gear);
    const failed = performLocalRefine(char, stash, gear.uid, [], () => 0.99);
    expect(failed).toMatchObject({ attempted: true, success: false, destroyed: false, character: char });
    expect(failed.stash.inventory[0]).toMatchObject({ ...gear, refinement: { version: 1, legacyAffixLevel: 4, failures: 1 } });
    expect(getGearStatEffects(failed.stash.inventory[0]!)).toEqual(effects);
    expect(getBlacksmithRefinePreview(failed.stash.inventory[0]!, failed.stash)?.successRate).toBe(100);
    stash = failed.stash;

    for (let level = 5; level <= 15; level++) {
      const result = performLocalRefine(char, stash, gear.uid, [], () => 0);
      const upgraded = result.stash.inventory[0]!;
      expect(result).toMatchObject({ attempted: true, success: true, newRefine: level });
      expect(upgraded).toMatchObject({ ...gear, refine: level });
      expect(getGearStatEffects(upgraded)).toEqual(effects);
      expect(computeRefinedBaseStats(upgraded).atk).toBeGreaterThanOrEqual(computeRefinedBaseStats(stash.inventory[0]!).atk);
      const used = result.stash.materials;
      expect(Object.values(used).reduce((a, b) => a + b, 0)).toBeLessThan(Object.values(stash.materials).reduce((a, b) => a + b, 0));
      stash = result.stash;
    }
    expect(performLocalRefine(char, stash, gear.uid, [], () => 0).stash).toBe(stash);
  });

  it('精煉成敗都扣礦石，缺礦石時不執行', () => {
    const char = makeChar();
    const gear = { uid: 'w', itemId: 1104, refine: 7, cards: [] };
    const none = normalizeAccountStash({ inventory: [gear], kafra: 5000 });
    expect(performLocalRefine(char, none, gear.uid, [], () => 0).stash).toBe(none);
    const stash = normalizeAccountStash({ inventory: [gear], materials: { 984: 2 }, kafra: 5000 });
    const failed = performLocalRefine(char, stash, gear.uid, [], () => 0.99);
    expect(failed).toMatchObject({ attempted: true, success: false });
    expect(failed.stash.materials).toEqual({ 984: 1 });
  });
});

describe('方案 C 鐵匠結算', () => {
  it('遺物 +15 的第八次嘗試必定成功，並保留原有詞綴與鑲嵌', () => {
    const gear = {
      uid: 'shield', itemId: 2104, refine: 14, quality: ForgeQuality.Artifact,
      cards: [4001], jewels: ['red:1'],
      forge: {
        version: 1, startQuality: ForgeQuality.Common, failures: 0,
        rolls: ['str', 'agi', 'int', 'dex'].map((stat) => ({ stat, tierRoll: 0.9, valueRoll: 0.4 })),
      },
    };
    const char = { ...makeChar(), equipped: { shield: gear.uid } };
    let stash = normalizeAccountStash({ inventory: [gear], materials: { 985: 40 }, kafra: 5000 });
    const poor = { ...stash, kafra: 499 };
    expect(performLocalRefine(char, poor, gear.uid, [], () => 0).stash).toBe(poor);
    for (let attempt = 0; attempt < 7; attempt++) {
      expect(getBlacksmithRefinePreview(stash.inventory[0]!, stash)?.successRate).toBe(30 + attempt * 10);
      const result = performLocalRefine(char, stash, gear.uid, [], () => 0.99);
      expect(result).toMatchObject({ attempted: true, success: false, destroyed: false, character: char });
      expect(result.stash.inventory[0]).toMatchObject({ refine: 14, cards: gear.cards, jewels: gear.jewels });
      expect(readForgeState(result.stash.inventory[0]!)?.failures).toBe(attempt + 1);
      expect(result.stash.materials[985]).toBe(40 - (attempt + 1) * 4);
      expect(result.stash.kafra).toBe(5000 - (attempt + 1) * 500);
      stash = result.stash;
    }
    const promoted = performLocalRefine(char, stash, gear.uid, [], () => 0.99);
    expect(promoted).toMatchObject({ success: true, newRefine: 15 });
    const reopened = normalizeAccountStash(JSON.parse(JSON.stringify(promoted.stash)));
    const preview = getBlacksmithRefinePreview(reopened.inventory[0]!, reopened)!;
    expect(preview.forge?.state).toMatchObject({ failures: 0, rolls: gear.forge.rolls });
    expect(preview.forge?.state.pending).toBeUndefined();
    expect(reopened.inventory[0]).toMatchObject({ cards: gear.cards, jewels: gear.jewels, quality: ForgeQuality.Artifact });
    expect(reopened.kafra).toBe(1000);
    expect(reopened.materials).toEqual({ 985: 8 });
    expect(settleForgeAffix(reopened, gear.uid, 15, 1)).toBeUndefined();
  });

  it('以三枚同種一般礦與 50 卡普拉點數 合成濃縮礦', () => {
    const stash = normalizeAccountStash({ materials: { 985: 3, 984: 3 }, kafra: 50 });
    const result = craftForgeOre(stash, 7619)!;
    expect(result.materials).toEqual({ 7619: 1, 984: 3 });
    expect(result.kafra).toBe(0);
    expect(craftForgeOre(result, 7620)).toBeUndefined();
  });
});

describe('鐵匠升階和分解', () => {
  it('史詩升傳說時選齊詞綴和效果才扣費，並使用當前倉庫驗證重送', () => {
    const character = makeChar();
    const item = { uid: 'epic', itemId: 1104, quality: ForgeQuality.Epic, tier: 1 as const, refine: 7,
      cards: [4001], jewels: ['red'], affixes: [{ stat: 'str', value: 3, tier: 1 }] };
    const stash = normalizeAccountStash({ inventory: [item], forgeDust: 5, kafra: 200 });
    const plan = blacksmithUpgradeDraft(item, character.id, [])!;
    expect(plan).toMatchObject({ quality: ForgeQuality.Legendary, dust: 5, kafra: 200 });
    expect(blacksmithUpgradeDraft(item, character.id, [])?.effects).toEqual(plan.effects);
    expect(plan.effects[0]?.options).toHaveLength(3);
    expect(new Set(plan.effects[0]?.options).size).toBe(3);
    expect(performBlacksmithUpgrade(stash, character, [], item.uid, plan.quality, {})).toBeUndefined();
    const choices = Object.fromEntries([...plan.affixes, ...plan.effects].map(({ id }) => [id, 0]));
    const result = performBlacksmithUpgrade(stash, character, [], item.uid, plan.quality, choices)!;
    expect(result).toMatchObject({ forgeDust: 0, kafra: 0 });
    const gear = result.inventory[0]!;
    expect(gear).toMatchObject({ quality: ForgeQuality.Legendary, refine: 7, cards: item.cards, jewels: item.jewels,
      gearEffects: [plan.effects[0]?.options[0]], qualityUpgrade: { version: 1, fixedCount: 3, randomCount: 3 } });
    expect(getCardSlotCount(gear.itemId, gear.quality, gear)).toBe(getCardSlotCount(item.itemId, item.quality));
    const str = gear.affixes?.find((affix) => (affix as { stat: string }).stat === 'str');
    expect(str).toMatchObject({ tier: 2 });
    expect(stash).toMatchObject({ forgeDust: 5, kafra: 200, inventory: [item] });
    expect(performBlacksmithUpgrade(result, character, [], item.uid, plan.quality, choices)).toBeUndefined();
    expect(performBlacksmithUpgrade({ ...stash, kafra: 199 }, character, [], item.uid, plan.quality, choices)).toBeUndefined();
  });

  it('遺物保留已有效果與所有舊詞綴，並保留超出上限的原值', () => {
    const character = makeChar();
    const gear = rollForgePilot({ uid: 'forge', itemId: 2104, quality: ForgeQuality.Legendary, cards: [] }, () => 0.2, true)!;
    const boosted = { ...gear, affixes: [...gear.affixes, { stat: 'hp' as const, value: 1000, tier: 5 }],
      gearEffects: [listGearEffects('minor')[0]!.id] };
    const stash = normalizeAccountStash({ inventory: [boosted], forgeDust: 6, kafra: 240 });
    const draft = blacksmithUpgradeDraft(boosted, character.id, [])!;
    expect(draft.effects.map(({ id, options }) => [id, options.length])).toEqual([['gameplay', 3]]);
    const saved = performBlacksmithUpgrade(stash, character, [], boosted.uid, draft.quality, { gameplay: 1 })!;
    const next = saved.inventory[0]!;
    expect(next.affixes).toContainEqual({ stat: 'hp', value: 1000, tier: 5 });
    expect(next.gearEffects).toEqual([boosted.gearEffects[0], draft.effects[0]?.options[1]]);
    expect(readForgeState(next)).toMatchObject({ tieredAffixes: true, refineQuality: ForgeQuality.Artifact });
    expect(next.affixes?.length).toBeGreaterThanOrEqual(boosted.affixes.length);
    expect(blacksmithUpgradeDraft(next, character.id, [])).toBeUndefined();
  });

  it.each([[ForgeQuality.Epic, 1], [ForgeQuality.Legendary, 2], [ForgeQuality.Artifact, 3]])(
    '分解品質 %i 發放 %i 粉塵並退回卡片，保護或仍有寶石的裝備不分解', (quality, amount) => {
      const character = makeChar();
      const gear = { uid: 'recycle', itemId: 1104, quality, cards: [4001] };
      /** 固定材料及餘額，隔離裝備狀態對交易的影響。 */
      const make = (stock: GearInstance) => normalizeAccountStash({ inventory: [stock], forgeDust: 8, kafra: 7 });
      const stash = make(gear);
      expect(dismantleBlacksmithGear(stash, { ...character, equipped: { weapon: gear.uid } }, [], gear.uid)).toBeUndefined();
      const protectedGear = { ...gear, safe: true, jewels: ['red'] };
      expect(dismantleBlacksmithGear(make(protectedGear), character, [], gear.uid)).toBeUndefined();
      expect(dismantleBlacksmithGear(make({ ...protectedGear, safe: false }), character, [], gear.uid)).toBeUndefined();
      const recycled = dismantleBlacksmithGear(stash, character, [], gear.uid)!;
      expect(recycled).toMatchObject({ inventory: [], cards: { 4001: 1 }, kafra: 7, forgeDust: 8 + amount });
      expect(dismantleBlacksmithGear(recycled, character, [], gear.uid)).toBeUndefined();
    },
  );

  it('有詞綴的裝備分解時隨機取得 1 個對應詞綴碎片', () => {
    const character = makeChar();
    const gear = { uid: 'shard', itemId: 1104, quality: ForgeQuality.Common, cards: [],
      affixes: [{ stat: 'str', value: 3, tier: 1 }, { stat: 'agi', value: 2, tier: 1 }, { stat: 'hp', value: 9, tier: 1 }] };
    const stash = normalizeAccountStash({ inventory: [gear], affixShards: { agi: 2 } });
    expect(dismantleShardPool(gear as GearInstance)).toEqual(['str', 'agi']);
    expect(dismantleBlacksmithGear(stash, character, [], gear.uid, () => 0)!.affixShards).toEqual({ str: 1, agi: 2 });
    const next = dismantleBlacksmithGear(stash, character, [], gear.uid, () => 0.99)!;
    expect(next).toMatchObject({ inventory: [], affixShards: { agi: 3 } });
    const plain = normalizeAccountStash({ inventory: [{ uid: 'p', itemId: 1104, quality: ForgeQuality.Common, cards: [] }] });
    expect(dismantleBlacksmithGear(plain, character, [], 'p')).toBeUndefined();
  });
});
