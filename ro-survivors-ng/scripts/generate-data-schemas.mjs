import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toJSONSchema } from 'zod';
import { flattenCatalog, readLocaleTree } from './i18n-locales.mjs';
import { translationKeyPattern } from './i18n-key-usage.mjs';
import { createStaticModuleLoader } from './load-static-module.mjs';
import projectTables from './required-data-tables.json' with { type: 'json' };

const legacyDataPath = /^(src\/(?:entities|features|widgets|pages)\/[^/]+)\/data\/([^/]+)\.data\.json$/;
const moduleDataPath = /^(src\/(?:game(?:\/[^/]+)+|web\/ui\/(?:wiki|skill-tooltip|read-changelog)))\/data\/([^/]+)\.data\.json$/;

/** 檢查資料與兩種 schema。正式專案須保留所有必要資料表，任一診斷都會阻止寫入。 */
export function validateDataSchemas(root, { write = false, requiredTables = [] } = {}) {
  const load = createStaticModuleLoader(root);
  const sources = fs.readdirSync(path.join(root, 'src'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .sort();
  const files = new Set(sources);
  const localeIndex = JSON.parse(fs.readFileSync(path.join(root, 'public/locales/index.json'), 'utf8'));
  const translations = flattenCatalog(readLocaleTree(root, 'zh-tw', localeIndex));
  const diagnostics = [];
  const outputs = [];
  const tables = new Map();
  const expectedSchemas = new Set();
  let inspected = 0;

  for (const file of sources) {
    if (!file.endsWith('.data.json')) continue;
    inspected++;
    const legacy = legacyDataPath.exec(file);
    const data = legacy ?? moduleDataPath.exec(file);
    if (!data) {
      diagnostics.push(`${file}：資料檔須放在舊 slice、遊戲領域或核定 Web 元件的 data/。`);
      continue;
    }
    const [, slice, name] = data;
    if (tables.has(name)) {
      diagnostics.push(`重複登錄資料表 ${name}：${tables.get(name)}、${file}。`);
    }
    tables.set(name, file);
    const schemaFile = `${slice}/${legacy ? 'model/' : ''}${name}.schema.ts`;
    const outputFile = `${slice}/data/${name}.schema.json`;
    expectedSchemas.add(schemaFile);
    expectedSchemas.add(outputFile);
    if (!files.has(schemaFile)) {
      diagnostics.push(`${file}：缺少 ${schemaFile}。`);
      continue;
    }
    try {
      const shape = load(schemaFile).default;
      if (typeof shape?.safeParse !== 'function') throw new Error(`${schemaFile} 須預設匯出 zod schema。`);
      const value = load(file);
      const result = shape.safeParse(value);
      if (!result.success) {
        for (const issue of result.error.issues) {
          diagnostics.push(`${file} #${issue.path.join('.')}：${issue.message}`);
        }
      }
      const expectedPath = `./${name}.schema.json`;
      if (value?.$schema !== expectedPath) diagnostics.push(`${file}：$schema 須指向 ${expectedPath}。`);
      if (typeof value?.$source !== 'string' || !value.$source.trim()) diagnostics.push(`${file}：$source 須記錄原作資料來源。`);
      checkTranslationKeys(value, [], file, localeIndex, translations, diagnostics);
      const expected = JSON.stringify(toJSONSchema(shape), null, 2) + '\n';
      const output = path.join(root, outputFile);
      if (write) outputs.push([output, expected]);
      else if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== expected) {
        diagnostics.push(`${outputFile}：JSON Schema 缺少或過期。請執行 pnpm run generate:data-schemas。`);
      }
    } catch (error) {
      diagnostics.push(`${file}：${error.message}`);
    }
  }
  for (const file of sources) {
    if (/\.schema\.(ts|json)$/.test(file) && !expectedSchemas.has(file)) {
      diagnostics.push(`${file}：缺少對應的資料檔或 schema 位置有誤。`);
    }
  }
  for (const name of requiredTables) {
    if (!tables.has(name)) diagnostics.push(`缺少必要資料表 ${name}。`);
  }
  if (!diagnostics.length) {
    for (const [output, content] of outputs) fs.writeFileSync(output, content);
  }
  return { inspected, diagnostics };
}

/** 檢查已登錄領域的語言 key，並跳過 JSON 的來源與編輯器設定。 */
function checkTranslationKeys(value, location, file, domains, translations, diagnostics) {
  if (typeof value === 'string' && translationKeyPattern.test(value)
    && Object.hasOwn(domains, value.split('.')[0]) && !translations.has(value)) {
    diagnostics.push(`${file} #${location.join('.')}：繁中缺少語言 key ${value}。`);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (key === '$schema' || key === '$source') continue;
      checkTranslationKeys(child, [...location, key], file, domains, translations, diagnostics);
    }
  }
}

const script = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === script) {
  const [option] = process.argv.slice(2);
  if (option && option !== '--check') throw new Error('用法：generate-data-schemas.mjs [--check]');
  const { inspected, diagnostics } = validateDataSchemas(path.resolve(path.dirname(script), '..'), {
    write: !option, requiredTables: projectTables,
  });
  for (const diagnostic of diagnostics) console.error(diagnostic);
  if (diagnostics.length) process.exitCode = 1;
  else console.log(`已驗證 ${inspected} 份資料及 JSON Schema。`);
}
