import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 從原作 bundle 抽出所有行內五語呼叫（main-B5fPZH1M.js 的 S(es,en,zh,pt,ja)、
 * save-transfer.js 的 translate(es,en,zh,pt,ja)），輸出 JSON 主字典。
 * 用法：node scripts/extract-bundle-i18n.mjs <bundleRoot> <outputJson>
 */

function extractCalls(sourceText, fnName) {
  const out = [];
  // 以 fnName("..." 開頭，抓 5 個字串參數（支援單引號/雙引號，不支援跨行）。
  const re = new RegExp(`${fnName}\\(((?:[^()]|\\([^()]*\\))*)\\)`, 'g');
  for (const m of sourceText.matchAll(re)) {
    const args = m[1];
    const strings = [];
    const strRe = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'/g;
    let sm;
    while ((sm = strRe.exec(args)) !== null) {
      strings.push(sm[1] ?? sm[2]);
    }
    if (strings.length === 5) {
      out.push({ es: strings[0], en: strings[1], zh: strings[2], pt: strings[3], ja: strings[4] });
    }
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? process.cwd();
  const output = process.argv[3] ?? path.join(root, 'bundle-i18n.json');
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
}
