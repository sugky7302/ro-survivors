import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const levels = [70, 75, 80, 85, 90, 95, 99];
const seeds = [42, 43, 44, 45, 46];
const branches = ['太陽', '月亮', '星星'];
const variants = { fixed: '固定', mixed: '混合' };
const rows = new Map();

/** 以完整試驗條件索引，避免不同分片的相同種子重複計入。 */
function key(variant, spec, level, seed) {
  return [variant, spec, level, seed].join('/');
}

/** 核對單局首領傷害與結果，進入首領戰前死亡的場次只計入勝負。 */
function validate(row) {
  const { fight, breakdown, outcome } = row;
  assert.equal(row.job, 'star_gladiator');
  assert.equal(row.bossMovement, 'dodge');
  assert.ok(['victory', 'death', 'timeout'].includes(outcome));
  if (!fight) {
    assert.equal(outcome, 'death');
    return;
  }
  assert.equal(outcome === 'victory', fight.remaining === 0);
  assert.ok(fight.durationMs > 0 && fight.remaining >= 0);
  assert.equal(fight.damage + fight.remaining, fight.maxHp);
  const skills = Object.values(breakdown);
  assert.equal(skills.reduce((sum, skill) => sum + skill.damage, 0), fight.damage);
  assert.equal(skills.reduce((sum, skill) => sum + skill.hits, 0), fight.hits);
  if (row.variant === 'fixed') {
    assert.equal(skills.length, 6);
    assert.ok(skills.every(skill => skill.runLevel === 5));
  }
}

for (const line of readFileSync(0, 'utf8').trim().split(/\r?\n/)) {
  const row = JSON.parse(line);
  const id = key(row.variant, row.spec, row.growthLevel, row.seed);
  assert.ok(!rows.has(id), '重複樣本 ' + id);
  validate(row);
  rows.set(id, row);
}
assert.equal(rows.size, levels.length * seeds.length * branches.length * Object.keys(variants).length);

/** 按種子順序整理單一等級，讓相鄰等級的結果可以逐場配對。 */
function summarize(variant, spec, level) {
  const group = seeds.map(seed => {
    const id = key(variant, spec, level, seed);
    assert.ok(rows.has(id), '缺少樣本 ' + id);
    return rows.get(id);
  });
  const wins = group.map(row => row.outcome === 'victory');
  const victories = wins.filter(Boolean).length;
  const deaths = group.filter(row => row.outcome === 'death').length;
  const fights = group.map(row => row.fight).filter(Boolean);
  const damage = fights.reduce((sum, fight) => sum + fight.damage, 0);
  const ms = fights.reduce((sum, fight) => sum + fight.durationMs, 0);
  const remaining = fights.reduce((sum, fight) => sum + fight.remaining, 0);
  return {
    level, wins, victories,
    details: [level, victories, deaths, group.length - victories - deaths, fights.length,
      ms ? Math.round(damage * 1000 / ms) : '—',
      fights.length ? Math.round(remaining / fights.length) : '—'],
  };
}

const summary = [
  '| 配置 | 分支 | ' + levels.join(' | ') + ' | 首勝 | 持續達標 | 勝轉敗 |',
  '|---|---|' + '---:|'.repeat(levels.length + 3),
];
const details = [
  '| 配置 | 分支 | 角色等級 | 勝 | 死亡 | 逾時 | 進王 | 首領 DPS | 平均剩餘 HP |',
  '|---|---|---:|---:|---:|---:|---:|---:|---:|',
];
for (const [variant, label] of Object.entries(variants)) {
  for (const [spec, branch] of branches.entries()) {
    const groups = levels.map(level => summarize(variant, spec, level));
    const first = groups.find(group => group.victories > 0);
    // 至少兩個連續測點才能判定持續達標，避免只靠最高等級的五場下結論。
    const stable = groups.find((_, i) =>
      i < groups.length - 1 && groups.slice(i).every(group => group.victories >= 4));
    let reversals = 0;
    for (const [i, group] of groups.entries()) {
      if (i > 0) reversals += group.wins.filter((won, j) => !won && groups[i - 1].wins[j]).length;
      details.push('| ' + [label, branch, ...group.details].join(' | ') + ' |');
    }
    summary.push('| ' + [label, branch, ...groups.map(group => group.victories),
      first?.level ?? '—', stable?.level ?? '—', reversals].join(' | ') + ' |');
  }
}
console.log([...summary, '', '## 各等級明細', '', ...details].join('\n'));

/** 依首領戰技能欄分組，僅供觀察選卡與通關的關聯。 */
function sprintResults(spec, min, max, equipped) {
  const group = [...rows.values()].filter(row =>
    row.variant === 'mixed' && row.spec === spec && row.fight &&
    row.growthLevel >= min && row.growthLevel <= max && Object.hasOwn(row.breakdown, 'sprint') === equipped);
  return group.length ? group.filter(row => row.outcome === 'victory').length + '/' + group.length : '—';
}

console.log('\n## 混合組的 sprint 持有情形\n');
console.log('| 分支 | 等級 | 有 sprint（勝／場） | 無 sprint（勝／場） |');
console.log('|---|---|---:|---:|');
for (const [spec, branch] of branches.entries()) {
  for (const [min, max] of [[70, 85], [90, 99]]) {
    console.log('| ' + [branch, min + '～' + max, sprintResults(spec, min, max, true),
      sprintResults(spec, min, max, false)].join(' | ') + ' |');
  }
}
