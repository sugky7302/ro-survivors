import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { flattenCatalog, readLocaleTree } from './i18n-locales.mjs';

const LETTER = /\p{L}/u;
const exceptionsUrl = new URL('./ui-text-exceptions.json', import.meta.url);
const zhKeysUrl = new URL('../src/shared/lib/i18n/data/zh-tw.ts', import.meta.url);
const standaloneKeysUrl = new URL('../src/shared/lib/i18n/data/standalone.ts', import.meta.url);
const expansionKeysUrl = new URL('../src/shared/lib/i18n/data/expansion.ts', import.meta.url);
const inlineKeysUrl = new URL('../src/shared/lib/i18n/data/recovered-inline.ts', import.meta.url);

/** 排除：i18n 資料本身、spec 檔、資料檔（另由 check-data-localization 負責）。 */
const EXCLUDED = /(?:^|\/)src\/shared\/lib\/i18n\/|(?:^|\/)model\/data\//;
const SPEC_FILE = /\.spec\.ts$/;

/** 讀取 zh-tw.ts、recovered-inline.ts、standalone.ts 與 expansion.ts 的翻譯鍵集合（西班牙文 key 為物件鍵）。 */
function loadTranslateKeys(projectRoot) {
  const keys = new Set();
  for (const url of [zhKeysUrl, inlineKeysUrl, standaloneKeysUrl, expansionKeysUrl]) {
    const source = fs.readFileSync(url, 'utf8');
    const match = source.match(/translations\s*(?::[^=]+)?=\s*\{([\s\S]*?)\n\};/) ?? source.match(/standaloneTranslations\s*(?::[^=]+)?=\s*\{([\s\S]*?)\n\};/) ?? source.match(/expansionTranslations\s*(?::[^=]+)?=\s*\{([\s\S]*?)\n\};/) ?? source.match(/recoveredInline\s*(?::[^=]+)?=\s*\{([\s\S]*?)\n\};/);
    if (match) {
      for (const m of match[1].matchAll(/(?:^|,)\s*['"]((?:[^'"\\]|\\.)*)['"]\s*:/g)) {
        keys.add(JSON.parse(`"${m[1]}"`));
      }
    }
  }
  const index = path.join(projectRoot, 'public/locales/index.json');
  if (fs.existsSync(index)) {
    const layout = JSON.parse(fs.readFileSync(index, 'utf8'));
    for (const key of flattenCatalog(readLocaleTree(projectRoot, 'zh-tw', layout)).keys()) keys.add(key);
  }
  return keys;
}

function hasLetters(text) {
  return LETTER.test(text);
}

/** 從 @Component 的 template 欄位取出模板字串內容。 */
function extractTemplateStrings(sourceText, filename) {
  const source = ts.createSourceFile(filename, sourceText, ts.ScriptTarget.Latest, true);
  const templates = [];
  function visit(node) {
    if (ts.isDecorator(node)) {
      const call = node.expression;
      if (ts.isCallExpression(call)) {
        const arg = call.arguments[0];
        if (arg && ts.isObjectLiteralExpression(arg)) {
          for (const prop of arg.properties) {
            if (ts.isPropertyAssignment(prop) && (prop.name.getText() === 'template' || prop.name.getText() === "'template'" || prop.name.getText() === '"template"')) {
              const init = prop.initializer;
              if (ts.isNoSubstitutionTemplateLiteral(init) || ts.isStringLiteralLike(init)) {
                const pos = source.getLineAndCharacterOfPosition(init.getStart());
                templates.push({ text: init.text, line: pos.line + 1 });
              }
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return templates;
}

/** 由模板字串抽出疑似寫死的介面文字（文字節點與 title/aria-label/placeholder/alt）。 */
function scanTemplate(template, baseLine) {
  const hits = [];
  const source = template.text;
  // 屬性值（含 | translate 或 {{ }} 者略過）
  const attrRe = /\b(title|aria-label|placeholder|alt)\s*=\s*"((?:[^"\\]|\\.)*)"/g;
  for (const m of source.matchAll(attrRe)) {
    const value = m[2];
    if (value.includes('| translate') || value.includes('{{') || value.includes('}}')) continue;
    if (hasLetters(value)) {
      const line = baseLine + source.slice(0, m.index).split('\n').length - 1;
      hits.push({ line, text: value, kind: 'attribute' });
    }
  }
  // 先移除 Angular 綁定（屬性值與插值 {{ }}），避免把管道參數內的字串誤判為文字節點。
  const stripped = source
    .replace(/=\s*"((?:[^"\\]|\\.)*)"/g, '=""')
    .replace(/=\s*'((?:[^'\\]|\\.)*)'/g, "=''")
    .replace(/\{\{[\s\S]*?\}\}/g, '');
  // 文字節點：標籤之間的內容，排除 Angular 控制流與純符號／數字。
  const textRe = />([^<>{}\n()=&|?;+]+)</g;
  for (const m of stripped.matchAll(textRe)) {
    const text = m[1].trim();
    if (!hasLetters(text)) continue;
    if (/^[A-Za-z_$][A-Za-z0-9_$.:() ]*$/.test(text) && !text.includes(' ')) continue; // 識別名稱/屬性
    const line = baseLine + source.slice(0, m.index).split('\n').length - 1;
    hits.push({ line, text, kind: 'text' });
  }
  return hits;
}

/** 由非模板 TS 語法抽出疑似寫死的字串（signal.set / error/notice/message 物件）。 */
function scanSourceStrings(sourceText, filename) {
  const source = ts.createSourceFile(filename, sourceText, ts.ScriptTarget.Latest, true);
  const hits = [];
  function visit(node) {
    // signal.set('...') / .set('...')
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.PropertyAccessExpression) {
      const acc = node.expression;
      if (acc.name && acc.name.getText() === 'set' && node.arguments.length === 1) {
        const a = node.arguments[0];
        if (ts.isStringLiteralLike(a) && hasLetters(a.text)) {
          const { line } = source.getLineAndCharacterOfPosition(a.getStart());
          hits.push({ line: line + 1, text: a.text, kind: 'signal.set' });
        }
      }
    }
    // error/notice/message 屬性字串
    if (ts.isPropertyAssignment(node) && ts.isStringLiteralLike(node.initializer)) {
      const name = node.name.getText();
      if (/(error|notice|message|hint|label)$/i.test(name.replace(/['"]/g, '')) && hasLetters(node.initializer.text)) {
        const { line } = source.getLineAndCharacterOfPosition(node.initializer.getStart());
        hits.push({ line: line + 1, text: node.initializer.text, kind: 'property' });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return hits;
}

export function checkUiText(projectRoot, files) {
  const translateKeys = loadTranslateKeys(projectRoot);
  const exceptions = JSON.parse(fs.readFileSync(exceptionsUrl, 'utf8'));
  const inspected = files.filter((file) => !EXCLUDED.test(file) && !SPEC_FILE.test(file));
  const diagnostics = [];
  for (const file of inspected) {
    const fullPath = path.join(projectRoot, file);
    if (!fs.existsSync(fullPath)) continue;
    const sourceText = fs.readFileSync(fullPath, 'utf8');
    const allowances = new Map(Object.entries(exceptions[file]?.values ?? {}));

    const candidates = [];
    if (file.endsWith('.html')) {
      // 外部 HTML 模板：整份內容即模板。
      candidates.push(...scanTemplate({ text: sourceText, line: 1 }, 1));
    } else {
      for (const template of extractTemplateStrings(sourceText, file)) {
        candidates.push(...scanTemplate(template, template.line));
      }
      candidates.push(...scanSourceStrings(sourceText, file));
    }

    for (const { line, text, kind } of candidates) {
      if (translateKeys.has(text)) continue; // 是合法翻譯鍵（將經 translate pipe/TranslateService）
      const key = `${kind}:${text}`;
      const quota = allowances.get(key) ?? 0;
      if (quota > 0) {
        allowances.set(key, quota - 1);
      } else {
        diagnostics.push({ from: file, line, message: `介面文字未經翻譯：${JSON.stringify(text)}（${kind}）` });
      }
    }
    for (const [key, quota] of allowances) {
      if (quota !== 0) diagnostics.push({ from: file, message: `移除過期的介面文字例外：${JSON.stringify(key)}。` });
    }
  }
  return { inspected: inspected.length, diagnostics };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const files = fs.readdirSync(path.join(root, 'src'), { recursive: true })
    .map((file) => 'src/' + file.replaceAll('\\', '/'))
    .filter((file) => /\.(?:ts|html)$/.test(file));
  const result = checkUiText(root, files);
  for (const { from, line, message } of result.diagnostics) {
    console.error(`${from}${line ? ':' + line : ''}：${message}`);
  }
  if (result.diagnostics.length) process.exitCode = 1;
  else console.log(`介面文字檢查通過：${result.inspected} 個來源檔案。`);
}
