import { expect, it } from 'vitest';

import { bossAtomQueueSchema } from './boss-atom-queue';
import { encodeFieldTask, upgradeFieldTask } from './legacy-field';

const task = { at: 400, handle: 3 };
const warning = { ...task, type: 'impact', warningId: 7, pose: false, multiplier: 0, windupMs: 8000,
  fx: 'eggPoison', area: { kind: 'circle', x: 50, y: 40, radius: 130 } };

it('蛛網與蛛卵可無損寫回版本 1，已取消的監看保留原本時間', () => {
  const old = [
    { ...task, type: 'field', job: { kind: 'sacWatch', warningId: 8, eggId: 12, endsAt: 900, canceled: true } },
    { ...warning, fieldCue: { kind: 'sac', eggId: 11 } },
    { ...warning, warningId: 9, fx: 'quiet', area: { ...warning.area, radius: 80 }, fieldCue: { kind: 'web' } },
  ];
  const queue = bossAtomQueueSchema.parse(old.map(upgradeFieldTask));
  expect(queue).toMatchObject([
    { type: 'watchUnit', unitId: 12, stepMs: 20, canceled: true, endsAt: 900 },
    { hatch: { egg: 11, minionId: 'argiope_spawn', count: 2 }, multiplier: 1.8 },
    { zone: { style: 'web', durationMs: 4000, slow: 0.35 } },
  ]);
  expect(JSON.parse(JSON.stringify(queue.map(encodeFieldTask)))).toEqual(old);
  const custom = bossAtomQueueSchema.parse([
    { ...queue[0], stepMs: 40 }, { ...queue[1], multiplier: 2.1 },
    { ...queue[2], zone: { style: 'web', durationMs: 9000, radius: 80, slow: 0.35 } },
  ]);
  expect(custom.map(encodeFieldTask)).toEqual(custom);
});

it('讀取舊版連擊、擊退、中毒與螺旋落物時保留進度和招式來源', () => {
  const jobs = [
    { kind: 'bite', angle: 1.2, first: false }, { kind: 'push', elapsed: 120, angle: 0.7 },
    { kind: 'poisonTick' }, { kind: 'shamanDraw', index: 8, point: { x: 10, y: 30 } },
  ];
  const queue = bossAtomQueueSchema.parse(jobs.map((job) =>
    upgradeFieldTask({ ...task, type: 'field', job, skillKey: 'test' })));
  expect(queue).toMatchObject([
    { type: 'fixedCone', angle: 1.2, onHit: { kind: 'poison' }, impactSound: undefined },
    { type: 'knockback', elapsed: 120, angle: 0.7, push: { distance: 300, durationMs: 320 } },
    { type: 'poisonTick', poison: { intervalMs: 500, multiplier: 0.15 } },
    { type: 'fallingShot', last: true, point: { x: 10, y: 30 }, projectile: { delayMs: 880 } },
  ]);
  for (const entry of queue) expect(entry).toMatchObject({ ...task, skillKey: 'test' });
  for (const job of [{ kind: 'sacWatch' }, { ...jobs[3], index: 9 }, { kind: 'push', elapsed: 19, angle: 0 }]) {
    expect(bossAtomQueueSchema.safeParse([upgradeFieldTask({ ...task, type: 'field', job })]).success).toBe(false);
  }
});
