import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { extractModuleSpecifiers, validateGraph } from './check-boundaries.mjs';
import { fingerprintData } from './check-data-baseline.mjs';
import { scanSpanishResidue } from './check-spanish-residue.mjs';
import { validateDataSchemas } from './generate-data-schemas.mjs';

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
