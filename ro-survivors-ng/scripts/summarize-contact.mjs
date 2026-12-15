import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rows = readFileSync(0, 'utf8').trim().split('\n').map(line => JSON.parse(line));
const jobs = { star_gladiator: '拳聖', wizard: '巫師', alchemist: '鍊金術師' };
assert.equal(rows.length, 90);
const groups = [];
for (const [job, label] of Object.entries(jobs)) {
  const all = [];
  for (let spec = 0; spec < 3; spec++) {
    const branch = [];
    for (let seed = 42; seed <= 46; seed++) {
      const pair = [false, true].map(focus => rows.find(r => r.job === job && r.growthLevel === 70 &&
        r.spec === spec && r.seed === seed && r.focusBoss === focus));
      for (const row of pair) {
        assert.ok(row?.fight && row.fight.durationMs > 0, JSON.stringify({ job, spec, seed }));
        assert.ok(['victory', 'death', 'timeout'].includes(row.outcome));
        assert.equal(row.outcome === 'victory', row.fight.remaining === 0);
        assert.equal(row.fight.damage + row.fight.remaining, row.fight.maxHp);
      }
      branch.push(pair);
    }
    all.push(...branch);
    if (job === 'star_gladiator') groups.push([label + (spec + 1), branch]);
  }
  groups.push([label, all]);
}

console.log('| 職業 | 勝／死／逾時 | 王 DPS | 每秒失血 | 平均交戰秒數 | 每秒命中 | 距離超過 130 | 空窗 | 平均剩血 | 轉勝／轉敗 |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const [label, group] of groups) {
  const metrics = [0, 1].map(i => {
    const runs = group.map(pair => pair[i]);
    const count = outcome => runs.filter(r => r.outcome === outcome).length;
    const sum = field => runs.reduce((total, r) => total + r.fight[field], 0);
    const seconds = sum('durationMs') / 1000;
    const percent = field => (sum(field) / seconds / 10).toFixed(1) + '%';
    // 用整組交戰時間加權，避免短時間陣亡的單局支配每秒失血。
    const lost = runs.flatMap(r => r.fight.received).reduce((total, hit) => total + hit.lost, 0);
    return [['victory', 'death', 'timeout'].map(count).join('/'), Math.round(sum('damage') / seconds),
      (lost / seconds).toFixed(1), (seconds / runs.length).toFixed(1), (sum('hits') / seconds).toFixed(2), percent('farMs'), percent('idleMs'),
      (100 * sum('remaining') / sum('maxHp')).toFixed(1) + '%'];
  });
  const flips = [1, 0].map(i => group.filter(pair =>
    pair[i].outcome === 'victory' && pair[1 - i].outcome !== 'victory').length);
  const cells = metrics[0].map((value, i) => value + ' → ' + metrics[1][i]);
  console.log('| ' + [label, ...cells, flips.join('/')].join(' | ') + ' |');
}
