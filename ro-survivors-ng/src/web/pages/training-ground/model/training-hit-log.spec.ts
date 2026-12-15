import { expect, it } from 'vitest';
import type { BattleEvent } from '@game';
import { TrainingHitLog } from './training-hit-log';

it('依命中時間倒序顯示七乘區，只保留最近三十筆且可清除待處理紀錄', () => {
  const log = new TrainingHitLog();
  const hit = {
    type: 'training_hit', skillId: 'bash', trigger: 'talent', damage: 31, atMs: 42,
    factors: { base: 10, additive: 1.2, independent: 1.06, critical: 1.5, elemental: 2, specialized: 1, mitigation: 0.8 },
  } as const satisfies BattleEvent;
  log.collect([hit, { type: 'heal', amount: 20, x: 0, y: 0 }]);
  const initial = log.sample();
  expect(initial).toEqual([{ at: '0.042', origin: 'training.history.talent', name: 'skill.bash.name',
    factors: '10 × 1.2 × 1.06 × 1.5 × 2 × 1 × 0.8', damage: 31 }]);
  expect(log.sample()).toBe(initial);
  log.collect(Array.from({ length: 40 }, (_, atMs) => ({ ...hit, atMs: atMs + 1000 })));
  const rows = log.sample();
  expect(rows).toHaveLength(30);
  expect(rows[0]?.at).toBe('1.039');
  expect(rows[29]?.at).toBe('1.010');
  log.collect([hit]);
  log.collect([{ ...hit, sources: { mastery: 0.05, refine: 1.2 } }]);
  expect(log.sample()[0]?.sources?.map(source => source.value)).toEqual(['+5%', '×1.2']);
  log.clear();
  expect(log.sample()).toEqual([]);
});
