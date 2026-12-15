import { jobs, sample } from './simulate-expedition.mjs';

// 每個分片獨立執行完整職業組，固定種子不受排程及其他樣本影響。
const [index = 0, shards = 1] = process.argv.slice(2, 4).map(Number);
const focusBoss = process.argv[4] === 'boss';
if (!Number.isInteger(index) || !Number.isInteger(shards) || index < 0 || index >= shards) throw Error('分片範圍無效');
for (const [position, job] of jobs.entries()) {
  if (position % shards !== index) continue;
  for (const seed of [42, 43, 44]) {
    for (const growthLevel of [40, 70, 99]) {
      for (const steer of [false, true]) {
        for (const armor of growthLevel === 70 ? [false, true] : [true]) {
          if (focusBoss && (!steer || growthLevel !== 99)) continue;
          const input = { ...(focusBoss && { focusBoss }), job, spec: 0, strategy: 'mixed', seed, growthLevel, armor, steer, tier: 2, difficulty: 'normal' };
          const { outcome, elapsedMs, kills, dps, level, distance, bossFightMs, basicShare, thresholdMs, firstSkillFiveMs } = sample(input);
          console.log(JSON.stringify({ ...input, outcome, elapsedMs, kills, dps, level, distance, bossFightMs, basicShare, thresholdMs, firstSkillFiveMs }));
        }
      }
    }
  }
}
