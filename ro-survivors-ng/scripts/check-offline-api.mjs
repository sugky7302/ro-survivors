import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const scriptFile = /\.[cm]?[jt]sx?$/;
const onlineNames = new Set([
  'HttpClient', 'HttpClientModule', 'provideHttpClient', 'httpResource',
  'WebSocket', 'XMLHttpRequest', 'EventSource', 'WebTransport', 'RTCPeerConnection',
  'sendBeacon',
]);
const onlineModules = /^(?:@angular\/common\/http|axios|socket\.io-client|ws|ky|node-fetch|cross-fetch|undici)(?:\/|$)/;

// 已逐一核對的動態素材載入點。新增動態請求時須核對 URL 的來源。
const localFetches = new Map([
  // 與目前文件同源的 PWA 應用程式殼。
  ['src/web/adapters/locale/locale-catalog-loader.ts', ['fetch(url)']],
  ['src/web/adapters/pwa/worker-channel.ts', [
    'view.fetch(newURL("index.html",base))', 'view.fetch(url)', 'view.fetch(newURL("build-info.json",base))',
  ]],
  // 素材索引、特效與音效載入器。
  ['src/web/adapters/assets/manifest-loader.ts', ['fetch(input)', 'fetch(input)']],
  ['src/web/adapters/assets/str-animation.ts', ['fetch(input)']],
  ['src/web/adapters/assets/palette-swapper.ts', ['fetch(jsonUrl)']],
  ['src/web/adapters/audio/game-audio.ts', ['fetch(url)']],
  // 素材索引解析出的地圖與地圖所列的相對檔案。
  ['src/web/adapters/battle/battle-arena-session.ts', ['fetch(mapUrl)']],
  ['src/renderer/terrain/terrain.ts', [
    'fetch(`${this.mapRoot}map.json`)', 'fetch(`${this.mapRoot}${metadata.cells}`)',
    'fetch(`${this.mapRoot}${metadata.heights}`)', 'fetch(`${this.mapRoot}${metadata.walls}`)',
    'fetch(`${this.mapRoot}${metadata.collision.file}`)', 'fetch(`${this.mapRoot}altitude.bin`)',
    'fetch(`${this.mapRoot}${theme.cells}`)',
    'fetch(`${this.mapRoot}models.json`)', 'fetch(`${this.mapRoot}models.bin`)',
  ]],
]);

const localInitializers = new Map([
  ['src/web/adapters/locale/locale-catalog-loader.ts', ['url', '`locales/${localeFolders[locale]}/${file}`']],
  ['src/web/adapters/battle/battle-arena-session.ts', ['mapUrl', 'resolveManifestMapUrl(manifest, mapId)']],
  ['src/web/adapters/assets/palette-swapper.ts', ['jsonUrl', 'resolveAssetUrl(normalizedPath, base)']],
  ['src/web/adapters/pwa/worker-channel.ts', ['url', 'newURL("sw.js",base)']],
]);

function isAssetUrl(text) {
  return /^\/?assets\/[\w./-]+(?:\?[\w=&.-]+)?$/.test(text) && !text.split('/').includes('..');
}

function memberName(node) {
  if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) return node.text;
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text;
  }
  return undefined;
}

function expressionKey(node, source) {
  if (!node) return '';
  if (ts.isStringLiteralLike(node)) return JSON.stringify(node.text);
  if (ts.isNewExpression(node)) {
    const args = (node.arguments ?? []).map((arg) => expressionKey(arg, source)).join(',');
    return `new${node.expression.getText(source)}(${args})`;
  }
  return node.getText(source);
}

function findInitializer(identifier) {
  for (let scope = identifier.parent; scope; scope = scope.parent) {
    if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) continue;
    for (const statement of scope.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      const declaration = statement.declarationList.declarations.find(({ name }) =>
        ts.isIdentifier(name) && name.text === identifier.text,
      );
      if (declaration) {
        return statement.declarationList.flags & ts.NodeFlags.Const ? declaration.initializer : undefined;
      }
    }
  }
  return undefined;
}

export function inspectOfflineSource(sourceText, from) {
  const source = ts.createSourceFile(from, sourceText, ts.ScriptTarget.Latest, true);
  const allowed = [...(localFetches.get(from) ?? [])];
  const [localName, expectedInitializer] = localInitializers.get(from) ?? [];
  const diagnostics = [];
  function report(node, message) {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    diagnostics.push({ from, line: line + 1, message });
  }
  function visit(node) {
    const parent = node.parent;
    const name = memberName(node);
    const isMemberName = parent && (
      (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
      (ts.isElementAccessExpression(parent) && parent.argumentExpression === node)
    );
    if (onlineNames.has(name) && !isMemberName) {
      report(node, `單機版禁止使用線上 API：${name}。`);
    }
    if (ts.isStringLiteralLike(node) && onlineModules.test(node.text) && parent &&
        (parent.moduleSpecifier === node || ts.isExternalModuleReference(parent) ||
         (ts.isCallExpression(parent) && ['import', 'require'].includes(parent.expression.getText(source))))) {
      report(node, `單機版禁止載入線上 API 套件：${node.text}。`);
    }
    if (name === 'fetch' && !isMemberName && !ts.isTypeQueryNode(parent)) {
      if (ts.isCallExpression(parent) && parent.expression === node) {
        const url = parent.arguments[0];
        if (!url || !ts.isStringLiteralLike(url) || !isAssetUrl(url.text)) {
          const key = `${node.getText(source)}(${expressionKey(url, source)})`;
          const index = allowed.indexOf(key);
          const validOrigin = !url || !ts.isIdentifier(url) || url.text !== localName ||
            expressionKey(findInitializer(url), source) === expectedInitializer;
          if (index >= 0 && validOrigin) allowed.splice(index, 1);
          else report(node, `fetch 必須載入素材、語系檔或經核對的本機資源：${key}。`);
        }
      } else {
        report(node, 'fetch 必須直接呼叫，才能檢查目的地。');
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return diagnostics;
}

export function checkOfflineApi(root) {
  const src = path.join(root, 'src');
  const files = fs.readdirSync(src, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile() && (scriptFile.test(file.name) || /\.html$/.test(file.name)));
  const diagnostics = files.flatMap((file) => {
    const absolute = path.join(file.parentPath, file.name);
    const from = path.relative(root, absolute).replaceAll('\\', '/');
    const source = fs.readFileSync(absolute, 'utf8');
    if (scriptFile.test(file.name)) return inspectOfflineSource(source, from);

    const issues = [];
    for (const match of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      const firstLine = source.slice(0, match.index).split('\n').length;
      const srcAttr = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(match[1]);
      if (srcAttr && !isAssetUrl(srcAttr[1])) {
        issues.push({ from, line: firstLine, message: `script 必須載入本機素材：${srcAttr[1]}。` });
      }
      const bodyLine = firstLine + match[1].split('\n').length - 1;
      for (const issue of inspectOfflineSource(match[2], from + '.js')) {
        issues.push({ ...issue, from, line: bodyLine + issue.line - 1 });
      }
    }
    return issues;
  });
  return { inspected: files.length, diagnostics };
}
