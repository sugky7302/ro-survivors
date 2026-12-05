import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const dataFile = /(?:^|\/)model\/data\/[^/]+\.ts$/;
const languageData = /^src\/(?:shared\/lib\/i18n\/|features\/read-changelog\/)/;
const exceptionsPath = fileURLToPath(new URL('./data-localization-exceptions.json', import.meta.url));

export function readCjkValues(sourceText, filename) {
  const source = ts.createSourceFile(filename, sourceText, ts.ScriptTarget.Latest, true);
  const values = [];
  function visit(node) {
    const text = ts.isStringLiteralLike(node) || ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) || ts.isTemplateTail(node) ? node.text : undefined;
    if (text !== undefined && cjk.test(text) && node.parent?.name !== node) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      values.push({ line: line + 1, text });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return values;
}

export function checkDataLocalization(projectRoot, files = fs.readdirSync(path.join(projectRoot, 'src'), { recursive: true })
  .map((file) => 'src/' + file.replaceAll('\\', '/'))) {
  const allowed = JSON.parse(fs.readFileSync(exceptionsPath, 'utf8'));
  const inspected = files.filter((file) => dataFile.test(file) && !languageData.test(file));
  const diagnostics = [];
  for (const file of inspected) {
    const source = fs.readFileSync(path.join(projectRoot, file), 'utf8');
    const allowance = new Map(Object.entries(allowed[file]?.values ?? {}));
    for (const { line, text } of readCjkValues(source, file)) {
      const quota = allowance.get(text) ?? 0;
      if (quota > 0) {
        allowance.set(text, quota - 1);
      } else {
        diagnostics.push({ from: file, line, message: `資料字串須使用原作語系鍵：${JSON.stringify(text)}` });
      }
    }
    for (const [text, quota] of allowance) {
      if (quota !== 0) diagnostics.push({ from: file, message: `移除過期的語系例外：${JSON.stringify(text)}。` });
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
