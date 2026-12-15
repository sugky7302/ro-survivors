import { strict as assert } from 'node:assert';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';

const commonTalents = new Set(['mastery', 'precision', 'ferocity']);

/** 逐行讀取，避免把大型戰鬥明細組成單一字串。 */
async function* records(path) {
  for await (const line of createInterface({ input: createReadStream(path) })) yield JSON.parse(line);
}

/** 依每場唯一索引還原工作執行緒輸出順序，重複、缺場或輸入錯配都中止統計。 */
async function matrix(path) {
  const rows = [];
  const unique = new Set();
  for await (const row of records(path)) {
    const { index, input, result } = row;
    assert.ok(Number.isInteger(index) && index >= 0 && index < 13700 && !rows[index]);
    assert.equal(input.seed, 1 + Math.floor(index / 685));
    assert.equal(input.seed, result.seed);
    const key = JSON.stringify(input);
    assert.ok(!unique.has(key));
    unique.add(key);
    rows[index] = row;
  }
  assert.equal(unique.size, 13700);
  return rows;
}

/** 匯總相同單位的戰利品。 */
function sum(values) {
  return Object.values(values).reduce((total, value) => total + value, 0);
}

/** 核對每場的解鎖、候選及選取紀錄，保留從未上架的天賦供查核。 */
function auditTalents(rows) {
  const cards = {};
  const pools = new Map();
  for (const { index, input, result } of rows) {
    if (result.outcome === 'rejected') continue;
    const { talents, talentOffers, pickedTalents, choices } = result;
    const key = input.job + '.' + input.spec;
    const ids = Object.keys(talents).sort();
    assert.equal(ids.length, 10, '解鎖數不符，場次 ' + index);
    assert.ok(ids.every(id => id.startsWith(key + '.') && talents[id] === 1));
    if (!pools.has(key)) pools.set(key, ids);
    assert.deepEqual(ids, pools.get(key));
    for (const [id, count] of Object.entries(talentOffers)) {
      assert.ok((commonTalents.has(id) || ids.includes(id)) && Number.isInteger(count) && count > 0);
    }
    // 通用天賦可重複取得，分開核對選取次數與職業解鎖清單。
    const picked = choices.filter(id => id.startsWith('talent:')).map(id => id.slice(7));
    for (const id of commonTalents) assert.ok(picked.filter(key => key === id).length <= (talentOffers[id] ?? 0));
    if (Object.hasOwn(result, 'firstSkillFiveMs')) assert.equal(sum(talentOffers), 3 * picked.length);
    if (Object.hasOwn(result, 'firstSkillFiveMs')) assert.equal(result.thresholdMs !== null, picked.length > 0);
    const selected = picked.filter(id => !commonTalents.has(id));
    assert.deepEqual(selected.sort(), Object.keys(pickedTalents).sort(), '選卡紀錄不符，場次 ' + index);
    assert.ok(selected.every(id => talentOffers[id] > 0 && pickedTalents[id] === 1));
    if (input.group !== 'matrix') continue;
    for (const id of ids) {
      const item = cards[id] ??= { runs: 0, seen: 0, offered: 0, picked: 0 };
      item.runs++;
      if (talentOffers[id]) item.seen++;
      item.offered += talentOffers[id] ?? 0;
      item.picked += pickedTalents[id] ?? 0;
    }
  }
  return cards;
}

/** 以場為單位計算算術平均，沒有合格樣本時明確輸出空值。 */
function mean(items, key) {
  const values = items.map(r => r[key]).filter(value => value != null);
  return values.length ? Number((sum(values) / values.length).toFixed(4)) : null;
}

/** 同一件道具可以多次上架。計算出現次數及出現後的選取機率。 */
function items(results) {
  const chest = sum(results.map(r => r.chestPicks));
  const counts = {};
  for (const r of results) {
    for (const [id, n] of Object.entries(r.offered)) {
      const item = counts[id] ??= { offered: 0, picked: 0 };
      item.offered += n;
      item.picked += r.selected[id] ?? 0;
    }
  }
  for (const item of Object.values(counts)) {
    item.seenPerChest = item.offered / chest;
    item.pickedWhenSeen = item.picked / item.offered;
  }
  return { chest, counts };
}

/** 分開計算拒絕、死亡、逾時及勝利。拒絕不列入實際戰鬥分母。 */
function stats(rows) {
  const results = rows.map(row => row.result);
  const admitted = results.filter(r => r.outcome !== 'rejected');
  const outcomes = Object.fromEntries(['victory', 'death', 'timeout', 'rejected'].map(
    key => [key, results.filter(r => r.outcome === key).length]));
  assert.equal(sum(outcomes), rows.length);
  return {
    ...(admitted[0]?.talentOffers && {
      talentOfferRuns: admitted.filter(r => Object.keys(r.talentOffers).length).length,
      talentPickRuns: admitted.filter(r => r.choices.some(id => id.startsWith('talent:'))).length,
      masteryPicks: sum(admitted.map(r => r.choices.filter(id => id === 'talent:mastery').length)),
      firstSkillFiveMs: mean(admitted, 'firstSkillFiveMs'),
      talentOffers: sum(admitted.map(r => sum(r.talentOffers))),
      talentPicks: sum(admitted.map(r => r.choices.filter(id => id.startsWith('talent:')).length)),
    }),
    n: results.length, ...outcomes, winRate: admitted.length ? outcomes.victory / admitted.length : null,
    survived180: mean(admitted, 'survived180'), dps: mean(admitted, 'dps'), elapsedMs: mean(admitted, 'elapsedMs'),
    thresholdMs: mean(admitted, 'thresholdMs'), thresholdCount: admitted.filter(r => r.thresholdMs !== null).length,
    bossFightMs: mean(admitted, 'bossFightMs'), basicShare: mean(admitted, 'basicShare'),
    gold: mean(admitted, 'gold'), split: admitted.filter(r => r.split).length,
    talents: admitted.filter(r => Object.keys(r.talents).length).length, target: admitted.filter(r => r.targetFound).length,
  };
}

/** 依已指定的對照條件分組，不把其他職業的不同專精混入等成本實驗。 */
function group(rows, key, detail = false) {
  return Object.fromEntries(Object.entries(Object.groupBy(rows, row => key(row.input))).map(([name, bucket]) => {
    const admitted = bucket.map(row => row.result).filter(r => r.outcome !== 'rejected');
    const extra = detail ? { items: items(admitted), shares: damageShares(admitted) } : {};
    return [name, { ...stats(bucket), ...extra }];
  }));
}

/** 統計各招總傷害占比。分母包含未學會該招的場次。 */
function damageShares(results) {
  const damage = {};
  for (const r of results) {
    for (const [id, value] of Object.entries(r.damage)) damage[id] = (damage[id] ?? 0) + value;
  }
  const total = sum(damage);
  return Object.fromEntries(Object.entries(damage).map(([key, value]) => [key, value / (total || 1)]));
}

/** 相同一小時視窗只計已結算場次。未完成的下一場不提前發獎。 */
function hour(runs) {
  const settled = runs.filter(r => r.elapsedMs <= 3600000);
  assert.ok(settled.length && settled.length < runs.length);
  const rewards = {};
  for (const key of ['materials', 'baseStones', 'affixShards']) {
    rewards[key] = sum(settled.map(r => sum(r.rewards[key])));
  }
  return { n: settled.length, winRate: settled.filter(r => r.outcome === 'victory').length / settled.length,
    gold: sum(settled.map(r => r.gold)), ...rewards, lastSettlementMs: settled.at(-1).elapsedMs };
}

const [, , file, log, campaign, armorFile] = process.argv;
const rows = await matrix(file);
const hash = createHash('sha256');
for (const row of rows) hash.update(JSON.stringify(row) + '\n');
const metadata = (await records(log).next()).value;
assert.equal(metadata.count, rows.length);
const { matrix: main, stats: budgets, focus, elixir } = Object.groupBy(rows, row => row.input.group);
assert.deepEqual([main.length, budgets.length, focus.length, elixir.length], [13440, 140, 40, 80]);
const byBuild = group(main, i => [i.job, i.spec, i.tier, i.difficulty].join('/'));
assert.equal(Object.keys(byBuild).length, 672);
assert.ok(Object.values(byBuild).every(build => build.n === 20));
const control = budgets.filter(r => r.input.stat === null);
const campaigns = {};
for await (const data of records(campaign)) {
  campaigns[data.stat] = { ...data, hour: hour(data.runs) };
}
assert.ok(campaigns.dex && campaigns.luk);
const admitted = main.map(row => row.result).filter(r => r.outcome !== 'rejected');
const armor = [];
for await (const row of records(armorFile)) {
  if (!row.armor) {
    const original = control.find(r => r.input.seed === row.seed).result;
    for (const key of ['gold', 'outcome', 'elapsedMs', 'kills', 'dps']) assert.equal(original[key], row[key]);
  }
  armor.push(row);
}
assert.equal(armor.length, 60);
const report = {
  ...(admitted.some(r => r.talentOffers) && { talentCards: auditTalents(rows), bySpec: group(main, i => i.job + '/' + i.spec) }),
  armor,
  metadata, sha256: hash.digest('hex'), seeds: [1, 20], total: stats(main),
  rejected: main.filter(row => row.result.outcome === 'rejected').map(row => [row.index, row.result.reasons]),
  byJob: group(main, i => i.job), byDifficulty: group(main, i => i.difficulty), byTier: group(main, i => i.tier),
  byBuild, shares: damageShares(admitted), items: items(admitted),
  split: stats(main.filter(r => r.result.split)), budgets: group(budgets, i => i.stat ?? 'control', true),
  focus: group([...control, ...focus], i => i.strategy, true),
  elixir: group([...control, ...elixir], i => i.elixir ?? 'control', true), campaigns,
};
console.log(JSON.stringify(report));
