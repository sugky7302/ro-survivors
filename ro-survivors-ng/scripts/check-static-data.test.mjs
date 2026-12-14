import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { readBundleSection } from './boss-audit/bundle-section.cjs';
import {
  checkProject, collectSourceGraph, extractModuleSpecifiers, validateGraph,
} from './check-boundaries.mjs';
import { checkDataLocalization } from './check-data-localization.mjs';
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

  const source = 'src/game/sample/data/sample.data.json';
  const schema = 'src/game/sample/sample.schema.ts';
  const generated = 'src/game/sample/data/sample.schema.json';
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
  return { root, write, source, schema, generated, data };
}

/** 以既有範例複製一組符合新目錄配置的 JSON 與 Zod 宣告。 */
function addModuleTable({ root, write, schema, data }, owner, name) {
  const filename = `./${name}.schema.json`;
  const declaration = fs.readFileSync(path.join(root, schema), 'utf8');
  write(`${owner}/${name}.schema.ts`, declaration.replace(data.$schema, filename));
  write(`${owner}/data/${name}.data.json`, { ...data, $schema: filename });
}

test('遊戲領域、巢狀關卡與 Web 圖鑑各自驗證一次', (context) => {
  const fixture = setupFixture(context);
  const { root } = fixture;
  addModuleTable(fixture, 'src/game/skills', 'skills');
  addModuleTable(fixture, 'src/game/stages/deep_tide_rift', 'deep-tide-attacks');
  addModuleTable(fixture, 'src/web/ui/wiki', 'wiki-loot');
  assert.deepEqual(validateDataSchemas(root, { write: true }), { inspected: 4, diagnostics: [] });
  assert.deepEqual(validateDataSchemas(root), { inspected: 4, diagnostics: [] });
});

test('重複來源、缺整組資料或無效位置均阻止產生檔寫入', (context) => {
  const fixture = setupFixture(context);
  const { root, write, generated } = fixture;
  addModuleTable(fixture, 'src/game/skills', 'sample');
  addModuleTable(fixture, 'src/engine/private', 'misplaced');
  write('src/widgets/wiki/data/legacy.data.json', {});
  write('src/game/stages/deep_tide_rift/extra.schema.ts', 'export default {};');
  write('src/web/ui/wiki/data/wiki-loot.schema.json', {});
  const { diagnostics } = validateDataSchemas(root, {
    write: true, requiredTables: ['sample', 'removed'],
  });
  for (const pattern of [/重複.*sample/, /缺少.*removed/, /misplaced\.data\.json/, /legacy\.data\.json/, /extra\.schema\.ts/, /wiki-loot\.schema\.json/]) {
    assert.ok(diagnostics.some(line => pattern.test(line)), diagnostics.join('\n'));
  }
  assert.equal(fs.existsSync(path.join(root, generated)), false);
});

test('靜態載入器遇到無效引擎別名時回報本機解析錯誤', (context) => {
  const { root, write } = setupFixture(context);
  write('tsconfig.json', { compilerOptions: { paths: { '@engine': ['./src/engine/missing.ts'] } } });
  write('src/game/broken.ts', "export { step } from '@engine';");
  assert.throws(() => createStaticModuleLoader(root)('src/game/broken.ts'), /無法解析本機模組/);
});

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

test('介面資料只能由所屬元件的 model 匯入，正式入口可再匯出 schema 型別', () => {
  const model = 'src/web/ui/sample/model/rules.ts';
  const index = 'src/web/ui/sample/index.ts';
  const ui = 'src/web/ui/sample/ui/sample.ts';
  const external = 'src/web/ui/another/model/view.ts';
  const data = 'src/web/ui/sample/data/table.data.json';
  const schema = 'src/web/ui/sample/model/table.schema.ts';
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
  assert.equal(diagnostics.filter(({ code }) => code === 'MODULE_IMPORT').length, 3);
  assert.ok(diagnostics.some(({ code }) => code === 'DATA_SCHEMA_RUNTIME_IMPORT'));
});

test('百科資料只由百科 model 載入，頁面與其他元件只能引用公開入口', () => {
  const page = 'src/web/pages/title/ui/title.page.ts';
  const toolbar = 'src/web/ui/entry-toolbar/ui/toolbar.ts';
  const api = 'src/web/ui/wiki/index.ts';
  const model = 'src/web/ui/wiki/model/wiki-loot.ts';
  const data = 'src/web/ui/wiki/data/wiki-loot.data.json';
  const files = [page, toolbar, api, model, data];
  const edges = [
    { from: page, to: api, kind: 'import' },
    { from: toolbar, to: api, kind: 'import' },
    { from: api, to: model, kind: 'export' },
    { from: model, to: data, kind: 'import' },
  ];
  assert.deepEqual(validateGraph({ files, edges }), []);
  for (const [from, to] of [[page, data], [toolbar, model], [api, data]]) {
    const errors = validateGraph({ files, edges: [{ from, to, kind: 'import' }] });
    assert.ok(errors.some(error => error.code === 'MODULE_IMPORT'));
  }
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
  const { getFirstJobs, getSecondJobs, getStartSkill } = load('src/game/jobs/index.ts');
  const { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS, getJobSkillPool } = load('src/game/skills/index.ts');
  const { rollLevelUpChoices } = load('src/game/progression/picker-system.ts');
  const { createRuntimeSkillSlot } = load('src/game/skills/skill-executor.ts');
  const { resolvePickerCardIcon } = load('src/web/pages/battle/model/progression/picker-view.rules.ts');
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
  assert.deepEqual(constructors, ['web/ui/inspect-gear/model/gear-tooltip.ts']);
  assert.deepEqual(renderers, ['web/ui/controls/overlay/tooltip-content.component.ts']);
});

test('暫停與結算的提示沿用視窗的介面比例', () => {
  const summary = fs.readFileSync(new URL('../src/web/ui/pause-summary/ui/pause-summary.component.ts', import.meta.url), 'utf8');
  const base = fs.readFileSync(new URL('../src/web/shared/styles/base.css', import.meta.url), 'utf8');
  assert.equal(/--ui\s*:/u.test(summary), false, '暫停與結算須從根元素繼承介面比例');
  assert.match(summary, /\.overlay\s*>\s*ro-window\s*\{\s*--ro-tooltip-zoom:\s*1\s*;/u);
  assert.match(base, /\.overlay\s*>\s*\*\s*\{\s*zoom:\s*var\(--ui\)\s*;/u);
  assert.match(base, /\.tooltip\s*\{\s*zoom:\s*var\(--ro-tooltip-zoom,\s*var\(--ui\)\)\s*;/u);
});

test('無畫面戰鬥、續玩及塔重播符合戰場基準，且未載入 Angular 或 Three.js', () => {
  // 獨立行程避免其他測試已載入的 Angular 編譯器或模組快取影響判斷。
  execFileSync(process.execPath, [path.join(import.meta.dirname, 'check-headless-battle.mjs')]);
});

test('來源目錄只保留四個模組，禁止舊別名和未登記的深層別名', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const modules = ['engine', 'game', 'renderer', 'web'];
  const entries = fs.readdirSync(path.join(root, 'src')).filter(name => !name.startsWith('.'));
  assert.deepEqual(entries.sort(), modules);
  const { config } = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile);
  const aliases = Object.keys(config.compilerOptions.paths);
  assert.deepEqual(aliases.filter(key => !key.startsWith('@game') && !key.startsWith('@renderer')).sort(),
    ['@engine', '@web/*', '@web/app/build-info']);
  const files = ['app', 'pages', 'widgets', 'features', 'entities', 'shared'].map(name => 'src/' + name + '/index.ts');
  assert.deepEqual(validateGraph({ files, edges: [] }).map(d => d.code), files.map(() => 'UNCLASSIFIED_FILE'));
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

/** 以真實 TypeScript 解析驗證模組入口、頁面與未遷移路由可共存。 */
function setupModuleFixture(context) {
  const { root, write } = setupFixture(context);
  write('tsconfig.json', { compilerOptions: { module: 'preserve', paths: {
    '@engine': ['./src/engine/index.ts'],
    '@game': ['./src/game/index.ts'],
    '@game/jobs': ['./src/game/jobs/index.ts'],
    '@game/skills': ['./src/game/skills/index.ts'],
    '@game/monsters': ['./src/game/monsters/index.ts'],
    '@game/stages': ['./src/game/stages/index.ts'],
    '@game/characters': ['./src/game/characters/index.ts'],
    '@game/items': ['./src/game/items/index.ts'],
    '@game/equipment': ['./src/game/equipment/index.ts'],
    '@game/inventory': ['./src/game/inventory/index.ts'],
    '@game/presentation': ['./src/game/presentation/index.ts'],
    '@renderer': ['./src/renderer/index.ts'],
    '@renderer/preview': ['./src/renderer/preview/index.ts'],
    '@renderer/testing': ['./src/renderer/testing.ts'],
    '@web/*': ['./src/web/*'],
  } } });
  write('src/engine/index.ts', 'export const step = 1;');
  write('src/game/index.ts', "import { step } from '@engine';");
  write('src/game/presentation/index.ts', 'export type Frame = number;');
  write('src/renderer/index.ts', "import type { Frame } from '@game/presentation'; import 'three';");
  write('src/renderer/preview/index.ts', 'export {};');
  write('src/web/main.ts', "import './app/routes'; import '@renderer/preview';");
  write('src/web/app/routes.ts', "const page = () => import('@web/pages/battle');");
  write('src/web/pages/battle/index.ts', "import '@game'; import '@renderer'; import './view';");
  write('src/web/pages/battle/view.ts', "import '@angular/core';");
  return { root, write };
}

test('延遲路由可引用頁面入口，畫面可讀取遊戲型別', (context) => {
  const { root } = setupModuleFixture(context);
  assert.deepEqual(checkProject(root).diagnostics, []);
});

test('舊別名即使未設定或出現在測試與動態匯入中也必須拒絕', context => {
  const { root, write } = setupModuleFixture(context);
  const names = ['app', 'entities', 'features', 'pages', 'shared', 'widgets'];
  for (const name of names) {
    write('src/web/app/' + name + '.spec.ts', `const load = () => import('@${name}/missing');`);
  }
  const { diagnostics } = checkProject(root);
  assert.equal(diagnostics.length, names.length);
  for (const name of names) {
    assert.ok(diagnostics.some(d => d.code === 'FORBIDDEN_REFERENCE' &&
      d.from === 'src/web/app/' + name + '.spec.ts'), name);
  }
});

test('HUD 只可使用已登記的介面服務，禁止跨入單局或私有實作', context => {
  const { root, write } = setupModuleFixture(context);
  for (const name of ['locale', 'locale/testing', 'battle', 'storage']) {
    write('src/web/adapters/' + name + '/index.ts', 'export const value = 1;');
  }
  write('src/web/adapters/locale/private.ts', 'export const value = 1;');
  const hud = 'src/web/ui/battle-hud/view.ts';
  write(hud, "import { value } from '@web/adapters/locale';");
  assert.deepEqual(checkProject(root).diagnostics, []);
  for (const source of [
    "import '@web/adapters/battle';",
    "import '@web/adapters/storage';",
    "import '@web/adapters/locale/private';",
    "import '@web/adapters/locale/testing';",
    "import '../../adapters/locale';",
    "export * from '@web/adapters/locale';",
  ]) {
    write(hud, source);
    assert.ok(checkProject(root).diagnostics.some(d => d.from === hud && d.code === 'MODULE_IMPORT'), source);
  }
});

test('四個模組不可透過相對路徑、轉匯、型別或動態載入繞過公開入口與方向', (context) => {
  const { root, write } = setupModuleFixture(context);
  const cases = [
    ['engine/bad.ts', "export * from '@game';"],
    ['game/bad.ts', "type T = import('@renderer').T;"],
    ['game/bad.spec.ts', "import('../web/pages/battle');"],
    ['renderer/bad.ts', "export type { T } from '@web/pages/battle';"],
    ['renderer/cmd.ts', "import '@game';"],
    ['renderer/view.ts', "import '@game/presentation';"],
    ['web/pages/other/index.ts', "import '../battle';"],
    ['web/app/direct.ts', "import('../pages/battle/view');"],
    ['web/adapters/bad.ts', "export * from '../ui/panel';"],
    ['web/ui/panel.ts', "import '@web/pages/battle';"],
    ['web/shared/bad.ts', "import '../../game/index';"],
    ['app/bad.ts', "export * from '@engine';"],
    ['web/ui/old.ts', "import '../../pages/town';", 'UNRESOLVED_IMPORT'],
    ['game/deep.ts', "import '../engine/private';"],
    ['game/pkg.ts', "import type { T } from '@angular/core';", 'FORBIDDEN_REFERENCE'],
    ['game/sub.ts', "import('three/addons/loaders/GLTFLoader.js');", 'FORBIDDEN_REFERENCE'],
    ['engine/pkg.ts', "export type { T } from 'three';", 'FORBIDDEN_REFERENCE'],
    ['engine/io.ts', "import 'node:fs';", 'FORBIDDEN_REFERENCE'],
    ['renderer/pkg.ts', "import '@angular/common';", 'FORBIDDEN_REFERENCE'],
    ['pages/plaza/lib/scene.ts', "import 'three';", 'FORBIDDEN_REFERENCE'],
    ['web/ui/pkg.ts', "import 'three';", 'FORBIDDEN_REFERENCE'],
    ['web/ui/stale.ts', "import '@pages/town';", 'FORBIDDEN_REFERENCE'],
    ['web/ui/removed.ts', "import '@widgets/missing';", 'FORBIDDEN_REFERENCE'],
    ['web/ui/preview.ts', "import '@renderer/preview/index';", 'FORBIDDEN_REFERENCE'],
    ['web/ui/sprite.ts', "import '@renderer/sprites/paperdoll-layers';", 'FORBIDDEN_REFERENCE'],
    ['web/ui/private.ts', "import '../../renderer/preview/index';"],
    ['web/ui/deep.ts', "import '@engine/private';", 'FORBIDDEN_REFERENCE'],
  ];
  write('src/engine/private.ts', 'export {};');
  for (const [file, source] of cases) write('src/' + file, source);
  const { diagnostics } = checkProject(root);
  for (const [file, , code = 'MODULE_IMPORT'] of cases) {
    assert.ok(diagnostics.some(d => d.from === 'src/' + file && d.code === code), file);
  }
});

test('拒絕新舊目錄的 .data.ts，保留目錄入口與 JSON 資料', () => {
  const files = ['src/entities/item/model/bad.data.ts', 'src/game/items/bad.data.ts',
    'src/game/items/valid.catalog.ts', 'src/game/items/data/valid.data.json'];
  const errors = validateGraph({ files, edges: [] });
  assert.deepEqual(errors.filter(d => d.code === 'LEGACY_DATA_FILE').map(d => d.from), files.slice(0, 2));
});

test('遊戲資料留在 game，正式程式透過同領域的 catalog 讀取', () => {
  const src = path.resolve(import.meta.dirname, '../src');
  for (const entry of fs.readdirSync(src, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const relative = path.relative(src, file).replaceAll('\\', '/');
    if (relative.endsWith('.data.json')) {
      assert.ok(/^(game|web\/ui)\//.test(relative), relative);
    }
    if (!relative.startsWith('game/') || !relative.endsWith('.ts') || /\.(spec|test)\.ts$/.test(relative)) continue;
    const source = fs.readFileSync(file, 'utf8');
    if (!source.includes('.data.json')) continue;
    for (const { specifier } of extractModuleSpecifiers(source, file)) {
      if (!specifier.endsWith('.data.json')) continue;
      assert.match(relative, /\.catalog\.ts$/, relative);
      assert.match(specifier, /^\.\/data\/[^/]+\.data\.json$/, relative);
    }
  }
});

test('場景測試入口只能供戰鬥轉接器測試直接載入，正式程式不可使用', context => {
  const { root, write } = setupModuleFixture(context);
  write('src/renderer/testing.ts', "export { Scene } from 'three';");
  const spec = 'src/web/adapters/battle/view.spec.ts';
  write(spec, "import { Scene } from '@renderer/testing';");
  assert.deepEqual(checkProject(root).diagnostics, []);
  for (const [file, source] of [
    [spec, "export * from '@renderer/testing';"],
    [spec, "import 'three';"],
    [spec, "import '@renderer/testing/private';"],
    [spec, "import '../../../renderer/testing';"],
    ['src/web/adapters/battle/view.ts', "import '@renderer/testing';"],
    ['src/web/pages/battle/view.spec.ts', "import '@renderer/testing';"],
    ['src/renderer/index.ts', "export * from './testing';"],
  ]) {
    write(file, source);
    assert.ok(checkProject(root).diagnostics.some(d => d.from === file &&
      ['FORBIDDEN_REFERENCE', 'MODULE_IMPORT'].includes(d.code)), source);
  }
});

test('Renderer 只公開正式場景、輕量預覽及測試入口。預覽的相依鏈不可載入 Three.js', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const { config } = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile);
  const aliases = Object.entries(config.compilerOptions.paths).filter(([key]) => key.startsWith('@renderer'));
  assert.deepEqual(Object.fromEntries(aliases), {
    '@renderer': ['./src/renderer/index.ts'],
    '@renderer/preview': ['./src/renderer/preview/index.ts'],
    '@renderer/testing': ['./src/renderer/testing.ts'],
  });
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, root);
  const files = new Set([path.join(root, 'src/renderer/preview/index.ts')]);
  // Set 迭代時也會走訪新加入的檔案，避免透過共用函式間接引入三維場景。
  for (const file of files) {
    for (const { kind, specifier } of extractModuleSpecifiers(fs.readFileSync(file, 'utf8'), file)) {
      if (kind === 'type-import' || kind === 'type-export') continue;
      assert.doesNotMatch(specifier, /^three(?:\/|$)/, file);
      const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule;
      assert.ok(target, file + ' ' + specifier);
      if (!target.isExternalLibraryImport) files.add(target.resolvedFileName);
    }
  }
});

test('專案只設定遊戲根入口、畫面型別和八個領域的精確別名', () => {
  const file = path.resolve(import.meta.dirname, '../tsconfig.json');
  const { config, error } = ts.readConfigFile(file, ts.sys.readFile);
  assert.equal(error, undefined);
  const paths = Object.entries(config.compilerOptions.paths).filter(([name]) => name.startsWith('@game'));
  assert.deepEqual(Object.fromEntries(paths), {
    '@game': ['./src/game/index.ts'],
    '@game/presentation': ['./src/game/presentation/index.ts'],
    '@game/jobs': ['./src/game/jobs/index.ts'],
    '@game/skills': ['./src/game/skills/index.ts'],
    '@game/monsters': ['./src/game/monsters/index.ts'],
    '@game/stages': ['./src/game/stages/index.ts'],
    '@game/characters': ['./src/game/characters/index.ts'],
    '@game/items': ['./src/game/items/index.ts'],
    '@game/equipment': ['./src/game/equipment/index.ts'],
    '@game/inventory': ['./src/game/inventory/index.ts'],
  });
});

test('Web 可分開載入八個領域，深層匯入和錯誤的別名目標均須失敗', (context) => {
  const { root, write } = setupModuleFixture(context);
  const from = 'src/web/adapters/catalog.ts';
  const domains = ['jobs', 'skills', 'monsters', 'stages', 'characters', 'items', 'equipment', 'inventory'];
  for (const domain of [...domains, 'run-items']) write(`src/game/${domain}/index.ts`, 'export {};');
  write(from, domains.map(domain => `import '@game/${domain}';`).join('\n'));
  assert.deepEqual(checkProject(root).diagnostics, []);

  for (const [file, source, code] of [
    [from, "import '@game/jobs/index';", 'FORBIDDEN_REFERENCE'],
    [from, "import('@game/skills/data/skills.data.json');", 'FORBIDDEN_REFERENCE'],
    [from, "export * from '@game/private';", 'FORBIDDEN_REFERENCE'],
    [from, "export * from '@game/items/index';", 'FORBIDDEN_REFERENCE'],
    [from, "import type { GearInstance } from '@game/equipment/equipment.types';", 'FORBIDDEN_REFERENCE'],
    [from, "import('@game/inventory/data/inventory-options.data.json');", 'FORBIDDEN_REFERENCE'],
    ['src/renderer/gear.ts', "import type { GearInstance } from '@game/equipment';", 'MODULE_IMPORT'],
    [from, "import '../../game/monsters';", 'MODULE_IMPORT'],
    ['src/engine/tick.ts', "import '@game/stages';", 'MODULE_IMPORT'],
    ['src/game/other.ts', "import '@game/characters';", 'MODULE_IMPORT'],
  ]) {
    write(file, source);
    assert.ok(checkProject(root).diagnostics.some(d => d.from === file && d.code === code), source);
    write(file, 'export {};');
  }

  write('tsconfig.json', { compilerOptions: { module: 'preserve', paths: {
    '@game/jobs': ['./src/game/skills/index.ts'],
  } } });
  write(from, "import '@game/jobs';");
  assert.ok(checkProject(root).diagnostics.some(d => d.from === from && d.code === 'MODULE_IMPORT'));
});

test('首領清冊隨原作宣告移動，保留 UTF-8 位元組位置，拒絕缺段或截斷', context => {
  const { root, write } = setupFixture(context);
  const file = path.join(root, 'sample.js');
  const prefix = '略過前段。const We = ["城堡"];';
  write('sample.js', prefix + 'const key = 1;for(const a of We){}');
  const { tree, offset } = readBundleSection(file, 3, 200, 'const We', 'for(const a of We)');
  assert.equal(tree.statements.length, 2);
  assert.equal(offset(tree.statements[1]), Buffer.byteLength(prefix));
  assert.throws(() => readBundleSection(file, 3, 200, 'const X', 'for('), /找不到起點 const X/);
  assert.throws(() => readBundleSection(file, 3, Buffer.byteLength(prefix), 'const We', 'for('), /找不到終點 for/);
  assert.throws(() => readBundleSection(file, 3, 200, 'const We', ']'), /語法不完整/);
});

test('模擬器及劇情規則不會透過音效或其他轉接載入關卡畫面', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const { files, edges } = collectSourceGraph(root);
  const entries = [
    'src/game/index.ts', 'src/game/stages/index.ts', 'src/game/inventory/index.ts', 'src/game/characters/index.ts',
    'src/game/runtime/battle-simulator.ts', 'src/game/stages/gameplay-registry.ts',
  ];
  const imports = new Map();
  for (const { from, to, kind } of edges) {
    if (kind === 'type-import' || kind === 'type-export') continue;
    if (!imports.has(from)) imports.set(from, []);
    imports.get(from).push(to);
  }
  // 逐層追蹤執行期轉匯。單看模擬器的直接匯入會漏掉共用常數帶入的畫面。
  const reachable = new Set(entries);
  for (const entry of entries) assert.ok(files.includes(entry), entry);
  for (const file of reachable) {
    for (const target of imports.get(file) ?? []) reachable.add(target);
  }
  for (const file of reachable) {
    assert.match(file, /^src\/(?:game|engine)\//, file);
  }
  for (const file of [
    'src/web/adapters/battle/stages/registry.ts', 'src/renderer/stages/registry.ts',
    'src/renderer/stages/prt_castle/castle-elite-fight-view.ts', 'src/renderer/stages/sunken/story-view.ts',
  ]) {
    assert.ok(files.includes(file), file);
    assert.ok(!reachable.has(file), file);
  }
});

test('共用戰鬥流程只透過註冊表啟用具體關卡，首領可讀取深潮招式資料及落點', () => {
  const { edges } = collectSourceGraph(path.resolve(import.meta.dirname, '..'));
  const violations = edges.filter(({ from, to }) =>
    /^src\/game\/(?:runtime|spawning|bosses|modes\/festival|loot)\//.test(from)
    && !from.endsWith('.spec.ts') && /^src\/game\/stages\/[^/]+\//.test(to)
    && !(from === 'src/game/bosses/deep_tide_rift/deep-tide-atoms.ts'
      && /^src\/game\/stages\/deep_tide_rift\/deep-tide-attacks\.(?:catalog|rules)\.ts$/.test(to)));
  assert.deepEqual(violations, []);
});

test('具名的純字串列舉須從常數推導型別，欄位選取與物件聯集保持原有型別', () => {
  const root = path.resolve(import.meta.dirname, '../src');
  const aliases = [];
  for (const file of fs.readdirSync(root, { recursive: true })) {
    if (!file.endsWith('.ts') || file.endsWith('.d.ts') || file.endsWith('.generated.ts')) continue;
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    if (!text.includes('|')) continue;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
    /** 只檢查具名別名本身，不改變 Pick、Omit 或事件物件內的辨識欄位。 */
    function visit(node) {
      if (ts.isTypeAliasDeclaration(node) && ts.isUnionTypeNode(node.type)
        && node.type.types.every(member => ts.isLiteralTypeNode(member) && ts.isStringLiteral(member.literal))) {
        aliases.push(file + ' ' + node.name.text);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  assert.deepEqual(aliases, []);
});

test('首頁語系、偏好設定與紙娃娃不預載塔樓、戰鬥及物品目錄', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const { files, edges } = collectSourceGraph(root);
  const entries = [
    'src/web/adapters/locale/index.ts', 'src/web/adapters/storage/index.ts',
    'src/web/adapters/assets/manifest-loader.ts', 'src/web/adapters/assets/paperdoll-composer.ts',
  ];
  for (const entry of entries) assert.ok(files.includes(entry), entry);
  const reachable = new Set(entries);
  for (const file of reachable) {
    for (const edge of edges) {
      if (edge.from !== file || edge.kind === 'dynamic-import' || edge.kind === 'type-import' || edge.typeOnly) continue;
      reachable.add(edge.to);
    }
  }
  for (const file of ['src/web/adapters/storage/tower/index.ts', 'src/game/stages/index.ts',
    'src/game/skills/index.ts', 'src/game/equipment/index.ts', 'src/game/items/index.ts']) {
    assert.ok(!reachable.has(file), file);
  }
});

test('七份資料表的武器欄位與精煉權重鍵均拒絕未登記的類型', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const load = createStaticModuleLoader(root);
  const cases = [
    ['equipment', 'equipment', ['catalog', 'EQUIPMENT_CATALOG', '1104', 'wtype']],
    ['cosmetics', 'cosmetic-catalog', ['catalog', 'COSMETIC_DEFINITIONS', 0, 'wtype']],
    ['items', 'rarity', ['catalog', 'TWO_HANDED_WEAPON_TYPES', 0]],
    ['items', 'rarity', ['catalog', 'PIERCE_ELIGIBLE_WEAPON_TYPES', 0]],
    ['equipment', 'refine', ['catalog', 'MAGIC_WEAPON_TYPES', 0]],
    ['equipment', 'refine', ['catalog', 'WEAPON_TYPE_POWER_WEIGHTS', 'unknown_weapon']],
    ['skills', 'skill-specs', ['active', 'holy_smite', 'weapons', 0]],
    ['talents', 'talents', ['nodes', 'swordsman.0.sword_mastery', 'weapons', 0]],
    ['talents', 'talents', ['nodes', 'swordsman.1.auto_berserk', 'gearStatWeapons', 0]],
    ['talents', 'talent-effects', ['details', 'thief.1.dagger', 'gearStat', 'weapons', 0]],
  ];
  for (const [folder, name, keys] of cases) {
    const schema = load(`src/game/${folder}/${name}.schema.ts`).default;
    const data = structuredClone(load(`src/game/${folder}/data/${name}.data.json`));
    const parent = keys.slice(0, -1).reduce((value, key) => value[key], data);
    const key = keys.at(-1);
    // 權重表驗證的是物件鍵，需使用合法數值才能排除因數值錯誤而拒絕的情況。
    parent[key] = key === 'unknown_weapon' ? 0.5 : 'unknown_weapon';
    const result = schema.safeParse(data);
    assert.equal(result.success, false, name);
    const [issue] = result.error.issues;
    if (key === 'unknown_weapon') {
      assert.equal(issue.code, 'unrecognized_keys');
      assert.deepEqual(issue.keys, [key]);
      assert.deepEqual(issue.path, keys.slice(0, -1));
    } else {
      assert.deepEqual(issue.path, keys);
    }
  }
});

test('禁止韓文識別碼回到資料鍵、遊戲規則與跳脫字串，保留舊格式測試', (context) => {
  const { root, write, source } = setupFixture(context);
  const rule = 'src/game/items/sample.ts';
  const spec = 'src/game/items/sample.spec.ts';
  write(source, { weights: { 검: 0.35 } });
  write(rule, "// 검\nconst types = { 검: 'sword', bow: '\\uD65C' };");
  write(spec, "const old = '검';");
  const { diagnostics } = checkDataLocalization(root, [source, rule, spec]);
  assert.deepEqual(diagnostics.map(({ from, line }) => [from, line]), [[source, 1], [rule, 2], [rule, 2]]);
});
