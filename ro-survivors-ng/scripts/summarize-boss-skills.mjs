import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** 用同一組角色與走位配對，拒絕重複、漏跑或戰鬥規則已改變的樣本。 */
function key(row) {
  return [row.job, row.growthLevel, row.spec, row.seed, row.bossMovement].join('/');
}

const baseline = readFileSync(new URL('../../docs/new-system~20261214/T43.jsonl', import.meta.url), 'utf8');
const expected = new Map(baseline.trim().split('\n').map(line => {
  const row = JSON.parse(line);
  return [key(row), row];
}));
assert.equal(expected.size, 60);
const rows = readFileSync(0, 'utf8').trim().split('\n').map(line => JSON.parse(line));
for (const { breakdown, ...row } of rows) {
  const id = key(row);
  assert.deepEqual(row, expected.get(id), id);
  expected.delete(id);
  const stats = Object.values(breakdown);
  for (const field of ['damage', 'hits']) {
    assert.equal(stats.reduce((n, s) => n + s[field], 0), row.fight[field], id);
  }
  assert.equal(stats.reduce((n, s) => n + s.otherDamage, row.fight.damage), row.fight.total, id);
  for (const [skill, detail] of Object.entries(breakdown)) {
    assert.equal(detail.damage, row.fight.skills[skill] ?? 0, id + '/' + skill);
  }
}
assert.equal(expected.size, 0);

const labels = JSON.parse(readFileSync(new URL('../public/locales/zh-tw/skill.json', import.meta.url), 'utf8'));

/** 零命中時不推算每擊傷害。各技能的 DPS 均分攤到完整五場交戰時間。 */
function report(group) {
  assert.equal(group.length, 5);
  const seconds = group.reduce((n, r) => n + r.fight.durationMs, 0) / 1000;
  const skills = new Set(group.flatMap(r => Object.keys(r.breakdown)));
  const result = [];
  for (const id of skills) {
    const stats = group.map(r => r.breakdown[id]).filter(Boolean);
    const learned = stats.filter(s => s.runLevel > 0);
    const sum = field => stats.reduce((n, s) => n + s[field], 0);
    const hits = sum('hits');
    const damage = sum('damage');
    const level = learned.reduce((n, s) => n + s.runLevel + s.bonusLevel, 0);
    const name = id === 'atk_knuckle' ? '拳套普攻' : labels[id.replace(/_(.)/g, (_, c) => c.toUpperCase())]?.name ?? id;
    result.push({ damage, cells: [name, learned.length, learned.length ? (level / learned.length).toFixed(1) : '—',
      sum('casts'), hits, hits ? (damage / hits).toFixed(1) : '—', damage, sum('otherDamage'), (damage / seconds).toFixed(1)] });
  }
  console.log('| 技能 | 持有場次 | 平均等級 | 出手 | 命中 | 每擊 | 王傷害 | 旁怪傷害 | 王 DPS |');
  console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const { cells } of result.sort((a, b) => b.damage - a.damage || a.cells[0].localeCompare(b.cells[0], 'zh-TW'))) {
    console.log('| ' + cells.join(' | ') + ' |');
  }
}

for (const mode of ['dodge', 'orbit']) {
  for (const level of [70, 99]) {
    for (const spec of [0, 1, 2]) {
      console.log('\n### Lv.' + level + '　' + (mode === 'dodge' ? '閃避' : '繞行') + '　分支 ' + (spec + 1) + '\n');
      report(rows.filter(r => r.spec === spec && r.growthLevel === level && r.bossMovement === mode));
    }
  }
}
