import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { collectKeyUses, translationKeyPattern } from './i18n-key-usage.mjs';
import { domains, flattenCatalog, localeFolders, readLocaleTree } from './i18n-locales.mjs';

/**
 * 列出 JSON 原文中同一物件內重複的 key。
 * JSON.parse 只保留最後一個值且不報錯，所以必須檢查語法樹。
 */
function findDuplicateKeys(filename) {
  const source = ts.parseJsonText(filename, fs.readFileSync(filename, 'utf8'));
  const duplicates = [];

  /** 走訪語法樹，並以完整 key 路徑記錄重複位置。 */
  function visit(node, prefix) {
    if (!ts.isObjectLiteralExpression(node)) {
      ts.forEachChild(node, (child) => visit(child, prefix));
      return;
    }
    const seen = new Set();
    for (const property of node.properties) {
      const key = prefix + property.name.text;
      const { line } = source.getLineAndCharacterOfPosition(property.getStart(source));
      if (seen.has(key)) duplicates.push({ key, line: line + 1 });
      seen.add(key);
      visit(property.initializer, `${key}.`);
    }
  }
  visit(source, '');
  return duplicates;
}

/** 檢查領域索引和各語系的檔案及字串結構。 */
export function checkI18nKeys(root, uses = collectKeyUses(root)) {
  const base = path.join(root, 'public/locales');
  const layout = JSON.parse(fs.readFileSync(path.join(base, 'index.json'), 'utf8'));
  const errors = [];
  const warnings = [];
  const prefix = 'public/locales';

  /** 記錄檔案及訊息，讓架構檢查可以顯示失敗位置。 */
  function report(list, file, message) {
    list.push({ file: `${prefix}/${file}`, message });
  }

  const expected = new Set();
  for (const domain of new Set([...domains, ...Object.keys(layout)])) {
    const files = layout[domain];
    const filePattern = new RegExp(`^${domain}(?:/[A-Za-z0-9]+)?\\.json$`);
    if (!domains.includes(domain) || !Array.isArray(files) || !files.length
      || files.some((file) => typeof file !== 'string' || !filePattern.test(file) || expected.has(file))
      || new Set(files).size !== files.length) {
      report(errors, 'index.json', `領域 ${domain} 的索引路徑無效或重複。`);
      continue;
    }
    for (const file of files) expected.add(file);
  }
  if (errors.length) return { errors, warnings, count: 0 };

  /** 取得語系的完整 key 集合及實際分檔。 */
  function readLocale(folder, issues) {
    for (const file of expected) {
      const filename = path.join(base, folder, file);
      if (!fs.existsSync(filename)) {
        report(issues, `${folder}/${file}`, '缺少領域檔。');
        continue;
      }
      // 重複 key 會靜默覆蓋譯文，任何語系都視為錯誤。
      for (const { key, line } of findDuplicateKeys(filename)) {
        report(errors, `${folder}/${file}:${line}`, `重複的 key ${key}。`);
      }
    }
    const directory = path.join(base, folder);
    if (fs.existsSync(directory)) {
      const files = fs.readdirSync(directory, { recursive: true, withFileTypes: true });
      for (const entry of files) {
        if (!entry.isFile()) continue;
        const relative = path.relative(directory, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/');
        if (!expected.has(relative)) report(errors, `${folder}/${relative}`, '領域檔未列在索引。');
      }
    }
    const keys = flattenCatalog(readLocaleTree(root, folder, layout));
    for (const [key, value] of keys) {
      if (!translationKeyPattern.test(key)) report(errors, folder, `翻譯 key 格式無效 ${key}。`);
      if (!value.trim()) {
        report(issues, folder, `翻譯為空 ${key}。`);
        keys.delete(key);
      }
    }
    return keys;
  }

  const reference = readLocale(localeFolders['zh-TW'], errors);
  for (const { text, file, line } of uses) {
    if (translationKeyPattern.test(text)) {
      if (!reference.has(text)) errors.push({ file: `${file}:${line}`, message: `繁中缺少 key ${text}。` });
    } else {
      errors.push({ file: `${file}:${line}`, message: `介面必須使用語言 key，收到 ${JSON.stringify(text)}。` });
    }
  }
  for (const folder of Object.values(localeFolders)) {
    if (folder === localeFolders['zh-TW']) continue;
    const keys = readLocale(folder, warnings);
    const missing = [...reference.keys()].filter((key) => !keys.has(key));
    const extra = [...keys.keys()].filter((key) => !reference.has(key));
    if (missing.length) report(warnings, folder, `缺少 ${missing.length} 個 key，使用繁中後備。\n  ${missing.join('\n  ')}`);
    if (extra.length) report(errors, folder, `包含繁中未定義的 key。\n  ${extra.join('\n  ')}`);
  }
  return { errors, warnings, count: reference.size };
}
