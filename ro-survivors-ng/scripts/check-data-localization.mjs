import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const hangul = /\p{Script=Hangul}/u;
const dataFile = /(?:\.data\.(?:json|ts)|\/model\/data\/[^/]+\.ts)$/;
const languageData = /^src\/(?:web\/adapters\/locale\/|web\/ui\/read-changelog\/)/;
const exceptionsPath = fileURLToPath(new URL('./data-localization-exceptions.json', import.meta.url));

/** 收集需要語系鍵的字串與行號。JSON 另保留欄位名稱供核對識別碼。 */
export function readCjkValues(sourceText, filename) {
  const json = filename.endsWith('.json');
  const source = ts.createSourceFile(filename, sourceText, ts.ScriptTarget.Latest, true,
    json ? ts.ScriptKind.JSON : ts.ScriptKind.TS);
  const values = [];
  /** 陣列元素沿用所屬欄位。只有資料表根物件的來源資訊可略過。 */
  function visit(node, field) {
    if (json && ts.isPropertyAssignment(node)) {
      field = node.name.text;
      if (ts.isExpressionStatement(node.parent.parent) && (field === '$source' || field === '$schema')) return;
    }
    const text = ts.isStringLiteralLike(node) || ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) || ts.isTemplateTail(node) ? node.text : undefined;
    // 類型可能是精煉權重表的鍵。若只檢查值，改回舊鍵仍會通過語系檢查。
    if (text !== undefined && cjk.test(text) && (node.parent?.name !== node || (json && hangul.test(text)))) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      values.push({ line: line + 1, text, ...(json && { field }) });
    }
    ts.forEachChild(node, child => visit(child, field));
  }
  visit(source);
  return values;
}

/** 獨立探索資料檔，避免 TypeScript 依賴圖遺漏 JSON 或未匯入的資料。 */
export function checkDataLocalization(projectRoot, selection) {
  const files = selection ?? fs.readdirSync(path.join(projectRoot, 'src'), { recursive: true })
    .map((file) => 'src/' + file.replaceAll('\\', '/'));
  const allowed = JSON.parse(fs.readFileSync(exceptionsPath, 'utf8'));
  const inspected = files.filter((file) => dataFile.test(file) && (file.endsWith('.json') || !languageData.test(file)));
  const diagnostics = [];
  for (const file of inspected) {
    const source = fs.readFileSync(path.join(projectRoot, file), 'utf8');
    const allowance = allowed[file]?.fields ?? {};
    for (const { line, text, field } of readCjkValues(source, file)) {
      const quotas = Object.hasOwn(allowance, field) && allowance[field];
      if (quotas && Object.hasOwn(quotas, text) && quotas[text] > 0) {
        quotas[text]--;
      } else {
        diagnostics.push({ from: file, line, message: `資料字串須使用原作語系鍵：${JSON.stringify(text)}` });
      }
    }
    for (const [field, quotas] of Object.entries(allowance)) {
      for (const [text, quota] of Object.entries(quotas)) {
        if (quota) diagnostics.push({ from: file, message: `移除過期的語系例外：${field} / ${text}。` });
      }
    }
  }
  // 正式規則不得重新使用舊識別碼。保留讀取舊檔的測試樣本及顯示文字。
  for (const file of files) {
    if (!file.startsWith('src/game/') || !file.endsWith('.ts') || file.endsWith('.spec.ts')) continue;
    const source = fs.readFileSync(path.join(projectRoot, file), 'utf8');
    if (!hangul.test(source) && !source.includes('\\u')) continue;
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    /** 解析跳脫字元並略過註解，避免說明文字被當作規則。 */
    function inspect(node) {
      if ((ts.isIdentifier(node) || ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) &&
          hangul.test(node.text)) {
        const line = tree.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        diagnostics.push({ from: file, line, message: '遊戲規則請使用英文識別碼。' });
      }
      ts.forEachChild(node, inspect);
    }
    inspect(tree);
  }
  if (!inspected.length) diagnostics.push({ from: 'src', message: '未掃描到任何遊戲資料。' });
  if (!selection) {
    for (const file of Object.keys(allowed)) {
      if (!inspected.includes(file)) diagnostics.push({ from: file, message: '語系例外未對應到資料檔。' });
    }
  }
  return { inspected: inspected.length, diagnostics };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const result = checkDataLocalization(root);
  for (const { from, line, message } of result.diagnostics) {
    console.error(`${from}${line ? ':' + line : ''}：${message}`);
  }
  if (result.diagnostics.length) process.exitCode = 1;
  else console.log(`資料語系檢查通過：${result.inspected} 個資料檔。`);
}
