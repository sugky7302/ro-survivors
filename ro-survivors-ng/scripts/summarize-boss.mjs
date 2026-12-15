import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

const names = JSON.parse(readFileSync(new URL('../public/locales/zh-tw/job.json', import.meta.url), 'utf8'));
const labels = JSON.parse(readFileSync(new URL('../src/game/bosses/boss-attack-labels.json', import.meta.url), 'utf8'));
const attacks = JSON.parse(readFileSync(new URL('../public/locales/zh-tw/battle.json', import.meta.url), 'utf8')).bossAttack;
const priority = ['star_gladiator', 'wizard', 'alchemist'];
const previous = readFileSync(new URL('../../docs/new-system~20261214/T38.jsonl', import.meta.url), 'utf8')
  .trim().split('\n').map(line => JSON.parse(line)).filter(r => r.steer && r.armor);
const jobs = [...new Set(previous.map(r => r.job))];
const rows = readFileSync(0, 'utf8').trim().split('\n').map(line => JSON.parse(line));

/** 同一局只比較相同操作政策，不將首領停步併入一般走位。 */
function key(row) {
  return [row.job, row.spec, row.seed, row.growthLevel, !!row.focusBoss].join('/');
}
const compare = process.argv.includes('--compare');
const index = new Map(rows.map(r => [key(r), r]));
assert.equal(index.size, 213);
assert.equal(rows.length, index.size);
let matched = 0;
for (const r of previous) {
  const current = index.get(key(r));
  if (!current || (compare && ['star_gladiator', 'alchemist'].includes(r.job))) continue;
  for (const field of ['elapsedMs', 'outcome', 'kills', 'dps', 'level']) assert.equal(current[field], r[field], key(r) + field);
  matched++;
}
assert.equal(matched, compare ? 45 : 69);
for (const r of rows) {
  const deep = priority.includes(r.job);
  assert.ok(jobs.includes(r.job) && [42, 43, 44, ...(deep ? [45, 46] : [])].includes(r.seed));
  assert.ok((deep ? [40, 70, 99] : [99]).includes(r.growthLevel));
  assert.ok((deep ? [0, 1, 2] : [0]).includes(r.spec));
  assert.ok(typeof r.focusBoss === 'boolean' && (!r.focusBoss || (deep && r.growthLevel === 99)));
  assert.equal(!!r.fatal, r.outcome === 'death');
  const f = r.fight;
  if (!f) { assert.equal(r.outcome, 'death'); continue; }
  assert.equal(f.remaining === 0, r.outcome === 'victory');
  assert.equal(f.damage + f.remaining, f.maxHp);
  assert.equal(Object.values(f.skills).reduce((a, b) => a + b, 0), f.damage);
  assert.ok(f.damage <= f.total && f.chaseMs <= f.idleMs && f.idleMs <= f.durationMs);
}

/** 依語系資料顯示職業名稱。 */
function jobName(id) {
  return names[id === 'star_gladiator' ? 'starGladiator' : id === 'soul_linker' ? 'soulLinker' : id].name;
}

/** 統計首領仍存活期間的加權輸出。分母為零時不回報虛構比率。 */
function report(label, group) {
  const fights = group.map(r => r.fight).filter(Boolean);
  const sum = field => fights.reduce((a, b) => a + b[field], 0);
  const ratio = (a, b, factor = 1) => b ? (factor * a / b).toFixed(1) : '—';
  const outcome = ['victory', 'death', 'timeout'].map(o => group.filter(r => r.outcome === o).length).join('/');
  console.log('| ' + [label, outcome, fights.length, ratio(sum('hits'), fights.length), ratio(sum('damage'), sum('hits')),
    ratio(sum('damage'), sum('durationMs'), 1000), ratio(sum('damage'), sum('total'), 100),
    ratio(sum('idleMs'), sum('durationMs'), 100), ratio(sum('chaseMs'), sum('durationMs'), 100),
    ratio(sum('longestMs'), fights.length, 0.001), ratio(sum('remaining'), sum('maxHp'), 100)].join(' | ') + ' |');
}

/** 各表沿用相同單位，職業間比較固定第一分支與種子。 */
function heading(title) {
  console.log('\n## ' + title + '\n');
  console.log('| 組別 | 勝/死/逾時 | 遇王 | 命中 | 每擊 | 王 DPS | 對王 % | 空窗 % | 移動空窗 % | 最長秒 | 剩血 % |');
  console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
}

if (compare) {
  const baseline = readFileSync(new URL('../../docs/new-system~20261214/T39.jsonl', import.meta.url), 'utf8')
    .trim().split('\n').map(line => JSON.parse(line));
  assert.equal(baseline.length, index.size);
  for (const before of baseline) {
    const after = index.get(key(before));
    assert.ok(after);
    if (!['star_gladiator', 'alchemist'].includes(before.job)) assert.deepEqual(after, before);
  }
  console.log('\n## 同種子前後對照\n');
  console.log('| 職業 | 等級 | 勝場 | 王 DPS | 平均剩血 | 轉勝 | 轉敗 |');
  console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: |');
  for (const job of ['star_gladiator', 'alchemist']) {
    for (const level of [40, 70, 99]) {
      for (const stop of level === 99 ? [false, true] : [false]) {
        const before = baseline.filter(r => r.job === job && r.growthLevel === level && r.focusBoss === stop);
        const after = before.map(r => index.get(key(r)));
        const win = r => r.outcome === 'victory';
        const sum = (group, field) => group.reduce((n, r) => n + r.fight[field], 0);
        const pair = measure => [before, after].map(measure).join(' → ');
        console.log('| ' + [jobName(job), level + (stop ? ' 停步' : ''), pair(g => g.filter(win).length),
          pair(g => Math.round(sum(g, 'damage') * 1000 / sum(g, 'durationMs'))),
          pair(g => (100 * sum(g, 'remaining') / sum(g, 'maxHp')).toFixed(1) + '%'),
          after.filter((r, i) => win(r) && !win(before[i])).length,
          after.filter((r, i) => !win(r) && win(before[i])).length].join(' | ') + ' |');
      }
    }
  }
}
heading('三職業成長及接近首領對照');
for (const job of priority) {
  for (const level of [40, 70, 99]) {
    for (const stop of level === 99 ? [false, true] : [false]) {
      report(jobName(job) + ' ' + level + (stop ? ' 停步' : ''),
        rows.filter(r => r.job === job && r.growthLevel === level && r.focusBoss === stop));
    }
  }
}
heading('Lv.99 各分支一般走位，每組五場');
for (const job of priority) {
  for (const spec of [0, 1, 2]) {
    report(jobName(job) + ' ' + (spec + 1), rows.filter(r => r.job === job && r.growthLevel === 99 && !r.focusBoss && r.spec === spec));
  }
}
heading('Lv.99 全職業第一分支一般走位，每組三場');
for (const job of jobs) {
  report(jobName(job), rows.filter(r => r.job === job && r.growthLevel === 99 && !r.focusBoss && !r.spec && r.seed <= 44));
}
console.log('\n## 三職業一般走位的受擊來源及致死次數\n');
console.log('| 來源 | 首領期間實際失血 | 致死次數 |\n| --- | ---: | ---: |');
const sources = new Map();
/** 依正式攻擊鍵分類，保留非首領小怪與狀態來源。 */
function sourceRow(source) {
  const label = attacks[labels[source.skillKey]?.split('.').at(-1)] ?? source.skillKey ?? source.monsterId ?? source.statusId ?? source.kind;
  if (!sources.has(label)) sources.set(label, { damage: 0, fatal: 0 });
  return sources.get(label);
}
for (const r of rows.filter(r => priority.includes(r.job) && !r.focusBoss)) {
  for (const { source, lost } of r.fight?.received ?? []) sourceRow(source).damage += lost;
  if (r.fatal) sourceRow(r.fatal.source).fatal++;
}
for (const [label, source] of [...sources].sort((a, b) => b[1].damage - a[1].damage)) {
  console.log('| ' + [label, Math.round(source.damage), source.fatal].join(' | ') + ' |');
}
