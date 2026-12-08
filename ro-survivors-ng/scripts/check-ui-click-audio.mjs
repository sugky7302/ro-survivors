import { parseTemplate } from '@angular/compiler';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
const rulesPath = new URL('../src/features/settings/model/click-tick-rules.ts', import.meta.url);
const rulesSource = readFileSync(rulesPath, 'utf8');
const rulesJs = ts.transpileModule(rulesSource, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const {
  CLICK_TICK_EXCLUDED_IDS, CLICK_TICK_INPUT_TYPES, CLICK_TICK_ROLES, CLICK_TICK_TAGS,
} = await import('data:text/javascript;base64,' + Buffer.from(rulesJs).toString('base64'));

const root = fileURLToPath(new URL('../src/', import.meta.url));
const exceptions = [];
const missing = [];

/** 沿範本樹追蹤按鈕和靜音容器，記錄每個點擊處理器的來源位置。 */
function scan(node, file, offset, inherited = {}) {
  const attrs = new Map(node.attributes?.map(({ name, value }) => [name, value]));
  const ownSilent = attrs.has('data-nosound') || CLICK_TICK_EXCLUDED_IDS.includes(attrs.get('id'));
  const silent = ownSilent ? attrs.get('data-nosound') || '#' + attrs.get('id') : inherited.silent;
  const type = attrs.get('type');
  const role = attrs.get('role');
  const classes = attrs.get('class')?.split(/\s+/) ?? [];
  const control = CLICK_TICK_TAGS.includes(node.name)
    || node.name === 'input' && CLICK_TICK_INPUT_TYPES.includes(type)
    || CLICK_TICK_ROLES.includes(role) || classes.includes('ro-btn')
    || attrs.has('roButton') || attrs.has('data-ui-click');
  const match = control || inherited.control;
  for (const action of node.outputs?.filter(({name}) => name === 'click') ?? []) {
    const entry = `${file}:${offset + action.sourceSpan.start.line + 1} <${node.name}>`;
    const reason = silent || attrs.get('data-click-audio-exception');
    if (reason) exceptions.push(`${entry} · ${reason}`);
    else if (!match) missing.push(entry);
  }

  for (const key of ['children', 'branches', 'cases', 'empty', 'mainBlock', 'placeholder', 'loading', 'error', 'body']) {
    const child = node[key];
    if (Array.isArray(child)) {
      for (const item of child) scan(item, file, offset, { silent, control: match });
    } else if (child) scan(child, file, offset, { silent, control: match });
  }
}

/** 以 Angular 範本語法讀取點擊繫結。內嵌範本以 TypeScript 起始行校正行號。 */
function scanTemplate(template, file, offset = 0) {
  for (const node of parseTemplate(template, file).nodes) scan(node, file, offset);
}

/** 擷取 Angular 元件的常值範本。 */
function scanTypescript(source, path, file) {
  const parsed = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) && node.name.getText(parsed) === 'template'
      && (ts.isStringLiteral(node.initializer) || ts.isNoSubstitutionTemplateLiteral(node.initializer))) {
      const offset = parsed.getLineAndCharacterOfPosition(node.initializer.getStart(parsed)).line;
      scanTemplate(node.initializer.text, file, offset);
    }
    ts.forEachChild(node, visit);
  };
  visit(parsed);
}

for (const { parentPath, name } of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!/\.(html|ts)$/.test(name) || name.endsWith('.spec.ts')) continue;
  const path = join(parentPath, name);
  const file = relative(root, path);
  const source = readFileSync(path, 'utf8');
  if (name.endsWith('.html')) scanTemplate(source, file);
  else scanTypescript(source, path, file);
}

for (const line of exceptions.sort()) console.log(`靜音例外 ${line}`);
for (const line of missing.sort()) console.error(`未套用按鈕音效 ${line}`);
console.log(`按鈕音效檢查：${missing.length} 個缺口，${exceptions.length} 個靜音例外。`);
process.exitCode = Number(missing.length > 0);
