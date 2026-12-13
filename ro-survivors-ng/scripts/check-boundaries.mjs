import fs from 'node:fs';
import { isBuiltin } from 'node:module';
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
    ['locale', ['arena-panels', 'training-tools', 'auto-backup', 'battle-hud', 'battle-stat-window', 'chat-log', 'controls',
        'dps-meter', 'drop-reveal', 'inspect-gear', 'item', 'level-up-picker', 'options',
        'pause-summary', 'run-item', 'run-progress', 'settings', 'skill']],
    ['assets', ['arena-panels', 'controls', 'inspect-gear', 'run-item', 'skill']],
    ['player-settings', ['battle-hud', 'battle-stat-window', 'chat-log', 'dps-meter', 'options', 'pause-summary', 'settings']],
    ['auto-backup', ['auto-backup', 'chat-log']],
    ['chat-log', ['chat-log']],
    ['cheat-commands', ['chat-log']],
    ['settings', ['settings']],
]);

/** 限定共用元件的服務入口。測試資料與儲存替身不得進入正式畫面。 */
function isUiService(from, to, edge) {
    if (from.segment !== 'ui' || to.segment !== 'adapters') return false;
    if (!['import', 'type-import'].includes(edge.kind)) return false;
    const entry = edge.specifier?.slice('@web/adapters/'.length);
    if (!edge.specifier?.startsWith('@web/adapters/') || to.file !== 'src/web/adapters/' + entry + '/index.ts') return false;
    if (entry === 'storage') {
        return (from.slice === 'inspect-gear' && edge.kind === 'type-import')
            || (from.file.endsWith('.spec.ts') && ['dps-meter', 'options', 'run-progress', 'settings'].includes(from.slice));
    }
    if (entry === 'locale/testing') return from.file.endsWith('.spec.ts') && UI_SERVICES.get('locale').includes(from.slice);
    return UI_SERVICES.get(entry)?.includes(from.slice) ?? false;
}

// 每次搬移時只登記舊入口與新入口的精確路徑對。最後一個使用端切換後移除。
const LEGACY_BRIDGES = new Map([
    ['src/widgets/special-dungeons/model/special-dungeons.rules.ts', ['src/game/stages/index.ts']],
    ['src/features/character-create/model/creation.ts', ['src/game/characters/index.ts']],
    ['src/features/save-transfer/model/transfer-save.ts', ['src/web/adapters/save-transfer/index.ts']],
    ['src/features/save-transfer/model/forge-transfer.ts', ['src/game/inventory/index.ts']],
    ['src/features/save-transfer/model/preview.rules.ts', ['src/game/inventory/index.ts']],
    ['src/widgets/festival/model/rewards.ts', ['src/game/stages/index.ts']],
    ['src/pages/plaza/model/click-move.ts', ['src/game/stages/index.ts']],
    ['src/pages/plaza/model/armory.rules.ts', ['src/game/inventory/index.ts']],
    ['src/pages/plaza/model/story-skip.rules.ts', ['src/game/stages/index.ts']],
    ['src/pages/plaza/model/town-engine.ts', ['src/game/stages/index.ts', 'src/renderer/index.ts']],
    ['src/pages/plaza/model/plaza-labels.ts', ['src/renderer/index.ts']],
    ['src/pages/plaza/model/plaza-camera.ts', ['src/renderer/index.ts']],
    ['src/pages/plaza/lib/plaza-scene.ts', ['src/web/adapters/plaza/index.ts']],
    ['src/pages/plaza/model/south-gate.ts', ['src/game/stages/index.ts']],
    ['src/pages/plaza/model/plaza-pet-patrol.ts', ['src/game/stages/index.ts']],
    ['src/pages/plaza/model/npc-registry.ts', ['src/game/stages/index.ts']],
    ['src/widgets/stage-select/model/stage-select.rules.ts', ['src/game/stages/index.ts']],
    ['src/widgets/jeweler/model/jeweler.rules.ts', ['src/game/equipment/index.ts']],
    ['src/widgets/character-panel/model/character-panel.rules.ts', ['src/game/equipment/index.ts']],
    ['src/widgets/character-panel/model/gear-socket.rules.ts', ['src/game/equipment/index.ts']],
    ['src/widgets/blacksmith/model/blacksmith-upgrade.rules.ts', ['src/game/equipment/index.ts']],
    ['src/widgets/blacksmith/model/blacksmith.rules.ts', ['src/game/equipment/index.ts']],
    ['src/features/loadout-presets/model/preset.rules.ts', ['src/game/equipment/index.ts']],
    ['src/features/loadout-presets/model/preset.types.ts', ['src/game/equipment/index.ts']],
    ['src/features/npc-shop/model/shop.ts', ['src/game/inventory/index.ts']],
    ['src/pages/training-ground/index.ts', ['src/web/pages/training-ground/index.ts']],
    ['src/features/run-progress/model/game.ts', ['src/game/stages/index.ts']],
    ['src/features/settle-run/index.ts', ['src/game/stages/index.ts']],
    ['src/widgets/battle-arena/lib/renderer.ts', ['src/renderer/index.ts']],
    ['src/shared/lib/assets/sprite.types.ts', ['src/renderer/index.ts']],
    ['src/widgets/battle-arena/model/game.ts', ['src/game/stages/index.ts']],
    ['src/widgets/battle-arena/model/battle-audio.ts', ['src/web/adapters/audio/battle/index.ts']],
    ['src/widgets/battle-arena/lib/hit-feedback/cumulative-hit-pitch.ts', ['src/web/adapters/audio/battle/index.ts']],
    ['src/shared/lib/input/index.ts', ['src/web/adapters/input/index.ts']],
    ['src/shared/lib/audio/index.ts', ['src/web/adapters/audio/index.ts']],
    ['src/shared/lib/game-loop/index.ts', ['src/web/adapters/game-session/index.ts']],
    ['src/shared/lib/assets/manifest.types.ts', ['src/web/adapters/assets/index.ts']],
    ['src/shared/lib/assets/manifest-loader.ts', ['src/web/adapters/assets/index.ts']],
    ['src/shared/lib/assets/asset-url.ts', ['src/web/adapters/assets/index.ts']],
    ['src/shared/lib/i18n/locale.ts', ['src/web/adapters/locale/index.ts']],
    ['src/shared/lib/i18n/key-catalog.ts', ['src/web/adapters/locale/index.ts']],
    ['src/shared/lib/i18n/translate.service.ts', ['src/web/adapters/locale/index.ts']],
    ['src/shared/lib/world-renderer/index.ts', ['src/renderer/index.ts']],
    ['src/widgets/battle-arena/lib/battle-sprite-batches.ts', ['src/renderer/index.ts']],
    ['src/widgets/battle-arena/lib/scene/battle-camera.ts', ['src/renderer/index.ts']],
    ['src/widgets/battle-arena/lib/scene/battle-interpolation.ts', ['src/renderer/index.ts']],
    ['src/widgets/battle-arena/lib/hit-feedback/battle-hit-feedback.ts', ['src/renderer/index.ts']],
    ['src/widgets/battle-arena/model/battle-constants.ts', ['src/game/stages/index.ts']],
    ['src/widgets/battle-arena/model/combat/damage-pipeline.ts', ['src/game/stages/index.ts']],
    ['src/widgets/battle-arena/model/player/player-init.ts', ['src/game/stages/index.ts']],
    ['src/widgets/battle-arena/model/progression/passive-upgrade.ts', ['src/game/stages/index.ts']],
    ['src/widgets/character-panel/model/combat-stats.ts', ['src/game/stages/index.ts']],
    ['src/entities/account-stash/model/account-stash.ts', ['src/game/inventory/index.ts']],
    ['src/entities/achievement/index.ts', ['src/game/inventory/index.ts']],
    ['src/entities/card/index.ts', ['src/game/items/index.ts']],
    ['src/entities/character/model/characters.ts', ['src/game/characters/index.ts']],
    ['src/entities/cosmetics/index.ts', ['src/game/inventory/index.ts']],
    ['src/entities/difficulty/index.ts', ['src/game/stages/index.ts']],
    ['src/entities/item/model/game.ts', ['src/game/items/index.ts', 'src/game/equipment/index.ts']],
    ['src/entities/jewel/model/game.ts', ['src/game/items/index.ts']],
    ['src/entities/job/index.ts', ['src/game/jobs/index.ts']],
    ['src/entities/map/index.ts', ['src/game/stages/index.ts']],
    ['src/entities/monster/index.ts', ['src/game/monsters/index.ts']],
    ['src/entities/monster/model/monster-names.ts', ['src/game/monsters/index.ts']],
    ['src/entities/pet/index.ts', ['src/game/inventory/index.ts']],
    ['src/entities/run-item/model/game.ts', ['src/game/items/index.ts']],
    ['src/entities/run-session/index.ts', ['src/game/index.ts']],
    ['src/entities/skill/model/skills.ts', ['src/game/skills/index.ts']],
    ['src/entities/stage/model/stages.ts', ['src/game/stages/index.ts']],
    ['src/entities/status-effect/index.ts', ['src/game/monsters/index.ts']],
    ['src/entities/talent/index.ts', ['src/game/skills/index.ts']],
    ['src/entities/tower/index.ts', ['src/game/stages/index.ts', 'src/web/adapters/storage/tower/index.ts']],
    ['src/features/run-progress/model/promotion-trial.ts', ['src/game/stages/index.ts']],
    ['src/shared/lib/click-move.ts', ['src/engine/index.ts']],
    ['src/shared/lib/combat-action/index.ts', ['src/engine/index.ts', 'src/game/index.ts']],
    ['src/shared/lib/game-loop/fixed-timestep.ts', ['src/engine/index.ts']],
    ['src/shared/lib/orbit-camera.ts', ['src/engine/index.ts']],
    ['src/shared/lib/storage/browser-storage.ts', ['src/web/adapters/storage/index.ts']],
    ['src/shared/lib/storage/index.ts', ['src/game/index.ts']],
    ['src/shared/lib/walk-grid/index.ts', ['src/engine/index.ts']],
    ['src/shared/lib/world-renderer/collision.ts', ['src/engine/index.ts']],
    ['src/widgets/battle-arena/model/arena.types.ts', ['src/game/index.ts']],
    ['src/widgets/battle-arena/model/battle-click-move.ts', ['src/game/index.ts', 'src/engine/index.ts']],
    ['src/widgets/battle-arena/model/battle-tables.ts', ['src/game/stages/index.ts', 'src/game/items/index.ts']],
    ['src/widgets/battle-arena/model/deterministic-rng.ts', ['src/engine/index.ts', 'src/game/index.ts']],
    ['src/widgets/battle-arena/model/story/story-frame.ts', ['src/game/index.ts']],
    ['src/widgets/battle-arena/model/story/story-runtime.ts', ['src/game/stages/index.ts']],
    ['src/widgets/battle-arena/model/story/story-data.ts', ['src/game/stages/index.ts']],
    ['src/widgets/battle-arena/stages/story-rules.ts', ['src/game/stages/index.ts']],
    ['src/entities/account-stash/index.ts', ['src/web/adapters/account-stash/index.ts']],
    ['src/entities/character/index.ts', ['src/web/adapters/character/index.ts']],
    ['src/entities/chat-log/index.ts', ['src/web/adapters/chat-log/index.ts']],
    ['src/entities/item/index.ts', ['src/game/items/index.ts', 'src/game/equipment/index.ts', 'src/web/shared/rarity/index.ts', 'src/web/ui/item/index.ts']],
    ['src/entities/player-settings/index.ts', ['src/web/adapters/player-settings/index.ts']],
    ['src/entities/player-settings/model/preferences.ts', ['src/web/adapters/player-settings/index.ts']],
    ['src/entities/run-item/index.ts', ['src/web/ui/run-item/index.ts']],
    ['src/entities/save-game/index.ts', ['src/web/adapters/save-game/index.ts']],
    ['src/entities/save-game/model/progress-keys.ts', ['src/web/adapters/save-game/index.ts']],
    ['src/entities/save-game/model/save-standalone.ts', ['src/web/adapters/save-game/index.ts']],
    ['src/entities/save-game/model/save-v1.ts', ['src/web/adapters/save-game/index.ts']],
    ['src/entities/skill/index.ts', ['src/web/ui/skill/index.ts']],
    ['src/features/auto-backup/index.ts', ['src/web/adapters/auto-backup/index.ts', 'src/web/ui/auto-backup/index.ts']],
    ['src/features/cheat-commands/index.ts', ['src/web/adapters/cheat-commands/index.ts']],
    ['src/features/difficulty/api/difficulty.repository.ts', ['src/web/adapters/difficulty/index.ts']],
    ['src/features/inspect-gear/index.ts', ['src/web/ui/inspect-gear/index.ts']],
    ['src/features/manage-cosmetics/model/paperdoll-appearance.ts', ['src/web/adapters/manage-cosmetics/index.ts']],
    ['src/features/manage-cosmetics/model/stylist.ts', ['src/web/adapters/manage-cosmetics/index.ts']],
    ['src/features/run-progress/index.ts', ['src/web/adapters/run-progress/index.ts', 'src/web/ui/run-progress/index.ts']],
    ['src/features/settings/index.ts', ['src/web/ui/settings/index.ts', 'src/web/adapters/settings/index.ts']],
    ['src/pages/battle/index.ts', ['src/web/pages/battle/index.ts']],
    ['src/shared/lib/assets/index.ts', ['src/web/adapters/assets/index.ts']],
    ['src/shared/lib/i18n/index.ts', ['src/web/adapters/locale/index.ts']],
    ['src/shared/lib/i18n/testing/index.ts', ['src/web/adapters/locale/testing/index.ts']],
    ['src/shared/lib/number-format/index.ts', ['src/web/shared/number-format/index.ts']],
    ['src/shared/ui/index.ts', ['src/web/ui/controls/index.ts']],
    ['src/shared/ui/overlay/index.ts', ['src/web/ui/controls/index.ts']],
    ['src/shared/ui/overlay/overlay.types.ts', ['src/web/ui/controls/index.ts']],
    ['src/shared/ui/ro-button/index.ts', ['src/web/ui/controls/index.ts']],
    ['src/shared/ui/ro-tabs/index.ts', ['src/web/ui/controls/index.ts']],
    ['src/shared/ui/ro-window/index.ts', ['src/web/ui/controls/index.ts']],
    ['src/widgets/battle-arena/index.ts', ['src/web/adapters/battle/index.ts']],
    ['src/widgets/battle-arena/lib/battle-visuals.ts', ['src/web/adapters/battle/index.ts']],
    ['src/widgets/battle-arena/model/battle-stat-breakdown.ts', ['src/game/stages/index.ts', 'src/web/ui/battle-stat-window/index.ts']],
    ['src/widgets/battle-arena/model/combat/attack-speed.ts', ['src/game/stages/index.ts', 'src/web/ui/battle-stat-window/index.ts']],
    ['src/widgets/battle-arena/stages/registry.ts', ['src/game/stages/index.ts', 'src/web/adapters/battle/index.ts']],
    ['src/widgets/battle-arena/stages/stage-module.ts', ['src/web/adapters/battle/index.ts']],
    ['src/widgets/chat-log/index.ts', ['src/web/ui/chat-log/index.ts']],
    ['src/widgets/options/index.ts', ['src/web/ui/options/index.ts']],
]);

/** 在解析套件前檢查名稱，避免尚未安裝的套件或已移除的別名繞過檢查。 */
function forbiddenReference(from, specifier) {
    if (specifier.startsWith('@game/') && specifier !== '@game/presentation') {
        return !GAME_DOMAIN_ENTRIES.has(specifier);
    }
    if (/^(?:@types\/three|three)(\/|$)/.test(specifier)) {
        // 尚未搬移的場景測試直接驗證 Three.js 物件。正式程式一律由 Renderer 持有。
        const legacySpec = !from.module && from.file.endsWith('.spec.ts');
        return from.layer !== 'renderer' && !legacySpec;
    }
    if (!from.module) return false;
    if (isBuiltin(specifier) && !/\.(spec|test)\.[cm]?tsx?$/.test(from.file)) return true;
    if (/^@(app|pages|widgets|features|entities|shared)(\/|$)/.test(specifier)) return true;
    if (/^@angular\//.test(specifier)) return from.layer !== 'web';
    if (/^@(engine|renderer)\//.test(specifier)) return specifier !== '@renderer/preview';
    return false;
}

/** 透過解析後的真實目標檢查新模組。舊模組只能透過逐項登記的轉接進入新模組。 */
function moduleViolation(from, to, edge) {
    if (!from.module) {
        if (!LEGACY_BRIDGES.get(from.file)?.includes(to.file)) return '未登記此舊入口的過渡轉接。';
        if (!['export', 'type-import'].includes(edge.kind)) return '舊入口僅可轉匯公開介面或引用型別。';
    } else if (!to.module || (from.layer !== to.layer && !MODULE_IMPORTS.get(from.layer).includes(to.layer))) {
        return `${from.layer} 不得引用 ${to.layer ?? '未分類路徑'}。`;
    }
    const domainEntry = GAME_DOMAIN_ENTRIES.get(edge.specifier);
    if (domainEntry && to.file !== domainEntry) return `${edge.specifier} 必須指向 ${domainEntry}。`;
    if (from.layer === to.layer) {
        if (from.layer === 'web') {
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
    if (to.layer === 'web') {
        if (!from.module && edge.specifier !== '@' + to.file.slice(4, -'/index.ts'.length)) {
            return '舊入口只能透過已登記的 Web 公開別名轉接。';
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

/** 從路徑取得層、slice、segment 及公開入口。 */
function boundaryFor(file) {
    const normalized = normalizeFile(file);
    if (normalized === 'src/main.ts') return { file: normalized, layer: 'bootstrap', rank: 6, slice: null };
    const parts = normalized.split('/');
    const layer = parts[0] === 'src' ? parts[1] : null;
    if (MODULE_IMPORTS.has(layer)) {
        const segment = normalized === 'src/web/main.ts' ? 'app' : parts[2];
        return { file: normalized, layer, module: true, segment, slice: parts[3] };
    }
    if (!LAYERS.includes(layer)) return { file: normalized, layer: null, rank: -1, slice: null };
    const slice = SLICED_LAYERS.has(layer) ? parts[2] : null;
    return { file: normalized, layer, rank: LAYERS.indexOf(layer), slice, segment: slice ? parts[3] : null, publicApi: slice ? `src/${layer}/${slice}/index.ts` : null };
}

/** 允許指定實體只從相對應的公開介面引用共用職業識別碼。 */
function isJobIdCrossReference(from, to) {
    return from.layer === 'entities' &&
        ['character', 'skill', 'stage'].includes(from.slice) &&
        to.file === `src/entities/job/@x/${from.slice}.ts`;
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
        if (!boundary.layer) add({ code: 'UNCLASSIFIED_FILE', from: file, message: '來源檔案未歸入現有 FSD 層或新模組。請指定其責任與目錄。' });
        else if (boundary.layer === 'web' && (!WEB_IMPORTS.has(boundary.segment)
            || (boundary.segment === 'pages' && (!boundary.slice || boundary.slice.includes('.'))))) {
            add({ code: 'WEB_STRUCTURE', from: file, message: '請指定 Web 責任目錄，並將頁面放入具名目錄。' });
        }
        else if (SLICED_LAYERS.has(boundary.layer) && (!boundary.slice || boundary.slice.includes('.'))) {
            add({ code: 'MISSING_SLICE', from: file, message: '此層的檔案必須位於具名 Slice 內。' });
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
        if (from.module || to.module) {
            const message = moduleViolation(from, to, edge);
            if (message) add({ code: 'MODULE_IMPORT', ...location, message });
            continue;
        }
        if (!from.layer || !to.layer) continue;
        if (from.layer === 'bootstrap' && to.layer !== 'app') {
            add({ code: 'BOOTSTRAP_IMPORT', ...location, message: '啟動入口只能引用 app 層，由 app 組合頁面。' });
        }
        if (from.rank < to.rank) {
            add({ code: 'UPWARD_IMPORT', ...location, message: `${from.layer} 層不可引用較高的 ${to.layer} 層。` });
        }
        const entityCrossReference = isJobIdCrossReference(from, to);
        if (!entityCrossReference && from.layer === to.layer && SLICED_LAYERS.has(from.layer) && from.slice !== to.slice) {
            add({ code: 'CROSS_SLICE_IMPORT', ...location, message: `同層 Slice 不可互相引用：${from.slice} → ${to.slice}。請由較高層組合。` });
        }
        const sameSlice = from.layer === to.layer && from.slice === to.slice;
        if (to.segment === 'data' && !(sameSlice && from.segment === 'model')) {
            add({ code: 'PRIVATE_DATA_IMPORT', ...location, message: 'data 只能由同一 slice 的 model 匯入。' });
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
                if (from.module && !resolved.isExternalLibraryImport && !locale) {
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

/**
 * 對照完整來源圖逐一核對轉接登記。即使同一檔案仍有其他轉接，也要移除已失效的目標。
 * 局部測試圖沒有包含所有入口，只有檢查整個專案時才能使用預設清單。
 */
export function validateLegacyBridges(graph, bridges = LEGACY_BRIDGES) {
    const targets = new Map();
    for (const { from, to } of graph.edges) {
        if (!bridges.has(from)) continue;
        if (!targets.has(from)) targets.set(from, new Set());
        targets.get(from).add(to);
    }
    const diagnostics = [];
    for (const [from, entries] of bridges) {
        for (const to of entries) {
            if (targets.get(from)?.has(to)) continue;
            diagnostics.push({
                code: 'STALE_BRIDGE', from, to,
                message: '找不到已登記的轉接。請核對公開入口或移除失效的登記。',
            });
        }
    }
    return diagnostics;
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
        diagnostics.push(...validateLegacyBridges(graph));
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
