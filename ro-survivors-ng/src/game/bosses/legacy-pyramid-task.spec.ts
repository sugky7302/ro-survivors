import { expect, it } from 'vitest';
import { bossAtomQueueSchema, type BossAtomTask } from './boss-atom-queue';
import { captureBossTask, restoreLegacyBossTasks } from './boss-tree-snapshot';

const point = { x: 75, y: 20 };
const circle = { kind: 'circle', ...point, radius: 75 } as const;
const line = { kind: 'line', x: 27.5, y: 20, radius: 95, width: 95, angle: 0 } as const;
const cone = { kind: 'cone', x: 0, y: 0, radius: 235, angle: 0, halfAngle: 0.65 } as const;
const warning = { type: 'warn', at: 500, handle: 9, area: circle, fx: 'quiet', pose: false,
  windupMs: 900, multiplier: 1 } as const;

it.each([
  [circle, { kind: 'shell' }, { clearGuard: true, pointEffect: { fx: 'goldBurst', radius: 75, points: [point] },
    impactShake: { durationMs: 350, magnitude: 7 } }],
  [line, { kind: 'goldTile', point }, { impactSound: { sound: 'ef_coin', volume: 0.5, limit: 3 },
    impactShake: { durationMs: 150, magnitude: 3 } }],
  [cone, { kind: 'mandibles', point, radius: 55 }, { pointEffect: { fx: 'goldBurst', points: [point], radius: 55 } }],
  [circle, { kind: 'native', points: [point], radius: 75 }, { pointEffect: { fx: 'blackBubble', points: [point], radius: 75 } }],
] as const)('版本 1 的 %o 預警和命中可展開演出並原樣存回', (area, pyramidCue, effects) => {
  const saved = [{ ...warning, area, pyramidCue },
    { ...warning, area, pyramidCue, type: 'impact', warningId: 5, at: 1400 }];
  const queue = bossAtomQueueSchema.parse(saved);
  restoreLegacyBossTasks('golden_thief_bug', queue);
  for (const task of queue) {
    expect(task).not.toHaveProperty('pyramidCue');
    expect(task).toMatchObject(effects);
  }
  const before = JSON.stringify(queue);
  expect(queue.map(captureBossTask)).toEqual(saved);
  expect(JSON.stringify(queue)).toBe(before);
});

it('自訂震動與超過三個落點的演出保留共用欄位', () => {
  const tasks: BossAtomTask[] = [
    { ...warning, clearGuard: true, impactShake: { durationMs: 150, magnitude: 1 },
      pointEffect: { fx: 'goldBurst', points: [point], radius: 75 } },
    { ...warning, pointEffect: { fx: 'blackBubble', points: [point, point, point, point], radius: 12 } },
  ];
  const queue = bossAtomQueueSchema.parse(JSON.parse(JSON.stringify(tasks.map(captureBossTask))));
  restoreLegacyBossTasks('kraken', queue);
  expect(queue).toEqual(tasks);
});
