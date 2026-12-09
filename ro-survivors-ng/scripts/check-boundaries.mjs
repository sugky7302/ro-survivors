import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { checkDataLocalization } from './check-data-localization.mjs';
import { checkOfflineApi } from './check-offline-api.mjs';
import { checkI18nKeys } from './check-i18n-keys.mjs';
import { checkUiText } from './check-ui-text.mjs';

const LAYERS = ['shared', 'entities', 'features', 'widgets', 'pages', 'app'];
const SLICED_LAYERS = new Set(['entities', 'features', 'widgets', 'pages']);
const SOURCE_EXTENSIONS = /\.(?:ts|tsx|mts|cts)$/;

/** 將依賴圖中的檔案路徑統一為專案相對路徑。 */
function normalizeFile(value) {
    const normalized = String(value).replaceAll('\\', '/');
    const sourceStart = normalized.indexOf('/src/');
    return path.posix.normalize(sourceStart >= 0 ? normalized.slice(sourceStart + 1) : normalized.replace(/^\.\//, ''));
}

/** 從路徑取得層、slice、segment 及公開入口。 */
function boundaryFor(file) {
    const normalized = normalizeFile(file);
    if (normalized === 'src/main.ts') return { file: normalized, layer: 'bootstrap', rank: 6, slice: null };
    const parts = normalized.split('/');
    const layer = parts[0] === 'src' ? parts[1] : null;
    if (!LAYERS.includes(layer)) return { file: normalized, layer: null, rank: -1, slice: null };
    const slice = SLICED_LAYERS.has(layer) ? parts[2] : null;
    return { file: normalized, layer, rank: LAYERS.indexOf(layer), slice, segment: slice ? parts[3] : null, publicApi: slice ? `src/${layer}/${slice}/index.ts` : null };
}

/** 允許指定實體只從相對應的公開介面引用共用職業識別碼。 */
function isJobIdCrossReference(from, to) {
    return from.layer === 'entities' &&
        ['achievement', 'character', 'item', 'jewel', 'skill', 'stage', 'talent'].includes(from.slice) &&
        to.file === `src/entities/job/@x/${from.slice}.ts`;
}

/** 帳號倉庫透過指定公開介面修補裝備詞條。 */
function isGearAffixCrossReference(from, to) {
    return from.layer === 'entities' && from.slice === 'account-stash' &&
        to.file === 'src/entities/item/@x/account-stash.ts';
}

/** 驗證資料中的依賴圖。此函式不讀取檔案系統。 */
export function validateGraph(graph) {
    const files = [...new Set((graph.files ?? []).map(normalizeFile))].sort();
    const edges = (graph.edges ?? []).map(edge => ({ ...edge, from: normalizeFile(edge.from), to: normalizeFile(edge.to) }));
    const diagnostics = [];
    const seen = new Set();
    const add = diagnostic => {
        const key = `${diagnostic.code}:${diagnostic.from}:${diagnostic.to ?? ''}`;
        if (!seen.has(key)) {
            seen.add(key);
            diagnostics.push(diagnostic);
        }
    };

    for (const file of files) {
        const boundary = boundaryFor(file);
        if (!boundary.layer) add({ code: 'UNCLASSIFIED_FILE', from: file, message: '來源檔案未歸入 FSD 層。請指定其責任與目錄。' });
        else if (SLICED_LAYERS.has(boundary.layer) && (!boundary.slice || boundary.slice.includes('.'))) {
            add({ code: 'MISSING_SLICE', from: file, message: '此層的檔案必須位於具名 Slice 內。' });
        }
    }

    for (const edge of edges) {
        const from = boundaryFor(edge.from);
        const to = boundaryFor(edge.to);
        const location = { from: edge.from, to: edge.to, line: edge.line };
        if (!from.layer || !to.layer) continue;
        if (from.layer === 'bootstrap' && to.layer !== 'app') {
            add({ code: 'BOOTSTRAP_IMPORT', ...location, message: '啟動入口只能引用 app 層，由 app 組合頁面。' });
        }
        if (from.rank < to.rank) {
            add({ code: 'UPWARD_IMPORT', ...location, message: `${from.layer} 層不可引用較高的 ${to.layer} 層。` });
        }
        const entityCrossReference = isJobIdCrossReference(from, to) || isGearAffixCrossReference(from, to);
        if (!entityCrossReference && from.layer === to.layer && SLICED_LAYERS.has(from.layer) && from.slice !== to.slice) {
            add({ code: 'CROSS_SLICE_IMPORT', ...location, message: `同層 Slice 不可互相引用：${from.slice} → ${to.slice}。請由較高層組合。` });
        }
        const sameSlice = from.layer === to.layer && from.slice === to.slice;
        if (to.segment === 'data' && !(sameSlice && from.segment === 'model')) {
            add({ code: 'PRIVATE_DATA_IMPORT', ...location, message: 'data 只能由同一 slice 的 model 匯入。' });
        }
        if (to.file.endsWith('.schema.ts') && edge.kind !== 'type-import'
            && !/\.(?:spec|schema)\.ts$/.test(from.file)) {
            add({ code: 'DATA_SCHEMA_RUNTIME_IMPORT', ...location, message: '正式程式只能引用資料 schema 的型別。' });
        }
        if (to.publicApi && !sameSlice && !entityCrossReference && edge.to !== to.publicApi) {
            add({ code: 'PRIVATE_IMPORT', ...location, message: `跨 Slice 引用必須通過公開介面 ${to.publicApi}。` });
        }
    }

    const adjacency = new Map(files.map(file => [file, new Set()]));
    for (const { from, to } of edges) {
        if (!adjacency.has(from)) adjacency.set(from, new Set());
        if (!adjacency.has(to)) adjacency.set(to, new Set());
        adjacency.get(from).add(to);
    }
    let nextIndex = 0;
    const indices = new Map();
    const lowLinks = new Map();
    const stack = [];
    const inStack = new Set();
    function visit(file) {
        indices.set(file, nextIndex);
        lowLinks.set(file, nextIndex++);
        stack.push(file);
        inStack.add(file);
        for (const target of adjacency.get(file)) {
            if (!indices.has(target)) {
                visit(target);
                lowLinks.set(file, Math.min(lowLinks.get(file), lowLinks.get(target)));
            } else if (inStack.has(target)) lowLinks.set(file, Math.min(lowLinks.get(file), indices.get(target)));
        }
        if (lowLinks.get(file) !== indices.get(file)) return;
        const component = [];
        let member;
        do {
            member = stack.pop();
            inStack.delete(member);
            component.push(member);
        } while (member !== file);
        if (component.length > 1 || adjacency.get(file).has(file)) {
            component.sort();
            add({ code: 'CIRCULAR_IMPORT', from: component[0], files: component, message: `發現循環依賴：${component.join('、')}。` });
        }
    }
    for (const file of [...adjacency.keys()].sort()) if (!indices.has(file)) visit(file);
    return diagnostics;
}

/** 以語法樹讀取匯入與再匯出，不把註解或普通字串視為依賴。 */
export function extractModuleSpecifiers(sourceText, fileName = 'source.ts') {
    const source = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true);
    const references = [];
    /** 保留模組參照種類，供邊界錯誤指出位置。 */
    function record(node, value, kind) {
        const position = source.getLineAndCharacterOfPosition(node.getStart(source));
        references.push({ specifier: value, kind, line: position.line + 1 });
    }
    /** 擷取所有模組參照，包括純型別引用。 */
    function visit(node) {
        if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
            const clause = node.importClause;
            const bindings = clause?.namedBindings;
            const typeOnly = clause?.isTypeOnly || !clause?.name && bindings && ts.isNamedImports(bindings)
                && bindings.elements.length > 0 && bindings.elements.every((entry) => entry.isTypeOnly);
            record(node, node.moduleSpecifier.text, typeOnly ? 'type-import' : 'import');
        } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
            const clause = node.exportClause;
            const typeOnly = node.isTypeOnly || clause && ts.isNamedExports(clause)
                && clause.elements.length > 0 && clause.elements.every((entry) => entry.isTypeOnly);
            record(node, node.moduleSpecifier.text, typeOnly ? 'type-import' : 'export');
        } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && node.moduleReference.expression && ts.isStringLiteralLike(node.moduleReference.expression)) {
            record(node, node.moduleReference.expression.text, node.isTypeOnly ? 'type-import' : 'import');
        } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteralLike(node.argument.literal)) {
            record(node, node.argument.literal.text, 'type-import');
        } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
            const argument = node.arguments[0];
            if (argument && ts.isStringLiteralLike(argument)) record(node, argument.text, 'dynamic-import');
            else record(node, null, 'dynamic-import');
        }
        ts.forEachChild(node, visit);
    }
    visit(source);
    return references;
}

export function collectSourceGraph(projectRoot) {
    const root = path.resolve(projectRoot);
    const sourceRoot = path.join(root, 'src');
    const sourceFiles = [];
    function walk(directory) {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            const target = path.join(directory, entry.name);
            if (entry.isDirectory()) walk(target);
            else if (SOURCE_EXTENSIONS.test(entry.name)) sourceFiles.push(target);
        }
    }
    walk(sourceRoot);
    const configPath = ts.findConfigFile(root, ts.sys.fileExists, 'tsconfig.json');
    let options = { moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.Preserve };
    if (configPath) {
        const config = ts.readConfigFile(configPath, ts.sys.readFile);
        if (config.error) throw new Error('無法讀取 TypeScript 設定。');
        options = ts.parseJsonConfigFileContent(config.config, ts.sys, path.dirname(configPath)).options;
    }
    const relative = file => path.relative(root, file).replaceAll('\\', '/');
    const files = sourceFiles.map(relative);
    const edges = [];
    const diagnostics = [];
    for (const file of sourceFiles) {
        const references = extractModuleSpecifiers(fs.readFileSync(file, 'utf8'), file);
        for (const reference of references) {
            if (reference.specifier === null) {
                diagnostics.push({ code: 'NON_LITERAL_IMPORT', from: relative(file), line: reference.line, message: '動態匯入必須使用固定字串，才能檢查模組邊界。' });
                continue;
            }
            const resolved = ts.resolveModuleName(reference.specifier, file, options, ts.sys).resolvedModule;
            if (!resolved) {
                const localAlias = Object.keys(options.paths ?? {}).some(alias => reference.specifier.startsWith(alias.split('*')[0]));
                if (reference.specifier.startsWith('.') || localAlias) diagnostics.push({ code: 'UNRESOLVED_IMPORT', from: relative(file), line: reference.line, message: `找不到本機模組：${reference.specifier}。` });
                continue;
            }
            const target = path.resolve(resolved.resolvedFileName);
            if (!target.startsWith(sourceRoot + path.sep)) continue;
            edges.push({ from: relative(file), to: relative(target), ...reference });
        }
    }
    return { files, edges, diagnostics };
}

export function checkProject(projectRoot) {
    const graph = collectSourceGraph(projectRoot);
    return { graph, diagnostics: [...graph.diagnostics, ...validateGraph(graph)] };
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
    const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    try {
        const { graph, diagnostics } = checkProject(projectRoot);
        if (diagnostics.length) {
            console.error(`架構邊界檢查失敗：${diagnostics.length} 項。`);
            for (const diagnostic of diagnostics) console.error(`${diagnostic.from}${diagnostic.line ? ':' + diagnostic.line : ''}：${diagnostic.message}${diagnostic.to ? ' 目標：' + diagnostic.to : ''}`);
            process.exitCode = 1;
        } else console.log(`架構邊界檢查通過：${graph.files.length} 個來源檔案、${graph.edges.length} 條本機依賴。`);
        const localization = checkDataLocalization(projectRoot, graph.files);
        for (const diagnostic of localization.diagnostics) {
            console.error(`${diagnostic.from}:${diagnostic.line}：${diagnostic.message}`);
        }
        if (localization.diagnostics.length) process.exitCode = 1;
        else console.log(`資料語系檢查通過：${localization.inspected} 個資料檔。`);
        const offline = checkOfflineApi(projectRoot);
        for (const { from, line, message } of offline.diagnostics) {
            console.error(`${from}:${line}：${message}`);
        }
        if (offline.diagnostics.length) process.exitCode = 1;
        else console.log(`單機 API 檢查通過：${offline.inspected} 個來源檔案。`);
        const uiTextFiles = [...graph.files, ...fs.readdirSync(path.join(projectRoot, 'src'), { recursive: true })
            .map((file) => 'src/' + file.replaceAll('\\', '/'))
            .filter((file) => file.endsWith('.html'))];
        const uiText = checkUiText(projectRoot, uiTextFiles);
        for (const { from, line, message } of uiText.diagnostics) {
            console.error(`${from}:${line}：${message}`);
        }
        if (uiText.diagnostics.length) process.exitCode = 1;
        else console.log(`介面文字檢查通過：${uiText.inspected} 個來源檔案。`);
        const keyCheck = checkI18nKeys(projectRoot);
        for (const { file, message } of keyCheck.warnings) console.warn(`${file}：${message}`);
        for (const { file, message } of keyCheck.errors) console.error(`${file}：${message}`);
        if (keyCheck.errors.length) process.exitCode = 1;
        else console.log(`翻譯 key 檢查通過：${keyCheck.count} 個 key。`);
    } catch (error) {
        console.error(`架構邊界檢查無法完成：${error.message}`);
        process.exitCode = 1;
    }
}
