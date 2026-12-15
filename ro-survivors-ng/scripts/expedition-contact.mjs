import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sample } from './simulate-expedition.mjs';

// 固定 T40 的普通走位組，避免其他成長規則改變時誤判停步效果。
const baseline = readFileSync(new URL('../../docs/new-system~20261214/T40.jsonl', import.meta.url), 'utf8')
  .trim().split('\n').map(line => JSON.parse(line)).filter(row => row.growthLevel === 70 && !row.focusBoss);
assert.equal(baseline.length, 45);
const [index = 0, shards = 1] = process.argv.slice(2).map(Number);
assert.ok(Number.isInteger(index) && Number.isInteger(shards) && index >= 0 && index < shards);
for (const [i, before] of baseline.entries()) {
  if (i % shards !== index) continue;
  const { job, spec, seed, growthLevel } = before;
  for (const focusBoss of [false, true]) {
    const input = { job, spec, seed, growthLevel, focusBoss };
    const { outcome, elapsedMs, dps, bossTrace, level, kills } = sample({
      ...input, strategy: 'mixed', steer: true, armor: true, tier: 2, difficulty: 'normal', traceBoss: true,
    });
    const result = { ...input, outcome, elapsedMs, dps, level, kills, ...bossTrace };
    if (!focusBoss && !process.argv.includes('--current')) assert.deepEqual(result, before, '一般走位與 T40 不符，請使用 1b2b4a2d 的戰鬥規則。');
    assert.ok(bossTrace?.fight && (outcome === 'victory') === (bossTrace.fight.remaining === 0));
    console.log(JSON.stringify(result));
  }
}
