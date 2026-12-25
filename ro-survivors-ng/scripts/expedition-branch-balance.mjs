import assert from 'node:assert/strict';
import { sample } from './simulate-expedition.mjs';

const [, , job, group, part = '0', count = '1', ...rest] = process.argv;
assert.ok(!rest.length, '不支援的選項 ' + rest.join(' '));
const index = Number(part);
const shards = Number(count);
assert.ok(Number.isInteger(index) && Number.isInteger(shards) && index >= 0 && index < shards);
assert.ok(['soul_linker', 'blacksmith'].includes(job));

const studySeeds = [42, 43, 44, 45, 46, 71, 82, 93, 1103, 1109, 1117, 1123, 1129, 1151, 1153, 1163,
  1171, 1181, 1187, 1193, 1201, 1213, 1217, 1223];
const holdoutSeeds = Array.from({ length: 16 }, (_, i) => 3001 + 37 * i);
const groups = new Map([
  ['main', { seeds: studySeeds.slice(0, 8) }],
  ['validation', { seeds: [105, 116, 127] }],
  ['kai-study', { seeds: studySeeds, researchSetup: true }],
  ['kai-holdout', { seeds: holdoutSeeds, researchSetup: true }],
  ['kai-field', { seeds: studySeeds.slice(8, 16), researchSetup: true, field: true }],
  ['kai-field-holdout', { seeds: holdoutSeeds.slice(0, 8), researchSetup: true, field: true }],
]);
const profile = groups.get(group);
assert.ok(profile, '未知的樣本組 ' + group);
assert.ok(!profile.researchSetup || job === 'soul_linker', '凱研究組只支援悟靈士');

let cursor = 0;
for (const spec of [0, 1, 2]) {
  for (const growthLevel of profile.field ? [70] : [70, 99]) {
    for (const seed of profile.seeds) {
      // 同一種子與構築的兩種選牌保留在同一分片。
      if (cursor++ % shards !== index) continue;
      const input = { job, spec, growthLevel, seed };
      const stageId = profile.field ? 'payon' : 'prontera';
      for (const strategy of ['mixed', 'attack-first']) {
        const result = sample({
          ...input, stageId, strategy, steer: true, armor: true, tier: 2,
          difficulty: 'normal', researchSetup: profile.researchSetup,
          traceBoss: profile.field ? false : { skills: true },
          checkpointMs: profile.field ? 180_000 : 810_000,
        });
        const { outcome, elapsedMs, bossTrace, kills, level, checkpoint, choices } = result;
        assert.notEqual(outcome, 'rejected');
        if (!profile.field) assert.ok(bossTrace && (outcome === 'victory') === (bossTrace.fight?.remaining === 0));
        const fight = bossTrace?.fight;
        const mvpDps = fight?.durationMs ? fight.damage * 1000 / fight.durationMs : null;
        console.log(JSON.stringify({ ...input, group, stageId, strategy, outcome, elapsedMs, kills, level, checkpoint, choices,
          mvpDps, ...bossTrace }));
      }
    }
  }
}
