import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { jobs } from './simulate-expedition.mjs';

const names = JSON.parse(readFileSync(new URL('../public/locales/zh-tw/job.json', import.meta.url), 'utf8'));
const samples = readFileSync(0, 'utf8').trim().split('\n').map(line => JSON.parse(line));
const unique = new Set();
const rows = samples.filter(r => !r.focusBoss);
const focus = samples.filter(r => r.focusBoss);
for (const r of samples) {
  assert.ok(jobs.includes(r.job) && [42, 43, 44].includes(r.seed) && [40, 70, 99].includes(r.growthLevel));
  assert.ok(r.tier === 2 && r.spec === 0 && r.strategy === 'mixed' && r.difficulty === 'normal');
  assert.ok(typeof r.steer === 'boolean' && typeof r.armor === 'boolean' && (r.armor || r.growthLevel === 70));
  assert.ok(['death', 'timeout', 'victory'].includes(r.outcome), '拒絕入場須另查，不能算作死亡');
  assert.ok(Number.isFinite(r.dps) && r.elapsedMs > 0 && (!r.steer || r.distance > 0));
  if (r.focusBoss) assert.ok(r.focusBoss === true && r.steer && r.growthLevel === 99);
  unique.add([r.job, r.seed, r.growthLevel, r.armor, r.steer, !!r.focusBoss].join('/'));
}
assert.equal(unique.size, jobs.length * 3 * 9);
assert.equal(samples.length, unique.size);

/** 計算指定欄位的逐場算術平均，避免長局權重較高。 */
function mean(group, field) {
  return group.reduce((sum, row) => sum + row[field], 0) / group.length;
}

/** 依照同職業、同種子、同等級及同裝備尋找站樁對照。 */
function control(row) {
  return rows.find(r => !r.steer && r.job === row.job && r.seed === row.seed &&
    r.growthLevel === row.growthLevel && r.armor === row.armor);
}

/** 分開計算抵達首領時段、擊殺和整局結算，避免把逾時當成通關。 */
function results(group) {
  const counts = ['victory', 'death', 'timeout'].map(key => group.filter(r => r.outcome === key).length);
  return [group.filter(r => r.elapsedMs >= 810000).length, ...counts,
    (mean(group, 'elapsedMs') / 1000).toFixed(1), mean(group, 'level').toFixed(1), Math.round(mean(group, 'dps'))];
}

console.log('| 等級 | 防具 | 操作 | 撐到 810 秒 | 勝 | 死亡 | 逾時 | 平均秒數 | 局內等級 | DPS |');
console.log('| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const level of [40, 70, 99]) {
  for (const armor of level === 70 ? [false, true] : [true]) {
    for (const steer of [false, true]) {
      const group = rows.filter(r => r.growthLevel === level && r.armor === armor && r.steer === steer);
      console.log('| ' + [level, armor ? '有' : '無', steer ? '走位' : '站樁', ...results(group)].join(' | ') + ' |');
    }
  }
}
console.log('| ' + [99, '有', '見首領停步', ...results(focus)].join(' | ') + ' |');
console.log('\n## 各職業成長曲線\n');
console.log('每格依序為站樁勝場／走位勝場／走位平均 DPS。每種操作各三場，均穿二階防具。停步欄為 Lv.99 看見首領後接近停步的勝場。最後一欄是 Lv.70 走位組穿上四件防具後的勝場變化。\n');
console.log('| 職業 | Lv.40 | Lv.70 | Lv.99 | 停步 | 防具增減勝場 |');
console.log('| --- | ---: | ---: | ---: | ---: | ---: |');
for (const job of jobs) {
  const group = rows.filter(r => r.job === job && r.steer);
  const columns = [40, 70, 99].map(level => {
    const moving = group.filter(r => r.growthLevel === level && r.armor);
    const stats = results(moving);
    return [results(moving.map(control))[1], stats[1], stats.at(-1)].join(' / ');
  });
  const delta = results(group.filter(r => r.armor && r.growthLevel === 70))[1] - results(group.filter(r => !r.armor))[1];
  const key = job === 'soul_linker' ? 'soulLinker' : job === 'star_gladiator' ? 'starGladiator' : job;
  console.log('| ' + [names[key].name, ...columns, results(focus.filter(r => r.job === job))[1], delta].join(' | ') + ' |');
}
