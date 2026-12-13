import { describe, expect, it } from 'vitest';

import { GEAR_EFFECTS, getGearEffect, listGearEffects, resolveGearEffects } from './gear-effects.catalog';
import { rollGearEffects } from './gear-effect-roll.rules';

/** 依序回傳固定亂數，讓抽選結果可重現。 */
function seeded(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length]!;
}

describe('裝備效果目錄', () => {
  it('傳說小幅 8 個、遺物改變玩法 6 個', () => {
    expect(listGearEffects('minor')).toHaveLength(8);
    expect(listGearEffects('gameplay')).toHaveLength(6);
    expect(GEAR_EFFECTS).toHaveLength(14);
  });

  it('每個效果都有名稱與說明文案鍵，參數為有限數值', () => {
    for (const effect of GEAR_EFFECTS) {
      expect(effect.name).toMatch(/^equipEffect\.[a-zA-Z0-9]+\.name$/);
      expect(effect.desc).toMatch(/^equipEffect\.[a-zA-Z0-9]+\.desc$/);
      expect(effect.desc.replace('.desc', '.name')).toBe(effect.name);
      expect(Object.keys(effect.params).length).toBeGreaterThan(0);
      for (const value of Object.values(effect.params)) expect(Number.isFinite(value)).toBe(true);
    }
  });

  it('裂空與霜棺的新版資料符合裁決後的數值', () => {
    expect(getGearEffect('skyrend')?.params).toMatchObject({ splitCount: 2, splitAngleDeg: 25, damageFactor: 0.3 });
    expect(getGearEffect('frost_coffin')?.params).toMatchObject({ radius: 100, maxHpFactor: 0.08, bossAttackFactor: 3 });
  });
});

describe('依品質產生效果', () => {
  it('傳說以下沒有裝備效果', () => {
    for (const quality of [-1, 0, 1, 2, 3]) expect(rollGearEffects(quality, seeded([0.5]))).toEqual([]);
  });

  it('傳說拿到 1 個小幅效果', () => {
    const effects = rollGearEffects(4, seeded([0.3]));
    expect(effects).toHaveLength(1);
    expect(getGearEffect(effects[0]!)?.kind).toBe('minor');
  });

  it('遺物拿到 1 個小幅與 1 個改變玩法效果，且不重複', () => {
    const effects = rollGearEffects(5, seeded([0.1, 0.9]));
    expect(effects).toHaveLength(2);
    expect(new Set(effects).size).toBe(2);
    expect(effects.map((id) => getGearEffect(id)?.kind).sort()).toEqual(['gameplay', 'minor']);
  });

  it('同一個亂數序列得到相同結果', () => {
    expect(rollGearEffects(5, seeded([0.42, 0.17]))).toEqual(rollGearEffects(5, seeded([0.42, 0.17])));
  });

  it('已擁有的效果不會再被抽到', () => {
    const first = rollGearEffects(5, seeded([0, 0]));
    const second = rollGearEffects(5, seeded([0, 0]), first);
    expect(second.every((id) => !first.includes(id))).toBe(true);
  });

  it('未知 ID 會被忽略，舊存檔仍可讀取', () => {
    expect(resolveGearEffects(['vigil', 'removed_effect']).map((effect) => effect.id)).toEqual(['vigil']);
    expect(resolveGearEffects(undefined)).toEqual([]);
  });
});
