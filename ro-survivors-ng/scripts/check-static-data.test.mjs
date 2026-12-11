import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { extractModuleSpecifiers, validateGraph } from './check-boundaries.mjs';
import { fingerprintData } from './check-data-baseline.mjs';
import { scanSpanishResidue } from './check-spanish-residue.mjs';
import { validateDataSchemas } from './generate-data-schemas.mjs';
import { createStaticModuleLoader } from './load-static-module.mjs';

/** 建立小型資料 slice，改用目前安裝的 zod 驗證測試資料。 */
function setupFixture(context) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ro-static-data-'));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.symlinkSync(path.resolve(import.meta.dirname, '../node_modules'), path.join(root, 'node_modules'), 'dir');

  /** 寫入單一 JSON 或 TypeScript 測試檔。 */
  function write(relative, value) {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
  }

  const source = 'src/entities/sample/data/sample.data.json';
  const schema = 'src/entities/sample/model/sample.schema.ts';
  const generated = 'src/entities/sample/data/sample.schema.json';
  const data = { $schema: './sample.schema.json', $source: 'test bundle', amount: 10, nameKey: 'skill.sample.name' };
  write('tsconfig.json', { compilerOptions: { module: 'preserve', resolveJsonModule: true } });
  write('public/locales/index.json', { skill: ['skill.json'] });
  write('public/locales/zh-tw/skill.json', { sample: { name: '技能' } });
  write(schema, `import { z } from 'zod';
    export default z.strictObject({
      $schema: z.literal('./sample.schema.json'), $source: z.string().min(1),
      amount: z.number().min(0), nameKey: z.string(),
    });`);
  write(source, data);
  return { root, write, source, generated, data };
}

test('驗證 JSON、語言 key 與產生檔。檢查模式保留過期檔供使用者比對', (context) => {
  const { root, write, source, generated, data } = setupFixture(context);
  assert.deepEqual(validateDataSchemas(root, { write: true }), { inspected: 1, diagnostics: [] });
  assert.deepEqual(validateDataSchemas(root), { inspected: 1, diagnostics: [] });

  write(source, { ...data, amount: -1, nameKey: 'skill.unknown.name' });
  write(generated, {});
  const { diagnostics } = validateDataSchemas(root);
  assert.ok(diagnostics.some((line) => line.includes('#amount')));
  assert.ok(diagnostics.some((line) => line.includes('#nameKey') && line.includes('skill.unknown.name')));
  assert.ok(diagnostics.some((line) => line.includes('JSON Schema 缺少或過期')));
  assert.equal(fs.readFileSync(path.join(root, generated), 'utf8'), '{}');
});

test('數值快照容許翻譯欄位搬移並偵測數值修改', (context) => {
  const { root, write, source, data } = setupFixture(context);
  const table = { id: 'sample', source, field: 'rows', mode: 'numbers' };
  write(source, { rows: [{ amount: data.amount, name: 'Nombre' }] });
  const before = fingerprintData(root, [table])[0];
  write(source, { rows: [{ nameKey: data.nameKey, amount: data.amount }] });
  assert.deepEqual(fingerprintData(root, [table])[0], before);
  write(source, { rows: [{ amount: data.amount + 1, nameKey: data.nameKey }] });
  assert.notEqual(fingerprintData(root, [table])[0].sha256, before.sha256);
});

test('data 只能由同 slice 的 model 匯入，正式入口可再匯出 schema 型別', () => {
  const model = 'src/entities/sample/model/rules.ts';
  const index = 'src/entities/sample/index.ts';
  const ui = 'src/entities/sample/ui/sample.ts';
  const external = 'src/widgets/sample/model/view.ts';
  const data = 'src/entities/sample/data/table.data.json';
  const schema = 'src/entities/sample/model/table.schema.ts';
  const files = [model, index, ui, external, schema];
  const [typeExport] = extractModuleSpecifiers("export type { Table } from './model/table.schema';");
  const [typeImport] = extractModuleSpecifiers("import { type Table } from './table.schema';");
  assert.deepEqual(validateGraph({ files, edges: [
    { from: model, to: data, kind: 'import' },
    { from: index, to: schema, ...typeExport },
    { from: model, to: schema, ...typeImport },
  ] }), []);
  const diagnostics = validateGraph({ files, edges: [
    { from: index, to: data, kind: 'export' },
    { from: ui, to: data, kind: 'import' },
    { from: external, to: data, kind: 'import' },
    { from: model, to: schema, kind: 'import' },
  ] });
  assert.equal(diagnostics.filter(({ code }) => code === 'PRIVATE_DATA_IMPORT').length, 3);
  assert.ok(diagnostics.some(({ code }) => code === 'DATA_SCHEMA_RUNTIME_IMPORT'));
});

test('列出西文殘留，保留原名、共用拼字及巴葡待複核值', (context) => {
  const { root, write } = setupFixture(context);
  write('public/locales/index.json', { pet: ['pet.json'], skill: ['skill.json'], settings: ['settings.json'] });
  for (const locale of ['es-es', 'en-us', 'ja-jp', 'pt-br', 'zh-tw']) {
    write(`public/locales/${locale}/pet.json`, {
      bonus: { hp: 'HP máx.', castHaste: locale === 'zh-tw' ? '詠唱速度' : 'Vel. de casteo' },
      intimacy: { 0: 'Neutral', 1: 'Cordial' },
      example: 'Ataque básico',
    });
    write(`public/locales/${locale}/skill.json`, { test: { originalName: 'Danza del Sol' } });
    write(`public/locales/${locale}/settings.json`, { languageNames: { es: 'Español' } });
  }
  const { matches } = scanSpanishResidue(root);
  /** 依語系和 key 查詢掃描分類。 */
  const kind = (locale, key) => matches.find((match) => match.locale === locale && match.key === key)?.kind;
  assert.equal(kind('zh-tw', 'pet.intimacy.0'), 'spanish');
  assert.equal(kind('ja-jp', 'pet.intimacy.1'), 'spanish');
  assert.equal(kind('ja-jp', 'pet.bonus.hp'), 'spanish');
  assert.equal(kind('en-us', 'pet.intimacy.0'), undefined);
  assert.equal(kind('en-us', 'pet.intimacy.1'), undefined);
  assert.equal(kind('zh-tw', 'skill.test.originalName'), undefined);
  assert.equal(kind('zh-tw', 'settings.languageNames.es'), undefined);
  assert.equal(kind('pt-br', 'pet.bonus.castHaste'), 'spanish');
  assert.equal(kind('pt-br', 'pet.example'), 'review');
  assert.equal(kind('zh-tw', 'pet.bonus.castHaste'), undefined);
});

test('繁中、英文與日文語系沒有已辨識的西文殘留', () => {
  const { matches } = scanSpanishResidue(path.resolve(import.meta.dirname, '..'));
  const errors = matches.filter(({ locale }) => locale !== 'pt-br');
  assert.deepEqual(errors, [], JSON.stringify(errors, null, 2));
});


test('全職業升級選卡使用存在的技能圖示，並修復續玩手牌的過期圖示', async (context) => {
  // Node 載入選卡規則的公開入口時，Angular 依賴需先載入編譯器。
  await import('@angular/compiler');
  const root = path.resolve(import.meta.dirname, '..');
  const load = createStaticModuleLoader(root);
  const assetRoot = path.join(root, 'game-assets');
  const manifest = JSON.parse(fs.readFileSync(path.join(assetRoot, 'manifest.json'), 'utf8'));
  const { getFirstJobs, getSecondJobs, getStartSkill } = load('src/entities/job/index.ts');
  const { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS, getJobSkillPool } = load('src/entities/skill/index.ts');
  const { rollLevelUpChoices } = load('src/widgets/battle-arena/model/progression/picker-system.ts');
  const { createRuntimeSkillSlot } = load('src/widgets/battle-arena/model/skills/skill-executor.ts');
  const { resolvePickerCardIcon } = load('src/pages/battle/model/progression/picker-view.rules.ts');
  const jobs = getFirstJobs().flatMap((job) => [job, ...getSecondJobs(job.id)]);
  const swordsman = 'swordsman';
  const choices = {
    jobId: swordsman, maxSkills: 1, learnedTalentSkills: [], hasShield: true, slots: [],
    activeSkills: [], passiveRanks: {}, discovery: 0, easyMode: false, focusedIds: new Set(), rng: () => 0.01,
  };
  const standardPool = new Set(getJobSkillPool(swordsman));

  /** 使用戰鬥頁同一入口解析圖示，並核對續玩更換網址後的本機檔案。 */
  function checkIcon(choice, player) {
    const url = resolvePickerCardIcon(choice, manifest, player);
    assert.match(url, /^assets\//, choice.id);
    assert.ok(fs.existsSync(path.join(assetRoot, url.slice('assets/'.length))), choice.id + ' → ' + url);
    assert.equal(resolvePickerCardIcon({ ...choice, icon: choice.icon + '.png' }, manifest, player), url, choice.id);
  }

  // 全技能規格涵蓋職業技能池及可隨天賦解鎖的二轉技能。武器限制各採一個有效類型。
  const activeSkills = Object.entries(ACTIVE_SKILL_SPECS).filter(([id]) => !id.startsWith('atk_'));
  let freshCount = 0;
  let upgradeCount = 0;
  for (const [id, spec] of [...activeSkills, ...Object.entries(PASSIVE_SKILL_SPECS)]) {
    const active = ACTIVE_SKILL_SPECS[id];
    const base = {
      ...choices, learnedTalentSkills: [id], weaponType: spec.weapons?.[0],
      banishedIds: new Set([...standardPool].filter((other) => other !== id)),
    };
    const fresh = rollLevelUpChoices(base).find((card) => card.targetId === id);
    assert.ok(fresh, id + ' 可進入新技能池');
    checkIcon(fresh, { jobId: swordsman });
    freshCount++;
    const upgraded = rollLevelUpChoices({
      ...base,
      slots: [id],
      activeSkills: active ? [createRuntimeSkillSlot(id, false)] : [],
      passiveRanks: active ? {} : { [id]: 1 },
    }).find((card) => card.targetId === id);
    assert.ok(upgraded, id + ' 可進入已學技能強化池');
    checkIcon(upgraded, { jobId: swordsman });
    upgradeCount++;
  }

  for (const { id: jobId } of jobs) {
    const starter = getStartSkill(jobId);
    const start = ACTIVE_SKILL_SPECS[starter];
    const jobChoices = {
      ...choices, jobId, weaponType: start.weapons?.[0], banishedIds: new Set(),
    };
    const fresh = rollLevelUpChoices(jobChoices).find((card) => card.targetId === starter);
    assert.ok(fresh, jobId + ' 的起始技能');
    checkIcon(fresh, { jobId });
    const basic = rollLevelUpChoices({ ...jobChoices, slots: [starter], activeSkills: [createRuntimeSkillSlot('atk_fist', true)] })[0];
    assert.equal(basic.targetId, 'atk_fist', jobId);
    checkIcon(basic, { jobId });
    checkIcon(basic, { jobId, weaponItemId: 1104 });
  }
  context.diagnostic(`已檢查 ${jobs.length} 個職業、${freshCount} 種新技能／被動卡及 ${upgradeCount} 種強化卡。`);
});

test('裝備提示統一由 inspect-gear 組裝，共用提示負責渲染', () => {
  const root = path.resolve(import.meta.dirname, '../src');
  const constructors = [];
  const renderers = [];
  for (const relative of fs.readdirSync(root, { recursive: true })) {
    if (!/\.(ts|html)$/.test(relative) || /\.spec\.ts$/.test(relative)) continue;
    const source = fs.readFileSync(path.join(root, relative), 'utf8');
    if (/\bgearTooltipContent\s*\(\s*\{/.test(source)) constructors.push(relative);
    if (/class="tooltip-heading"/.test(source) && /<ro-gear-icon\b/.test(source)) renderers.push(relative);
    assert.doesNotMatch(source, /sockets:\s*gear\.cards\.map\(/u, relative);
  }
  assert.deepEqual(constructors, ['features/inspect-gear/model/gear-tooltip.ts']);
  assert.deepEqual(renderers, ['shared/ui/overlay/tooltip-content.component.ts']);
});

test('暫停與結算的提示沿用視窗的介面比例', () => {
  const summary = fs.readFileSync(new URL('../src/widgets/pause-summary/ui/pause-summary.component.ts', import.meta.url), 'utf8');
  const base = fs.readFileSync(new URL('../src/shared/styles/base.css', import.meta.url), 'utf8');
  assert.equal(/--ui\s*:/u.test(summary), false, '暫停與結算須從根元素繼承介面比例');
  assert.match(summary, /\.overlay\s*>\s*ro-window\s*\{\s*--ro-tooltip-zoom:\s*1\s*;/u);
  assert.match(base, /\.overlay\s*>\s*\*\s*\{\s*zoom:\s*var\(--ui\)\s*;/u);
  assert.match(base, /\.tooltip\s*\{\s*zoom:\s*var\(--ro-tooltip-zoom,\s*var\(--ui\)\)\s*;/u);
});

test('正式戰鬥的固定種子事件、續玩及塔重播符合戰場基準', async () => {
  const { verifyBattleArenaBaseline } = await import('./battle-arena-baseline.mjs');
  await verifyBattleArenaBaseline();
});

test('正式頁及訓練頁只透過公開入口引用戰場', () => {
  const pages = ['src/pages/battle/ui/battle.page.ts', 'src/pages/training-ground/ui/training.page.ts'];
  const api = 'src/widgets/battle-arena/index.ts';
  const types = 'src/widgets/battle-arena/model/arena.types.ts';
  const registry = 'src/widgets/battle-arena/stages/registry.ts';
  const stage = 'src/widgets/battle-arena/stages/prt_castle/index.ts';
  const hud = 'src/widgets/battle-hud/index.ts';
  const otherPage = 'src/pages/training-ground/index.ts';
  const files = [...pages, api, types, registry, stage, hud, otherPage];
  assert.deepEqual(validateGraph({ files, edges: [
    ...pages.map((from) => ({ from, to: api, kind: 'type-import' })),
    { from: api, to: registry, kind: 'export' },
    { from: registry, to: stage, kind: 'import' },
    { from: stage, to: types, kind: 'type-import' },
  ] }), []);
  const diagnostics = validateGraph({ files, edges: [
    ...pages.map((from) => ({ from, to: types, kind: 'type-import' })),
    ...pages.map((from) => ({ from, to: stage, kind: 'import' })),
    { from: registry, to: hud, kind: 'import' },
    { from: types, to: otherPage, kind: 'type-import' },
  ] });
  for (const from of pages) {
    assert.deepEqual(diagnostics.filter((item) => item.from === from).map(({ code, to }) => [code, to]), [
      ['PRIVATE_IMPORT', types],
      ['PRIVATE_IMPORT', stage],
    ]);
  }
  assert.ok(diagnostics.some(({ from, to, code }) => from === registry && to === hud && code === 'CROSS_SLICE_IMPORT'));
  assert.ok(diagnostics.some(({ from, to, code }) => from === types && to === otherPage && code === 'UPWARD_IMPORT'));
});

test('戰場基準分辨快照欄位變動與事件回歸', async () => {
  const { assertBattleArenaBaseline } = await import('./battle-arena-baseline.mjs');
  const expected = { prontera: { eventSha256: 'event-before', snapshotSha256: 'snapshot-before' } };
  const newSnapshot = { prontera: { ...expected.prontera, snapshotSha256: 'snapshot-after' } };
  assert.throws(() => assertBattleArenaBaseline(newSnapshot, expected), {
    message: /\[prontera\] 快照 SHA-256 不符。預期 snapshot-before，實際 snapshot-after。\n所有樣本的事件 SHA-256 相符。[^\n]*\n[^\n]*node scripts\/battle-arena-baseline\.mjs --write/,
  });

  const newEvent = { prontera: { ...newSnapshot.prontera, eventSha256: 'event-after' } };
  assert.throws(() => assertBattleArenaBaseline(newEvent, expected), (error) => {
    assert.match(error.message, /\[prontera\] 事件 SHA-256 不符。預期 event-before，實際 event-after。/);
    assert.match(error.message, /請先檢查事件內容、次序與發生的 tick。/);
    assert.doesNotMatch(error.message, /--write/);
    return true;
  });
});
