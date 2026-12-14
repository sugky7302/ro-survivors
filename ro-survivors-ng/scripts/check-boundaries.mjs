import fs from 'node:fs';
import { isBuiltin } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { checkDataLocalization } from './check-data-localization.mjs';
import { checkOfflineApi } from './check-offline-api.mjs';
import { checkI18nKeys } from './check-i18n-keys.mjs';
import { checkUiText } from './check-ui-text.mjs';

const SOURCE_EXTENSIONS = /\.(?:ts|tsx|mts|cts)$/;

const MODULE_IMPORTS = new Map([
    ['engine', []],
    ['game', ['engine']],
    ['renderer', ['engine', 'game']],
    ['web', ['engine', 'game', 'renderer']],
]);
// 逐項核對領域別名與解析後的檔案，避免將私有檔案或其他領域誤設為公開入口。
const GAME_DOMAIN_ENTRIES = new Map([
    ['@game/items', 'src/game/items/index.ts'],
    ['@game/equipment', 'src/game/equipment/index.ts'],
    ['@game/inventory', 'src/game/inventory/index.ts'],
    ['@game/jobs', 'src/game/jobs/index.ts'],
    ['@game/skills', 'src/game/skills/index.ts'],
    ['@game/monsters', 'src/game/monsters/index.ts'],
    ['@game/stages', 'src/game/stages/index.ts'],
    ['@game/characters', 'src/game/characters/index.ts'],
]);
const WEB_IMPORTS = new Map([
    ['app', ['pages', 'ui', 'adapters', 'shared']],
    ['pages', ['ui', 'adapters', 'shared']],
    ['ui', ['shared']],
    ['adapters', ['shared']],
    ['shared', []],
]);
// 共用元件只讀取已指定的 Angular 服務。單局、輸入與音效一律由頁面組裝。
const UI_SERVICES = new Map([
    ['locale', ['entry-toolbar', 'jewel', 'legal-notice', 'loadout-presets', 'manage-cosmetics',
        'manage-pets', 'read-changelog', 'save-transfer', 'stage', 'talent-tree', 'wiki', 'arena-panels', 'training-tools', 'auto-backup', 'battle-hud', 'battle-stat-window', 'chat-log', 'controls',
        'dps-meter', 'drop-reveal', 'inspect-gear', 'item', 'level-up-picker', 'options',
        'pause-summary', 'run-item', 'run-progress', 'settings', 'skill']],
    ['assets', ['entry-backdrop', 'manage-cosmetics', 'manage-pets', 'talent-tree', 'wiki',
        'arena-panels', 'controls', 'inspect-gear', 'run-item', 'skill']],
    ['player-settings', ['battle-hud', 'battle-stat-window', 'chat-log', 'dps-meter', 'options', 'pause-summary', 'settings']],
    ['auto-backup', ['auto-backup', 'chat-log']],
    ['chat-log', ['chat-log']],
    ['settings', ['settings', 'wiki']],
    ['loadout-presets', ['loadout-presets']],
    ['manage-cosmetics', ['manage-cosmetics']],
    ['account-stash', ['save-transfer']],
    ['save-transfer', ['save-transfer']],
]);

/** 限定共用元件的服務入口。測試資料與儲存替身不得進入正式畫面。 */
function isUiService(from, to, edge) {
    if (from.segment !== 'ui' || to.segment !== 'adapters') return false;
    if (!['import', 'type-import'].includes(edge.kind)) return false;
    const entry = edge.specifier?.slice('@web/adapters/'.length);
    if (!edge.specifier?.startsWith('@web/adapters/') || to.file !== 'src/web/adapters/' + entry + '/index.ts') return false;
    if (entry === 'storage') {
        return (from.slice === 'inspect-gear' && edge.kind === 'type-import')
            || (from.slice === 'read-changelog' && edge.kind === 'type-import')
            || ['src/web/ui/read-changelog/ui/changelog.component.ts',
                'src/web/ui/save-transfer/ui/save-transfer.component.ts',
                'src/web/ui/save-transfer/lib/legacy-zeny-notice.ts'].includes(from.file)
            || (from.file.endsWith('.spec.ts') && ['entry-toolbar', 'legal-notice', 'read-changelog', 'save-transfer', 'dps-meter', 'options', 'run-progress', 'settings'].includes(from.slice));
    }
    if (entry === 'locale/testing') return from.file.endsWith('.spec.ts') && UI_SERVICES.get('locale').includes(from.slice);
    return UI_SERVICES.get(entry)?.includes(from.slice) ?? false;
}

/** 在解析套件前檢查名稱，避免尚未安裝的套件或已移除的別名繞過檢查。 */
function forbiddenReference(from, specifier) {
    if (specifier.startsWith('@game/') && specifier !== '@game/presentation') {
        return !GAME_DOMAIN_ENTRIES.has(specifier);
    }
    if (/^(?:@types\/three|three)(\/|$)/.test(specifier)) {
        return from.layer !== 'renderer';
    }
    if (specifier === '@renderer/testing') {
        return !from.file.startsWith('src/web/adapters/battle/') || !from.file.endsWith('.spec.ts');
    }
    if (isBuiltin(specifier) && !/\.(spec|test)\.[cm]?tsx?$/.test(from.file)) return true;
    if (/^@(app|pages|widgets|features|entities|shared)(\/|$)/.test(specifier)) return true;
    if (/^@angular\//.test(specifier)) return from.layer !== 'web';
    if (/^@(engine|renderer)\//.test(specifier)) return specifier !== '@renderer/preview';
    return false;
}

/**
 * 核對解析後的檔案與原始匯入名稱，避免以相對路徑或錯誤別名跨越邊界。
 */
function moduleViolation(from, to, edge) {
    if (!from.layer || !to.layer || (from.layer !== to.layer && !MODULE_IMPORTS.get(from.layer).includes(to.layer))) {
        return `${from.layer ?? '未分類路徑'} 不得引用 ${to.layer ?? '未分類路徑'}。`;
    }
    if (edge.specifier === '@renderer/testing' || to.file === 'src/renderer/testing.ts') {
        if (edge.specifier !== '@renderer/testing' || to.file !== 'src/renderer/testing.ts'
            || forbiddenReference(from, edge.specifier) || !['import', 'type-import'].includes(edge.kind)) {
            return 'Renderer 測試入口限戰鬥轉接器的整合測試直接匯入。';
        }
        return;
    }
    const domainEntry = GAME_DOMAIN_ENTRIES.get(edge.specifier);
    if (domainEntry && to.file !== domainEntry) return `${edge.specifier} 必須指向 ${domainEntry}。`;
    if (from.layer === to.layer) {
        if (from.layer === 'web') {
            if (to.segment === 'ui' && (from.segment !== 'ui' || from.slice !== to.slice)) {
                const testing = from.file.endsWith('.spec.ts') && to.file === 'src/web/ui/arena-panels/testing.ts';
                if (!testing && to.file !== `src/web/ui/${to.slice}/index.ts`) {
                    return '跨元件引用只能使用 UI 公開入口。';
                }
            }
            if (to.segment === 'ui' && to.file.endsWith('.data.json') &&
                (!from.file.startsWith(`src/web/ui/${to.slice}/model/`) || edge.kind !== 'import')) {
                return '顯示資料只能由所屬 UI 的 model 載入。';
            }
            if (from.segment === 'pages' && to.segment === 'pages' && from.slice !== to.slice) {
                return '頁面不可直接引用其他頁面。';
            }
            if (from.segment !== to.segment && !WEB_IMPORTS.get(from.segment)?.includes(to.segment) && !isUiService(from, to, edge)) {
                return `Web 的 ${from.segment} 不可引用 ${to.segment}。`;
            }
            if (to.segment === 'pages' && from.segment !== 'pages' && to.file !== `src/web/pages/${to.slice}/index.ts`) {
                return '路由只能引用頁面的公開入口。';
            }
        } else if (edge.specifier && !edge.specifier.startsWith('.')) {
            return '模組內請使用相對路徑。';
        }
        return;
    }
    const presentation = to.file === 'src/game/presentation/index.ts';
    if (from.layer === 'renderer' && to.layer === 'game' && !presentation) {
        return 'Renderer 只能引用遊戲的唯讀畫面契約。';
    }
    if (domainEntry) return;
    if (edge.specifier === '@renderer/preview') {
        if (to.file !== 'src/renderer/preview/index.ts') return '預覽入口必須指向 src/renderer/preview/index.ts。';
        return;
    }
    if (presentation && edge.kind !== 'type-import') return '畫面契約僅供型別引用。';
    const alias = presentation ? '@game/presentation' : '@' + to.layer;
    if ((!presentation && to.file !== `src/${to.layer}/index.ts`) || (edge.specifier && edge.specifier !== alias)) {
        return `跨模組必須使用公開入口 ${alias}。`;
    }
}

/** 將依賴圖中的檔案路徑統一為專案相對路徑。 */
function normalizeFile(value) {
    const normalized = String(value).replaceAll('\\', '/');
    const sourceStart = normalized.indexOf('/src/');
    return path.posix.normalize(sourceStart >= 0 ? normalized.slice(sourceStart + 1) : normalized.replace(/^\.\//, ''));
}

/** 從來源路徑取得模組和 Web 職責目錄。未分類的檔案須由檢查器回報。 */
function boundaryFor(file) {
    const normalized = normalizeFile(file);
    const [root, name, segment, slice] = normalized.split('/');
    const layer = root === 'src' && MODULE_IMPORTS.has(name) ? name : null;
    return { file: normalized, layer, segment: normalized === 'src/web/main.ts' ? 'app' : segment, slice };
}

/** 驗證資料中的依賴圖。此函式不讀取檔案系統。 */
export function validateGraph(graph) {
    const files = [...new Set((graph.files ?? []).map(normalizeFile))].sort();
    const edges = (graph.edges ?? []).map(edge => ({ ...edge, from: normalizeFile(edge.from), to: normalizeFile(edge.to) }));
    const diagnostics = [];
    const seen = new Set();
    /** 同一來源與目標只保留每種違規的第一筆。 */
    const add = diagnostic => {
        const key = `${diagnostic.code}:${diagnostic.from}:${diagnostic.to ?? ''}`;
        if (!seen.has(key)) {
            seen.add(key);
            diagnostics.push(diagnostic);
        }
    };

    for (const file of files) {
        const boundary = boundaryFor(file);
        if (boundary.file.endsWith('.data.ts')) {
            add({ code: 'LEGACY_DATA_FILE', from: file, message: '靜態資料請使用 data/*.data.json，讀取入口請使用 *.catalog.ts。' });
        }
        if (!boundary.layer) add({ code: 'UNCLASSIFIED_FILE', from: file, message: '來源檔案只能放在 engine、game、renderer 或 web。' });
        else if (boundary.layer === 'web' && (!WEB_IMPORTS.has(boundary.segment)
            || (boundary.segment === 'pages' && (!boundary.slice || boundary.slice.includes('.'))))) {
            add({ code: 'WEB_STRUCTURE', from: file, message: '請指定 Web 責任目錄，並將頁面放入具名目錄。' });
        }
    }

    for (const edge of edges) {
        const from = boundaryFor(edge.from);
        const to = boundaryFor(edge.to);
        const location = { from: edge.from, to: edge.to, line: edge.line };
        if (to.file.endsWith('.schema.ts') && edge.kind !== 'type-import'
            && !/\.(?:spec|schema)\.ts$/.test(from.file)) {
            add({ code: 'DATA_SCHEMA_RUNTIME_IMPORT', ...location, message: '正式程式只能引用資料 schema 的型別。' });
        }
        const message = moduleViolation(from, to, edge);
        if (message) add({ code: 'MODULE_IMPORT', ...location, message });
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
    /** 使用 Tarjan 演算法找出跨檔案的循環依賴。 */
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

/** 讀取專案設定並解析來源參照，保留套件與未解析路徑的違規資訊。 */
export function collectSourceGraph(projectRoot) {
    const root = path.resolve(projectRoot);
    const sourceRoot = path.join(root, 'src');
    const sourceFiles = [];
    /** 遞迴收錄來源與測試，讓兩者受相同規則約束。 */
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
    /** 將磁碟路徑轉為平台無關的檢查路徑。 */
    const relative = file => path.relative(root, file).replaceAll('\\', '/');
    const files = sourceFiles.map(relative);
    const edges = [];
    const diagnostics = [];
    for (const file of sourceFiles) {
        const from = boundaryFor(relative(file));
        const references = extractModuleSpecifiers(fs.readFileSync(file, 'utf8'), file);
        for (const reference of references) {
            if (reference.specifier === null) {
                diagnostics.push({ code: 'NON_LITERAL_IMPORT', from: relative(file), line: reference.line, message: '動態匯入必須使用固定字串，才能檢查模組邊界。' });
                continue;
            }
            if (forbiddenReference(from, reference.specifier)) {
                diagnostics.push({ code: 'FORBIDDEN_REFERENCE', from: from.file, line: reference.line,
                    message: `${from.layer} 不可引用 ${reference.specifier}。` });
                continue;
            }
            const resolved = ts.resolveModuleName(reference.specifier, file, options, ts.sys).resolvedModule;
            if (!resolved) {
                const localAlias = Object.keys(options.paths ?? {}).some(alias => reference.specifier.startsWith(alias.split('*')[0]));
                if (reference.specifier.startsWith('.') || localAlias || /^@(engine|game|renderer|web)(\/|$)/.test(reference.specifier)) diagnostics.push({ code: 'UNRESOLVED_IMPORT', from: relative(file), line: reference.line, message: `找不到本機模組：${reference.specifier}。` });
                continue;
            }
            const target = path.resolve(resolved.resolvedFileName);
            if (!target.startsWith(sourceRoot + path.sep)) {
                const locale = from.layer === 'web' && /^public\/locales\/.+\.json$/.test(relative(target));
                if (!resolved.isExternalLibraryImport && !locale) {
                    diagnostics.push({ code: 'OUTSIDE_SOURCE', from: from.file, line: reference.line,
                        message: '本機依賴不得繞過 src 的模組邊界。' });
                }
                continue;
            }
            edges.push({ from: relative(file), to: relative(target), ...reference });
        }
    }
    return { files, edges, diagnostics };
}

/** 合併匯入解析錯誤、模組方向與循環依賴的診斷。 */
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
        const localization = checkDataLocalization(projectRoot);
        for (const diagnostic of localization.diagnostics) {
            console.error(`${diagnostic.from}${diagnostic.line ? ':' + diagnostic.line : ''}：${diagnostic.message}`);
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
