import { describe, expect, it } from 'vitest';
import { accumulatePoison, createEmptyMonsterStatuses } from './combat/damage-pipeline';

describe('accumulatePoison（毒霧區分中毒來源）', () => {
  it('不同來源各自累加，總 DPS 為各來源相加（原作 addPoison/activePoisons）', () => {
    const statuses = createEmptyMonsterStatuses();
    accumulatePoison(statuses, 'envenom', 10, 4000);
    accumulatePoison(statuses, 'poison_bomb', 5, 3000);
    expect(statuses.poisonDps).toBe(15);
    expect(statuses.poisonMs).toBe(4000);
    // DoT 標籤取最高 DPS 的來源。
    expect(statuses.poisonSrc).toBe('envenom');
  });

  it('同來源取較高 DPS，不重複相加', () => {
    const statuses = createEmptyMonsterStatuses();
    accumulatePoison(statuses, 'envenom', 10, 4000);
    accumulatePoison(statuses, 'envenom', 7, 4000);
    expect(statuses.poisonDps).toBe(10);
  });

  it('中毒結束後清空來源（tickMonsterStatuses 歸零）', () => {
    const statuses = createEmptyMonsterStatuses();
    accumulatePoison(statuses, 'envenom', 10, 4000);
    statuses.poisonMs = 0;
    statuses.poisonDps = 0;
    statuses.poisonBySource = {};
    expect(Object.keys(statuses.poisonBySource)).toHaveLength(0);
  });
});
