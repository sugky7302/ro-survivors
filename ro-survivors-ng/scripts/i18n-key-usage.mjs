import fs from 'node:fs';
import path from 'node:path';
import { AST, BindingPipe, Conditional, LiteralPrimitive, ParenthesizedExpression, parseTemplate } from '@angular/compiler';
import ts from 'typescript';

export const translationKeyPattern = /^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/;
const migratedPrefix = /^(?:global\.|pet\.training\.)/;
const k2Paths = /^src\/(?:app|shared\/ui|pages\/(?:title|character-select|legal|credits)|features\/(?:settings|save-transfer|character-create|read-changelog|legal-notice|auto-backup)|widgets\/(?:options|entry-toolbar))\//;
const k3Paths = /^src\/(?:pages\/plaza\/|widgets\/(?:petkeeper|npc-shop|blacksmith|jeweler|cosmetics)\/|features\/(?:loadout-presets|npc-shop)\/|features\/manage-cosmetics\/(?:model\/stylist\.ts|ui\/(?:stylist-form|character-paperdoll)\.component\.ts)$)/;
const k4Paths = /^src\/(?:widgets\/character-panel\/|pages\/talent-calculator\/|features\/(?:talent-tree|manage-pets)\/|features\/manage-cosmetics\/ui\/cosmetic-wardrobe\.component\.(?:html|ts)$)/;
const k4KeyPrefix = /^(?:character|equipment|card|attribute|job|talent|skill|pet)\./;
const k3KeyPrefix = /^(?:plaza|npc|pet)\./;
const k2KeyPrefix = /^(?:title|settings|character|job|skill|equipment|attribute)\./;

const k5Paths = /^src\/(?:pages\/battle|widgets\/(?:battle-hud|battle-stat-window|level-up-picker|pause-summary|dps-meter|drop-reveal|chat-log)|entities\/skill\/ui|features\/run-progress\/ui)\//;
const k5KeyPrefix = /^(?:battle|hud|skill|chat)\./;

const k6Paths = /^src\/widgets\/(?:stage-select|wiki|achievements|festival|towerkeeper)\//;
const k6KeyPrefix = /^(?:stage|wiki|achievement|festival|tower)\./;

/** 判斷這個檔案是否已完成多層 key 遷移。 */
export function isStrictTranslationFile(file) {
  return k2Paths.test(file) || k3Paths.test(file) || k4Paths.test(file) || k5Paths.test(file) || k6Paths.test(file);
}

/** 在 TS 與 Angular 樣板中收集可靜態判定的翻譯字串及其使用位置。 */
export function collectKeyUses(root) {
  const entries = fs.readdirSync(path.join(root, 'src'), { recursive: true, withFileTypes: true });
  const uses = [];
  for (const entry of entries) {
    if (!entry.isFile() || !/\.(?:ts|html)$/.test(entry.name) || /\.spec\.ts$/.test(entry.name)) continue;
    const absolute = path.join(entry.parentPath, entry.name);
    const file = path.relative(root, absolute).replaceAll('\\', '/');
    if (file.startsWith('src/shared/lib/i18n/')) continue;
    const content = fs.readFileSync(absolute, 'utf8');
    const seen = new Set();
    /** 合併同一處作為翻譯輸入與 key 定義的結果。 */
    const add = (text, line) => {
      const token = `${line}:${text}`;
      if (seen.has(token)) return;
      seen.add(token);
      uses.push({ text, file, line });
    };
    if (file.endsWith('.html')) scanTemplate(content, file, 1, add);
    else scanTypeScript(content, file, add);
  }
  return uses;
}

/** 收集方法的字串實參、已遷移的 key 定義與內嵌樣板。 */
function scanTypeScript(content, file, add) {
  const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true);
  const lineAt = (node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

  /** 收集括號及三元運算內的靜態翻譯輸入。 */
  function addArgument(value) {
    if (!value) return;
    if (ts.isParenthesizedExpression(value)) addArgument(value.expression);
    else if (ts.isConditionalExpression(value)) {
      addArgument(value.whenTrue);
      addArgument(value.whenFalse);
    } else if (ts.isStringLiteralLike(value)) add(value.text, lineAt(value));
  }

  /** 走訪 TS 節點，保留各項使用位置。 */
  function visit(node) {
    if (ts.isCallExpression(node)) {
      const method = ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : node.expression.getText(source);
      if (['translate', 't', 'transform'].includes(method)) {
        addArgument(node.arguments[0]);
      }
    }
    if (ts.isStringLiteralLike(node) && (migratedPrefix.test(node.text)
      || (k2Paths.test(file) && k2KeyPrefix.test(node.text) || k3Paths.test(file) && k3KeyPrefix.test(node.text)
        || k4Paths.test(file) && k4KeyPrefix.test(node.text)
        || k5Paths.test(file) && k5KeyPrefix.test(node.text)
        || k6Paths.test(file) && k6KeyPrefix.test(node.text))
        ) && translationKeyPattern.test(node.text)) {
      add(node.text, lineAt(node));
    }
    if (ts.isPropertyAssignment(node) && node.name.getText(source).replace(/['"]/g, '') === 'template'
      && ts.isStringLiteralLike(node.initializer)) {
      scanTemplate(node.initializer.text, file, lineAt(node.initializer), add);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

/** 由 Angular 語法樹讀取翻譯管道的文字常數，包括三元運算的分支。 */
function scanTemplate(content, file, firstLine, add) {
  if (!content.includes('| translate')) return;
  const { nodes } = parseTemplate(content, file);
  const seen = new WeakSet();

  /** 遞迴收集靜態的管道輸入。 */
  function addInput(node) {
    if (node instanceof LiteralPrimitive && typeof node.value === 'string') {
      const offset = node.sourceSpan.start;
      add(node.value, firstLine + content.slice(0, offset).split('\n').length - 1);
    } else if (node instanceof ParenthesizedExpression) {
      addInput(node.expression);
    } else if (node instanceof Conditional) {
      addInput(node.trueExp);
      addInput(node.falseExp);
    }
  }

  /** 避免 Angular 語法樹在來源位置物件形成重複走訪。 */
  function visit(node) {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (node instanceof BindingPipe && node.name === 'translate') addInput(node.exp);
    for (const [field, child] of Object.entries(node)) {
      if (field.endsWith('Span') || field === 'location' || field === 'source') continue;
      if (child instanceof AST || Array.isArray(child) || child && typeof child === 'object') visit(child);
    }
  }
  visit(nodes);
}
