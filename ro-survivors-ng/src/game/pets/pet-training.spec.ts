import { describe, expect, it } from 'vitest';
import settingsData from './data/pet-training-settings.data.json';
import settingsSchema from './pet-training-settings.schema';

import { PET_CATALOG, grantPet, settlePetRun } from './pet.rules';
import { parsePetCollection } from './pet-collection.rules';
import { changePetTraining, EMPTY_PET_TRAINING, petFetchStats, petFollowPosition, petSignature, petTrainingRefund, readPetTraining } from './pet-training.rules';

describe('帳號共用的寵物訓練', () => {
  it('拒絕缺階的費用表與會讓滿級休息時間變成負值的設定', () => {
    const { settings } = settingsData;
    expect(settingsSchema.safeParse(settingsData).success).toBe(true);
    for (const invalid of [
      { signatureCosts: [250] },
      { costs: { ...settings.costs, paws: [200, 350] } },
      { pickup: { ...settings.pickup, restReductionMs: 1000 } },
    ]) {
      expect(settingsSchema.safeParse({ ...settingsData, settings: { ...settings, ...invalid } }).success).toBe(false);
    }
  });

  it('舊存檔為零階，匯入會限制等級及互斥本能', () => {
    expect(parsePetCollection({ pets: {} }).training ?? EMPTY_PET_TRAINING).toEqual({ shared: {}, signatures: {} });
    expect(readPetTraining({
      shared: { gather: 12, leash: 4, paws: -1, crystal: 1, gold: 1, instinct: 1, invalid: 5 },
      signatures: { poring: 6, invalid: 2 },
    })).toEqual({ shared: { gather: 1, leash: 3, crystal: 1, instinct: 1 }, signatures: { poring: 2 } });
    expect(readPetTraining({ shared: { leash: 2 }, signatures: { poring: 2 } })).toEqual(EMPTY_PET_TRAINING);
  });

  it.each([[0, 250, 260, 2000], [1, 300, 312, 1800], [2, 350, 364, 1600], [3, 400, 416, 1400]])(
    '長繩及快爪第 %s 階換算搜尋、速度、休息',
    (rank, radius, speed, rest) => {
      const result = petFetchStats(readPetTraining({ shared: { gather: 1, leash: rank, paws: rank } }));
      expect(result.searchRadius).toBeCloseTo(radius);
      expect(result.speed).toBeCloseTo(speed);
      expect(result.restMs).toBe(rest);
    },
  );

  it('升降級依階扣款，兩種拾取本能互斥，重置總額對得上花費', () => {
    let result = { training: EMPTY_PET_TRAINING, balance: 3000 };
    expect(changePetTraining(result.training, result.balance, { shared: 'leash' }, 1)).toBeUndefined();
    expect(changePetTraining(result.training, 299, { shared: 'gather' }, 1)).toBeUndefined();
    for (const shared of ['gather', 'leash', 'leash', 'paws', 'crystal', 'instinct'] as const) {
      result = changePetTraining(result.training, result.balance, { shared }, 1)!;
    }
    result = changePetTraining(result.training, result.balance, { pet: 'poring' }, 1)!;
    expect(result.balance).toBe(950);
    expect(changePetTraining(result.training, result.balance, { shared: 'gold' }, 1)).toBeUndefined();
    expect(changePetTraining(result.training, result.balance, { shared: 'gather' }, -1)).toBeUndefined();
    expect(changePetTraining(result.training, result.balance, { shared: 'instinct' }, -1)).toBeUndefined();
    expect(petTrainingRefund(result.training) + result.balance).toBe(3000);
    const lowered = changePetTraining(result.training, result.balance, { shared: 'leash' }, -1)!;
    expect(lowered.balance - result.balance).toBe(320);
    expect(petTrainingRefund(lowered.training) + lowered.balance).toBe(3000);
  });

  it('每種寵物皆有專屬技能，三階效果逐級增加且冷卻遞減', () => {
    expect(new Set(PET_CATALOG.map(({ id }) => petSignature(id).name)).size).toBe(PET_CATALOG.length);
    for (const { id } of PET_CATALOG) {
      expect(petSignature(id).rank).toBe(0);
      const base = petSignature(id, { shared: { instinct: 1 }, signatures: {} });
      const top = petSignature(id, { shared: { instinct: 1 }, signatures: { [id]: 2 } });
      expect(top.rank).toBe(3);
      expect(top.value).toBeGreaterThan(base.value);
      expect(base.cooldown - top.cooldown).toBe(4);
    }
  });

  it('培育或結算取得新寵物後保留既有訓練', () => {
    const training = readPetTraining({ shared: { gather: 1, instinct: 1 }, signatures: { poring: 2 } });
    const owned = grantPet({ pets: {}, training }, 'poring', 1000);
    expect(settlePetRun(owned, { carried: 'poring', eggs: [9004], seconds: 25, now: 2000 }).training).toEqual(training);
  });

  it('停靠點距離為 80，且落在角色側後方', () => {
    const point = petFollowPosition(100, 100, 3, 4);
    expect(Math.hypot(point.x - 100, point.y - 100)).toBeCloseTo(80);
    expect((point.x - 100) * 3 + (point.y - 100) * 4).toBeLessThan(0);
    expect(point).toEqual({ x: 20, y: 100 });
  });
});
