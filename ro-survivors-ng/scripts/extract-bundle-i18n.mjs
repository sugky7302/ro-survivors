import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 從原作 bundle 抽出所有行內五語呼叫（main-B5fPZH1M.js 的 S(es,en,zh,pt,ja)、
 * save-transfer.js 的 translate(es,en,zh,pt,ja)），輸出 JSON 主字典。
 * 用法：node scripts/extract-bundle-i18n.mjs <bundleRoot> <outputJson>
 */

/**
 * 讀取一個字串常值（"、' 或 `），回傳 [內容, 結束後的位置]。
 * 樣板字串的 ${...} 會換成 {0}、{1}…，與 catalog.ts 的數字樣板一致；
 * ${...} 內可以有任意層的括號、大括號與字串。
 */
function readString(text, start) {
  const quote = text[start];
  let out = '';
  let slot = 0;
  let i = start + 1;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\\') {
      out += text.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (ch === quote) return [out, i + 1];
    if (quote === '`' && ch === '$' && text[i + 1] === '{') {
      i = skipExpression(text, i + 2, '}');
      out += `{${slot++}}`;
      continue;
    }
    out += ch;
    i += 1;
  }
  return [null, text.length];
}

/** 從 start 跳過一段運算式，直到深度歸零的 close 字元；回傳 close 之後的位置。 */
function skipExpression(text, start, close) {
  let depth = 0;
  let i = start;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      i = readString(text, i)[1];
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0 && ch === close) return i + 1;
      depth -= 1;
    }
    i += 1;
  }
  return text.length;
}

/**
 * 找出所有 fnName(a, b, c, d, e) 呼叫，五個參數都必須是字串常值。
 * 用掃描器處理字串、樣板字串與任意層巢狀括號，不用正規表示式比對呼叫本身。
 */
function extractCalls(sourceText, fnName) {
  const out = [];
  const head = new RegExp(`(?<![\\w$.])${fnName}\\(`, 'g');
  for (const m of sourceText.matchAll(head)) {
    let i = m.index + m[0].length;
    const strings = [];
    let ok = true;
    while (i < sourceText.length) {
      while (/\s/.test(sourceText[i])) i += 1;
      const ch = sourceText[i];
      if (ch !== '"' && ch !== "'" && ch !== '`') { ok = false; break; }
      const [value, next] = readString(sourceText, i);
      if (value === null) { ok = false; break; }
      strings.push(value);
      i = next;
      while (/\s/.test(sourceText[i])) i += 1;
      if (sourceText[i] === ',') {
        i += 1;
        while (/\s/.test(sourceText[i])) i += 1;
        // 允許最後一個參數後面的逗號（多行格式的程式常見）。
        if (sourceText[i] === ')') break;
        continue;
      }
      if (sourceText[i] === ')') break;
      ok = false;
      break;
    }
    if (ok && strings.length === 5) {
      out.push({ es: strings[0], en: strings[1], zh: strings[2], pt: strings[3], ja: strings[4] });
    }
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? process.cwd();
  const output = process.argv[3] ?? path.join(root, 'bundle-i18n.json');
  const inlineOutput = process.argv[4] ?? path.join(root, '..', 'ro-survivors-ng', 'src', 'shared', 'lib', 'i18n', 'data', 'recovered-inline.ts');
  const main = fs.readFileSync(path.join(root, 'build', 'main-B5fPZH1M.js'), 'utf8');
  const saveTransfer = fs.readFileSync(path.join(root, 'save-transfer.js'), 'utf8');

  const entries = [...extractCalls(main, 'S'), ...extractCalls(saveTransfer, 'translate')];
  const dict = {};
  for (const entry of entries) {
    if (!entry.es || !entry.en || !entry.zh || !entry.pt || !entry.ja) continue;
    dict[entry.es] = { en: entry.en, zh: entry.zh, pt: entry.pt, ja: entry.ja };
  }
  fs.writeFileSync(output, JSON.stringify(dict, null, 2));
  console.log(`抽出 ${Object.keys(dict).length} 個五語鍵 → ${output}`);

  const lines = [
    '/**',
    ' * 由 scripts/extract-bundle-i18n.mjs 自原作 bundle 產生（行內五語 S()/translate() 呼叫）。',
    ' * 重新產生：node scripts/extract-bundle-i18n.mjs <bundleRoot> <json> <此檔路徑>',
    ' * 優先序低於手動字典：catalog.ts 合併時手動 translations 覆蓋此檔。',
    ' * 不要手動編輯。',
    ' */',
    'export const recoveredInline: Readonly<Record<string, { readonly en: string; readonly zh: string; readonly pt: string; readonly ja: string }>> = {',
  ];
  for (const [es, v] of Object.entries(dict).sort()) {
    const esc = (s) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
    lines.push(`  "${esc(es)}": { en: "${esc(v.en)}", zh: "${esc(v.zh)}", pt: "${esc(v.pt)}", ja: "${esc(v.ja)}" },`);
  }
  lines.push('};');
  fs.writeFileSync(inlineOutput, lines.join('\n'));
  console.log(`寫入 recovered-inline.ts → ${inlineOutput}`);

  // 檢查 standalone.ts 的 key 不應出現在原作 bundle（否則應改由 recoveredInline 提供）。
  const standalonePath = path.join(path.dirname(inlineOutput), 'standalone.ts');
  if (fs.existsSync(standalonePath)) {
    const standalone = fs.readFileSync(standalonePath, 'utf8');
    const bad = [];
    for (const m of standalone.matchAll(/(?:^|,)\s*['"]((?:[^'"\\]|\\.)*)['"]\s*:\s*\{/g)) {
      const key = JSON.parse(`"${m[1]}"`);
      if (dict[key] !== undefined) bad.push(key);
    }
    if (bad.length) {
      console.error(`standalone.ts 含原作 bundle 已有的 key（應移到 recovered-inline）：${bad.map((k) => JSON.stringify(k)).join('、')}`);
      process.exitCode = 1;
    }
  }
}
