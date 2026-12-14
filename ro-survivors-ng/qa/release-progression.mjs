import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createStaticModuleLoader } from '../scripts/load-static-module.mjs';

const load = createStaticModuleLoader(resolve(fileURLToPath(new URL('../', import.meta.url))));
const { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, normalizeCharacter } = load('src/game/characters/index.ts');
const { activeAdvancement, AdvancedJob } = load('src/game/characters/advancement.ts');
const { jobLevelLimit } = load('src/game/characters/character-growth.rules.ts');
const { SAVE_CHARACTERS_KEY } = load('src/game/saves/save-v1.ts');
const { createFullTransferSave, readTransferSave, prepareTransfer } = load('src/game/saves/transfer/index.ts');

const now = new Date(0);
const hero = createCharacter({
  name: 'QA', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'qa', createdAt: 1, characters: [] });
const knight = { ...hero, level: 85, job: 'knight', promotion: 'knight', jobLevel: 50, spec: 0 };
const lord = { ...knight, glastRescued: true, advancedJob: AdvancedJob.LordKnight,
  secondarySpec: 1, jobLevel: 70, jobExp: 234, talents: { 'advanced_spiral.mastery': 2 } };

/** 走實際匯入替換與角色正規化流程，避免沿用本機既有角色的資格。 */
function restore(archive) {
  const parsed = readTransferSave(JSON.stringify(archive));
  const { replacement } = prepareTransfer(new Map(), parsed, now);
  const roster = JSON.parse(replacement.get(SAVE_CHARACTERS_KEY));
  assert.equal(roster.length, 1);
  return normalizeCharacter(roster[0]);
}

for (const source of [hero, knight, { ...knight, mvpsDefeated: ['dark_lord'] }, lord, { ...lord, job: 'swordsman' }]) {
  const legacy = restore({
    format: 'ro-survivors-save', version: 1, exportedAt: now.toISOString(),
    data: { [SAVE_CHARACTERS_KEY]: [{ ...source, levelRules: undefined }] },
  });
  const entries = new Map([[SAVE_CHARACTERS_KEY, JSON.stringify([legacy])]]);
  const current = restore(createFullTransferSave(entries, now));
  for (const saved of [legacy, current]) {
    assert.equal(saved.id, source.id);
    assert.equal(saved.promotion, source.promotion);
    assert.equal(activeAdvancement(saved) || undefined, source.advancedJob);
    assert.equal(saved.jobLevel, source.jobLevel);
    assert.equal(saved.jobExp, source.jobExp);
    assert.deepEqual(saved.look, source.look);
    if (source.advancedJob) {
      assert.equal(jobLevelLimit(saved, 2), 100);
      assert.equal(saved.secondarySpec, 1);
      assert.deepEqual(saved.talents, source.talents);
    }
    if (source.mvpsDefeated?.includes('dark_lord')) {
      assert.ok(saved.mvpsDefeated.includes('dark_lord'));
      assert.ok(!saved.glastRescued);
    }
  }
}
console.log('新角色、二轉、僅狩獵紀錄及兩種進階二轉舊格式的匯入與完整備份往返通過。');
