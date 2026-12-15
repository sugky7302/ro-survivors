import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** 只載入拳聖的一般走位基準，避免把停步場次混入比較。 */
function baseline(task, level) {
  const path = new URL('../../docs/new-system~20261214/' + task + '.jsonl', import.meta.url);
  return readFileSync(path, 'utf8').trim().split('\n').map(line => JSON.parse(line))
    .filter(r => r.job === 'star_gladiator' && r.growthLevel === level && r.focusBoss === false);
}

const rows = readFileSync(0, 'utf8').trim().split('\n').map(line => JSON.parse(line));
assert.equal(rows.length, 60);
const controls = [...baseline('T41', 70), ...baseline('T40', 99)];
assert.equal(controls.length, 30);
const compare = process.argv.includes('--compare-counter');
const previous = compare ? readFileSync(new URL('../../docs/new-system~20261214/T42.jsonl', import.meta.url), 'utf8')
  .trim().split('\n').map(line => JSON.parse(line)) : [];
if (compare) assert.equal(previous.length, 60);
const strategies = compare ? ['T42', 'T43'] : ['一般', '繞行', '繞行＋閃避'];

/** 用相同分支與種子配對，避免平手的總勝場掩蓋個別轉敗。 */
function groupAt(level, spec, movement) {
  const pairs = [];
  for (let seed = 42; seed <= 46; seed++) {
    const same = r => r.job === 'star_gladiator' && r.growthLevel === level && r.spec === spec && r.seed === seed;
    const group = movement ? [previous, rows].map(data =>
      data.find(r => same(r) && r.bossMovement === movement)) : [controls.find(same), ...['orbit', 'dodge'].map(mode =>
      rows.find(r => same(r) && r.bossMovement === mode))];
    for (const row of group) {
      assert.ok(row?.fight?.durationMs > 0, JSON.stringify({ level, spec, seed }));
      const f = row.fight;
      assert.equal(f.damage + f.remaining, f.maxHp);
      assert.ok(['victory', 'death', 'timeout'].includes(row.outcome));
      assert.equal(row.outcome === 'victory', f.remaining === 0);
      assert.equal(!!row.fatal, row.outcome === 'death');
    }
    pairs.push(group);
  }
  return pairs;
}

/** 合併交戰秒數後再計算速率，以免短場次偏重。 */
function report(name, groups) {
  for (const [i, label] of strategies.entries()) {
    const runs = groups.map(g => g[i]);
    const sum = key => runs.reduce((n, r) => n + r.fight[key], 0);
    const seconds = sum('durationMs') / 1000;
    const lost = runs.flatMap(r => r.fight.received).reduce((n, hit) => n + hit.lost, 0);
    const counter = runs.reduce((n, r) => n + (r.fight.skills.counter_kick ?? 0), 0);
    const outcomes = ['victory', 'death', 'timeout'].map(o => runs.filter(r => r.outcome === o).length);
    const flips = i ? [[i, i - 1], [i - 1, i]].map(([win, loss]) => groups.filter(g =>
      g[win].outcome === 'victory' && g[loss].outcome !== 'victory').length).join('/') : '—';
    console.log('| ' + [name, label, outcomes.join('/'), Math.round(sum('damage') / seconds),
      (counter / seconds).toFixed(1), (lost / seconds).toFixed(1), (seconds / runs.length).toFixed(1),
      (sum('idleMs') / seconds / 10).toFixed(1) + '%', (sum('remaining') / sum('maxHp') * 100).toFixed(1) + '%',
      flips].join(' | ') + ' |');
  }
}

console.log('| 等級與分支 | 走位 | 勝／死／逾時 | 王 DPS | 還擊踢 DPS | 每秒失血 | 平均秒數 | 空窗 | 王剩血 | 較前列轉勝／轉敗 |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const level of [70, 99]) {
  if (compare) {
    for (const [movement, label] of [['orbit', '繞行'], ['dodge', '閃避']]) {
      const branches = [0, 1, 2].map(spec => groupAt(level, spec, movement));
      report(level + ' ' + label, branches.flat());
      branches.forEach((branch, i) => report(level + ' ' + label + ' 分支 ' + (i + 1), branch));
    }
    continue;
  }
  const branches = [0, 1, 2].map(spec => groupAt(level, spec));
  report(level, branches.flat());
  branches.forEach((branch, i) => report(level + ' 分支 ' + (i + 1), branch));
}
