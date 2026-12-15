import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** 讀取每場一列的模擬輸出。不同分片的順序不影響配對。 */
function records(path) {
  return readFileSync(path, 'utf8').trim().split('\n').map(line => JSON.parse(line));
}

const rows = records(0);
const previous = records(new URL('../../docs/new-system~20261214/T44.jsonl', import.meta.url));
assert.equal(rows.length, 80);
const signature = ['warmth_sun', 'full_moon_kick', 'falling_star'];

/** 核對每場的輸入及有效傷害，避免漏掉未過關的種子。 */
function sample(source, level, spec, seed, variant) {
  const matches = source.filter(r => r.job === 'star_gladiator' && r.bossMovement === 'dodge' &&
    r.growthLevel === level && r.spec === spec && r.seed === seed && r.variant === variant);
  assert.equal(matches.length, 1, JSON.stringify({ level, spec, seed, variant }));
  const [r] = matches;
  assert.ok(r.fight?.durationMs > 0);
  assert.equal(r.outcome === 'victory', r.fight.remaining === 0);
  assert.equal(r.fight.damage + r.fight.remaining, r.fight.maxHp);
  assert.equal(Object.values(r.breakdown).reduce((n, skill) => n + skill.damage, 0), r.fight.damage);
  if (variant === 'before' || variant === 'after') {
    for (const skill of Object.values(r.breakdown)) assert.equal(skill.runLevel + skill.bonusLevel, 5);
  }
  return r;
}

/** 以總交戰時間加權輸出。剩血含已通關的零血量。 */
function metrics(group, id) {
  const seconds = group.reduce((n, r) => n + r.fight.durationMs, 0) / 1000;
  const damage = group.reduce((n, r) => n + r.fight.damage, 0);
  const remaining = group.reduce((n, r) => n + r.fight.remaining / r.fight.maxHp, 0);
  const hits = group.reduce((n, r) => n + (r.breakdown[id]?.hits ?? 0), 0);
  const skillDamage = group.reduce((n, r) => n + (r.breakdown[id]?.damage ?? 0), 0);
  return [group.filter(r => r.outcome === 'victory').length, Math.round(damage / seconds),
    (100 * remaining / group.length).toFixed(1) + '%', hits, (skillDamage / seconds).toFixed(1)];
}

console.log('| 配置 | 等級 | 分支 | 勝場 | 王 DPS | 平均剩血 | 指定技能命中 | 指定技能 DPS | 轉勝／轉敗 |');
console.log('| --- | ---: | ---: | --- | --- | --- | --- | --- | --- |');
for (const mixed of [false, true]) {
  for (const level of [70, 99]) {
    for (const spec of mixed ? [0, 2] : [0, 1, 2]) {
      const seeds = [42, 43, 44, 45, 46];
      const before = seeds.map(seed => sample(mixed ? previous : rows, level, spec, seed, mixed ? undefined : 'before'));
      const after = seeds.map(seed => sample(rows, level, spec, seed, mixed ? 'mixed' : 'after'));
      if (spec === 1) {
        // 第二分支沒有本輪變更的技能，除實驗標籤外，逐場結果必須相同。
        before.forEach((r, i) => assert.deepEqual({ ...r, variant: 'after' }, after[i]));
      }
      const old = metrics(before, signature[spec]);
      const delta = metrics(after, signature[spec]).map((n, i) => old[i] + ' → ' + n);
      const flips = [[after, before], [before, after]].map(([win, loss]) =>
        win.filter((r, i) => r.outcome === 'victory' && loss[i].outcome !== 'victory').length);
      console.log('| ' + [mixed ? '混合' : '固定', level, spec + 1, ...delta, flips.join('/')].join(' | ') + ' |');
    }
  }
}
