#!/usr/bin/env node
/**
 * 從原作 soul_linker 抽出三本名稱字典 JL（zh-TW）、YL（pt-BR）、XL（ja），
 * 合併為單一五欄名稱字典，產生 src/shared/lib/i18n/data/recovered-names.ts。
 * 用法：node scripts/extract-name-dictionaries.mjs <bundleRoot> [輸出檔]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** 找出 soul_linker-*.js 檔案路徑。 */
function findSoulLinker(root) {
  const buildDir = path.join(root, 'build');
  const entries = fs.readdirSync(buildDir).filter((f) => /^soul_linker-.*\.js$/.test(f));
  if (entries.length !== 1) {
    throw new Error(`build 目錄應恰好有一個 soul_linker-*.js（找到 ${entries.length} 個）`);
  }
  return path.join(buildDir, entries[0]);
}

/**
 * 由 start（指向 '{'）讀出一個平衡的物件常值，回傳 [文字內容, 結束位置]。
 * 尊重雙引號、單引號與樣板字串以及反斜線跳脫。
 */
function readObject(source, start) {
  let depth = 0;
  let i = start;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      i += 1;
      while (i < source.length) {
        const c = source[i];
        if (c === '\\') { i += 2; continue; }
        if (c === quote) { i += 1; break; }
        i += 1;
      }
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return [source.slice(start, i + 1), i + 1];
    }
    i += 1;
  }
  throw new Error('找不到物件的結束括號');
}

/** 找出 NAME={ 的 '{' 起始位置（NAME 為 JL / YL / XL，可能為 const 列表中的一員）。 */
function findDictStart(source, name) {
  const re = new RegExp(`(?<![A-Za-z0-9_$])${name}=\\{`);
  const m = re.exec(source);
  if (!m) throw new Error(`找不到 ${name}={`);
  return m.index + m[0].length - 1;
}

/** 把物件文字解析成 { key: value }（鍵可為字串常值或未引號的 JS 識別字，值必須是字串常值）。 */
function parsePairs(objectText) {
  const out = {};
  const re = /(?:"((?:[^"\\]|\\.)*)"|([A-Za-z_$][A-Za-z0-9_$]*))\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  for (const m of objectText.matchAll(re)) {
    const key = m[1] !== undefined ? JSON.parse(`"${m[1]}"`) : m[2];
    const value = JSON.parse(`"${m[3]}"`);
    out[key] = value;
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? process.cwd();
  const output = process.argv[3] ?? path.join(
    root, '..', 'ro-survivors-ng', 'src', 'shared', 'lib', 'i18n', 'data', 'recovered-names.ts',
  );
  const soulLinker = findSoulLinker(root);
  const source = fs.readFileSync(soulLinker, 'utf8');

  const jl = parsePairs(readObject(source, findDictStart(source, 'JL'))[0]);
  const yl = parsePairs(readObject(source, findDictStart(source, 'YL'))[0]);
  const xl = parsePairs(readObject(source, findDictStart(source, 'XL'))[0]);

  const keys = [...new Set([...Object.keys(jl), ...Object.keys(yl), ...Object.keys(xl)])].sort();
  const esc = (s) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');

  const lines = [
    '/**',
    ' * 名稱字典：原作 soul_linker 的 JL（zh-TW）、YL（pt-BR）、XL（ja）合併，鍵為英文原名。',
    ` * 由 scripts/extract-name-dictionaries.mjs 自 ${path.basename(soulLinker)} 產生；不要手動編輯。`,
    ' * 重新產生：node scripts/extract-name-dictionaries.mjs <bundleRoot> <此檔路徑>',
    ' * es 與 en 直接使用英文原名（原作 Op 對 es/en 保持原文）；某語系原作缺值時省略該欄，查表回傳原文。',
    ' */',
    'export const recoveredNames: Readonly<Record<string, { readonly zh?: string; readonly pt?: string; readonly ja?: string }>> = {',
  ];
  for (const key of keys) {
    const columns = [];
    if (jl[key] !== undefined) columns.push(`zh: "${esc(jl[key])}"`);
    if (yl[key] !== undefined) columns.push(`pt: "${esc(yl[key])}"`);
    if (xl[key] !== undefined) columns.push(`ja: "${esc(xl[key])}"`);
    lines.push(`  "${esc(key)}": { ${columns.join(', ')} },`);
  }
  lines.push('};');
  fs.writeFileSync(output, lines.join('\n'));
  console.log(
    `名稱字典：JL ${Object.keys(jl).length}、YL ${Object.keys(yl).length}、XL ${Object.keys(xl).length}，` +
    `合併 ${keys.length} 鍵 → ${output}`,
  );
}
