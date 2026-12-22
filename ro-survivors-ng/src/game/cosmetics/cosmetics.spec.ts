import { describe, expect, it } from 'vitest';
import dyeData from './data/tower-dyes.data.json';
import dyeSchema from './tower-dyes.schema';

import { TOWER_DYE_REWARDS, nextTowerDyeReward,
  COSMETIC_CATALOG, applyCosmeticAppearance, cosmeticDefinition, festivalCosmeticIds, grantCosmetics,
  nextTowerCosmetic, parseCosmeticCollection, unlockKillCosmetics, unlockLootCosmetics, wearCosmetic, wornCosmetics,
} from './index';
import type { CosmeticCollection, CosmeticDefinition } from './index';

const empty: CosmeticCollection = { owned: [], worn: {} };

describe('外觀收藏規則', () => {
  it('還原外觀時只使用已持有且符合部位的外觀，保留頭飾隱藏值', () => {
    const saved = { owned: [2270], worn: { mage: { head_top: 2270, head_mid: 0, head_low: 2270, shield: 99999 } } };
    const collection = parseCosmeticCollection(JSON.parse(JSON.stringify(saved)));
    expect(wornCosmetics(collection, 'mage')).toEqual({ head_mid: 0, head_low: 2270 });
    expect(wornCosmetics(collection, 'other')).toEqual({});
  });

  it('拒絕重複編號、重複名稱或與頭目獎勵衝突的塔樓染色', () => {
    expect(dyeSchema.safeParse(dyeData).success).toBe(true);
    for (const override of [{ dyeId: 33 }, { name: 'Black Guard' }, { dyeId: 31 }, { name: 'Shadow' }]) {
      const extra = { dyeId: 100, name: 'test', floor: 70, ...override };
      expect(dyeSchema.safeParse({ ...dyeData, rewards: [...dyeData.rewards, extra] }).success).toBe(false);
    }
  });

  it('完整收錄 253 項外觀與 22 項首領擊殺獎勵', () => {
    expect(COSMETIC_CATALOG).toHaveLength(253);
    expect(new Set(COSMETIC_CATALOG.map(({ id }) => id)).size).toBe(253);
    expect(COSMETIC_CATALOG.filter(({ kills }) => kills)).toHaveLength(22);
    expect(cosmeticDefinition(2270)).toMatchObject({ slot: 'head_low', ball: 0 });
  });

  it('合併首領群組計數，在 200 次時解鎖，並依掉落表解鎖', () => {
    expect(unlockKillCosmetics(empty, { tarou_bite: 100, tarou_plague: 99 })).toBe(empty);
    const unlocked = unlockKillCosmetics(empty, { tarou_bite: 100, tarou_plague: 99, tarou_burrow: 1 });
    expect(unlocked.owned).toEqual([19999]);
    expect(unlockLootCosmetics(unlocked, [1104, 1104, 2270, 0]).owned).toEqual([19999, 1104]);
    expect(unlockLootCosmetics(empty, [1252, 1803]).owned).toEqual([1252, 1803]);
  });

  it('依節慶球列出獎勵，並優先選取較低樓層的未取得獎勵', () => {
    expect(festivalCosmeticIds(0)).toContain(2270);
    expect(festivalCosmeticIds(1)).not.toContain(2270);
    expect(nextTowerCosmetic(empty, 100)).toBeUndefined();
    const tower: readonly CosmeticDefinition[] = [
      { id: 2, slot: 'head_mid', tower: 2, nameKey: 'equipment.2.wardrobeName' },
      { id: 1, slot: 'head_top', tower: 1, nameKey: 'equipment.1.wardrobeName' },
    ];
    expect(nextTowerCosmetic(empty, 2, tower)).toBe(1);
    expect(nextTowerCosmetic({ ...empty, owned: [1] }, 2, tower)).toBe(2);
  });

  it('雙向排除互斥頭飾，且各角色的穿戴狀態獨立', () => {
    const owned = grantCosmetics(empty, [2270, 18655, 5367]);
    const low = wearCosmetic(owned, 'char-1', 'head_low', 2270);
    const mid = wearCosmetic(low, 'char-1', 'head_mid', 18655);
    const covered = wearCosmetic(mid, 'char-1', 'head_top', 5367);
    expect(wornCosmetics(covered, 'char-1')).toEqual({ head_top: 5367 });
    expect(wornCosmetics(covered, 'char-2')).toEqual({});
    expect(wornCosmetics(wearCosmetic(covered, 'char-1', 'head_low', 2270), 'char-1')).toEqual({ head_low: 2270 });
    expect(wearCosmetic(owned, 'char-1', 'head_top', 2270)).toBe(owned);
  });

  it('保留隱藏值 0 並依圖檔是否存在套用外觀', () => {
    const owned = grantCosmetics(empty, [5367]);
    // 未持有 ID 不可套用
    expect(wearCosmetic(empty, 'char-1', 'head_top', 5367)).toBe(empty);
    // 武器與盾牌皆不得使用隱藏值 0
    expect(wearCosmetic(owned, 'char-1', 'weapon', 0)).toBe(owned);
    expect(wearCosmetic(owned, 'char-1', 'shield', 0)).toBe(owned);
    // 頭飾可隱藏（0）並可回復為預設（null）
    const hidden = wearCosmetic(owned, 'char-1', 'head_mid', 0);
    expect(wornCosmetics(hidden, 'char-1')).toEqual({ head_mid: 0 });
    const restored = wearCosmetic(hidden, 'char-1', 'head_mid', null);
    expect(wornCosmetics(restored, 'char-1')).toEqual({});
    const equipment = { headTop: 10, headMid: 20, headLow: 30 };
    expect(applyCosmeticAppearance(equipment, { head_top: 5367 }, () => true)).toEqual({ headTop: 5367 });
    expect(applyCosmeticAppearance(equipment, { head_top: 5367, head_mid: 0 }, () => false))
      .toEqual({ headTop: 10, headLow: 30 });
  });
  it('塔染料獎勵依最佳樓層解鎖', () => {
    expect(TOWER_DYE_REWARDS.map(({ floor }) => floor)).toEqual([30, 50, 60]);
    expect(nextTowerDyeReward(29)).toBeUndefined();
    expect(nextTowerDyeReward(30)?.name).toBe('Bronze Sentry');
    expect(nextTowerDyeReward(49, ['Bronze Sentry'])).toBeUndefined();
    expect(nextTowerDyeReward(50, [33])?.name).toBe('Blood Savage');
    expect(nextTowerDyeReward(59, [33, 32])).toBeUndefined();
    expect(nextTowerDyeReward(60, [33, 'Blood Savage'])?.name).toBe('Black Guard');
    expect(nextTowerDyeReward(60, [33, 32, 23])).toBeUndefined();
  });
});
