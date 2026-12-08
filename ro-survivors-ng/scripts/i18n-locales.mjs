import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import { collectKeyUses, translationKeyPattern } from './i18n-key-usage.mjs';

export const localeFolders = { es: 'es-es', en: 'en-us', 'zh-TW': 'zh-tw', 'pt-BR': 'pt-br', ja: 'ja-jp' };
export const domains = [
  'global', 'app', 'title', 'settings', 'plaza', 'npc', 'character', 'attribute', 'equipment',
  'card', 'skill', 'talent', 'job', 'pet', 'monster', 'battle', 'hud', 'stage', 'map', 'wiki',
  'achievement', 'festival', 'tower', 'chat', 'changelog',
];
const splitThreshold = 200_000;
const root = fileURLToPath(new URL('..', import.meta.url));
const library = 'src/shared/lib/i18n';
const versionKeys = {
  'Versión nueva': 'global.newVersion',
  'Hay una versión nueva del juego. Recarga la página para ponerla: se descarga en la portada y vuelves a entrar.': 'global.updateDescription',
  'Más tarde': 'global.later',
  Recargar: 'global.reload',
};
const petCards = new Set(['gather', 'leash', 'paws', 'crystal', 'gold', 'instinct']);
const fields = { name: 'name', desc: 'description', description: 'description', place: 'place', nameKey: 'name' };

/** 不含來源語系重音的 camelCase 路徑片段。 */
function camel(text) {
  const words = String(text).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return (words[0] ?? '') + words.slice(1).map((word) => word[0].toUpperCase() + word.slice(1)).join('');
}

/** 保留現有的寵物分組，將同時有名稱與描述的欄位放入同一物件。 */
function migratedKey(source) {
  if (Object.hasOwn(versionKeys, source)) return versionKeys[source];
  if (!source.startsWith('pet.training.')) return undefined;
  const parts = source.split('.');
  if (parts.length === 3 && petCards.has(parts[2])) parts.push('name');
  if (parts[2] === 'signature' && parts[3]) parts[3] = camel(parts[3]);
  return parts.join('.');
}

/** 由正式 key 還原快照所需的舊名稱。 */
function originalPetKey(key) {
  const parts = key.split('.');
  if (parts[2] === 'signature') parts[3] = parts[3].replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase());
  if (parts.at(-1) === 'name' && petCards.has(parts[2])) parts.pop();
  return parts.join('.');
}

/** 以現有 TypeScript 編譯器載入專案的靜態字典與舊翻譯程式。 */
function loadSourceModule(relative, modules = new Map()) {
  const filename = path.resolve(root, relative);
  const cached = modules.get(filename);
  if (cached) return cached.exports;
  const data = { exports: {} };
  modules.set(filename, data);
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  });
  const evaluate = compileFunction(outputText, ['exports', 'require', 'module'], { filename });
  evaluate(data.exports, (specifier) => {
    if (!specifier.startsWith('.')) throw new Error(`不支援的字典依賴 ${specifier}。`);
    return loadSourceModule(path.resolve(path.dirname(filename), specifier + '.ts'), modules);
  }, data);
  return data.exports;
}

/** 將語系 JSON 展平，保留字串葉節點。 */
export function flattenCatalog(value, prefix = '', result = new Map()) {
  for (const [part, child] of Object.entries(value)) {
    const key = prefix ? prefix + '.' + part : part;
    if (typeof child === 'string') result.set(key, child);
    else if (child && typeof child === 'object' && !Array.isArray(child)) flattenCatalog(child, key, result);
    else throw new Error(`語系 key ${key} 的值必須是字串或物件。`);
  }
  return result;
}

/** 由領域索引讀回所有檔案，並還原外部 key。 */
export function readLocaleTree(projectRoot, folder, layout) {
  const tree = Object.create(null);
  for (const [domain, files] of Object.entries(layout)) {
    const branch = tree[domain] = Object.create(null);
    for (const file of files) {
      const filename = path.join(projectRoot, 'public/locales', folder, file);
      if (!fs.existsSync(filename)) continue;
      const value = JSON.parse(fs.readFileSync(filename, 'utf8'));
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`無效語系檔 ${folder}/${file}。`);
      const part = file.includes('/') ? path.basename(file, '.json') : undefined;
      if (part) {
        if (Object.hasOwn(branch, part)) throw new Error(`重複領域 key ${folder}/${domain}.${part}。`);
        branch[part] = value;
      }
      else {
        for (const [key, entry] of Object.entries(value)) {
          if (Object.hasOwn(branch, key)) throw new Error(`重複領域 key ${folder}/${domain}.${key}。`);
          branch[key] = entry;
        }
      }
    }
  }
  return tree;
}

/** 明確拒絕名稱和子樹互相覆蓋的 key。 */
function writeNested(catalog, key, value) {
  const parts = key.split('.');
  const leaf = parts.pop();
  let branch = catalog;
  for (const part of parts) {
    branch = branch[part] ??= Object.create(null);
    if (typeof branch !== 'object') throw new Error(`語系 key 與分組衝突 ${key}。`);
  }
  if (Object.hasOwn(branch, leaf)) throw new Error(`重複語系 key ${key}。`);
  branch[leaf] = value;
}

/** 用資料定義的 ID 與欄位組成分類 key，讓同名資料仍有自己的 key。 */
function collectDataKeys() {
  const dataGroups = ['skill', 'monster', 'item', 'card', 'talent', 'job', 'map', 'stage'];
  const attributes = loadSourceModule('src/entities/monster/model/monster-attributes.ts');
  const entries = [
    ['text', 'Elemento', 'attribute.element.label'],
    ['text', 'Raza', 'attribute.race.label'],
    ['text', 'Tamaño', 'attribute.size.label'],
  ];
  for (const [group, labels] of [
    ['element', attributes.ELEMENT_LABEL_KEYS], ['race', attributes.RACE_LABEL_KEYS], ['size', attributes.SIZE_LABEL_KEYS],
  ]) {
    for (const [id, label] of Object.entries(labels)) entries.push(['text', label, `attribute.${group}.${id}`]);
  }
  for (const domain of dataGroups) {
    const folder = path.join(root, 'src/entities', domain, 'model/data');
    if (!fs.existsSync(folder)) continue;
    for (const name of fs.readdirSync(folder).filter((name) => name.endsWith('.ts')).sort()) {
      const file = path.join(folder, name);
      const ast = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
      const type = domain === 'monster' ? 'monster' : domain === 'item' || domain === 'card' ? 'item' : 'text';

      /** 收集有可識別 ID 和文字欄位的靜態物件。 */
      function visit(node) {
        if (ts.isObjectLiteralExpression(node)) {
          const values = Object.fromEntries(node.properties.flatMap((prop) => {
            if (!ts.isPropertyAssignment(prop) || !prop.name || !ts.isStringLiteralLike(prop.initializer)
              && !ts.isNumericLiteral(prop.initializer)) return [];
            return [[prop.name.text, prop.initializer.text]];
          }));
          const rawId = values.id ?? values.key;
          if (rawId) {
            const id = camel(rawId);
            for (const [field, value] of Object.entries(values)) {
              if (!Object.hasOwn(fields, field) || !id) continue;
              const kind = fields[field] === 'name' ? type : 'text';
              const output = domain === 'item' ? 'equipment' : domain;
              entries.push([kind, value, `${output}.${id}.${fields[field]}`]);
            }
          }
        }
        ts.forEachChild(node, visit);
      }
      visit(ast);
    }
  }
  return entries;
}

/** 依第一次出現的切片歸類介面字串。未使用的詞彙留在共用舊字典區。 */
function locationDomain(file) {
  const [, layer, slice] = file?.split('/') ?? [];
  if (layer === 'app') return 'app';
  if (layer === 'shared') return 'global';
  if (!slice) return 'app';
  const domain = ({
    petkeeper: 'pet', 'manage-pets': 'pet', 'character-panel': 'character', 'character-select': 'character',
    'battle-hud': 'hud', 'stage-select': 'stage', 'pause-summary': 'battle', 'level-up-picker': 'skill',
    'talent-calculator': 'talent', 'auto-backup': 'settings', 'achievement-list': 'achievement',
    options: 'settings', credits: 'app', legal: 'app', shop: 'npc', 'blacksmith': 'equipment',
  })[slice] ?? camel(slice);
  return domains.includes(domain) ? domain : 'app';
}

/** 讀取已發佈的來源對照。初次產生時可使用空白對照。 */
function readKeyMap() {
  const file = path.join(root, '../docs/i18n-keys/key-map.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}

/** 解析所有字典條目，保留原翻譯優先順序及物品、怪物各自的語境。 */
async function sourceEntries(registry) {
  const modules = new Map();
  const from = (file) => loadSourceModule(`${library}/${file}.ts`, modules);
  const { loadTranslator, monsterNameKey } = from('catalog');
  const { lookupItemName } = from('item-names');
  const legacy = Object.fromEntries(await Promise.all(Object.keys(localeFolders).map(async (locale) =>
    [locale, await loadTranslator(locale)])));
  const source = { text: new Set(Object.keys(versionKeys)), item: new Set(), monster: new Set() };
  for (const file of fs.readdirSync(path.join(root, library, 'data')).filter((name) => name.endsWith('.ts'))) {
    const exports = from('data/' + file.slice(0, -3));
    for (const [name, record] of Object.entries(exports)) {
      if (!record || typeof record !== 'object') continue;
      if (['recoveredNames', 'expansionItemNames'].includes(name)) {
        for (const key of Object.keys(record)) source.item.add(key);
      } else if (name === 'monsterNames') {
        for (const key of Object.keys(record)) source.monster.add(key);
      } else {
        for (const key of Object.keys(record)) {
          if (key.startsWith('monster\u0004')) source.monster.add(key.slice('monster\u0004'.length));
          else source.text.add(key);
        }
      }
    }
  }
  const layoutFile = path.join(root, 'public/locales/index.json');
  const layout = fs.existsSync(layoutFile) ? JSON.parse(fs.readFileSync(layoutFile, 'utf8')) : {};
  const current = Object.fromEntries(Object.entries(localeFolders).map(([locale, folder]) =>
    [locale, flattenCatalog(readLocaleTree(root, folder, layout))]));
  const legacyPet = new Set([...source.text].filter((key) => key.startsWith('pet.training.')));
  const migrated = new Set([...current['zh-TW'].keys()].filter((key) => key.startsWith('pet.training.')).map(originalPetKey));
  for (const key of migrated) source.text.add(key);
  const usage = collectKeyUses(root).sort((left, right) => left.file.localeCompare(right.file) || left.line - right.line);
  const locations = new Map();
  for (const { text, file } of usage) if (!locations.has(text)) locations.set(text, file);
  for (const { text } of usage) if (!translationKeyPattern.test(text) && text) source.text.add(text);
  const data = collectDataKeys();
  for (const [type, text] of data) source[type].add(text);
  for (const { source: text, context } of Object.values(registry.migrated ?? {})) {
    source.text.add(text);
    if (context === 'item' || context === 'monster') source[context].add(text);
  }
  const migratedVersion = fs.readFileSync(path.join(root, 'src/app/app.html'), 'utf8').includes('global.newVersion');
  const snapshot = {};
  for (const locale of Object.keys(localeFolders)) {
    const byType = {};
    for (const [type, keys] of Object.entries(source)) {
      const translations = Object.create(null);
      for (const text of [...keys].sort()) {
        const key = migratedKey(text);
        const modern = key && (migrated.has(text) && !legacyPet.has(text) || migratedVersion && Object.hasOwn(versionKeys, text))
          ? current[locale].get(key) : undefined;
        translations[text] = type === 'text' ? modern ?? legacy[locale](text)
          : type === 'monster' ? legacy[locale](monsterNameKey(text)) : lookupItemName(text, locale);
      }
      byType[type] = translations;
    }
    snapshot[locale] = byType;
  }
  return { snapshot, locations, data, current };
}

/** 選出可讀的 key，發生同名時以來源字串雜湊保留兩筆。 */
function assignKeys(snapshot, locations, data) {
  const assignments = new Map();
  const covered = new Set();
  for (const [text, key] of Object.entries(versionKeys)) assign('text', text, key);
  for (const text of Object.keys(snapshot['zh-TW'].text)) {
    if (text.startsWith('pet.training.')) assign('text', text, migratedKey(text));
  }
  for (const [type, text, key] of data) assign(type, text, key);
  for (const [type, values] of Object.entries(snapshot['zh-TW'])) {
    for (const text of Object.keys(values)) {
      if (covered.has(type + '\0' + text)) continue;
      const stem = camel(text.slice(0, 70)).slice(0, 46) || 'text';
      const bucket = 'legacy' + (/^[a-z]/.test(stem) ? stem[0].toUpperCase() : 'Number');
      const domain = type === 'item' ? 'equipment' : type;
      const key = type === 'text' ? `${locationDomain(locations.get(text))}.${bucket}.${stem}` : `${domain}.${stem}.name`;
      assign(type, text, key);
    }
  }
  return assignments;

  /** 為一項文字保留穩定的來源與語境對照。 */
  function assign(type, text, key) {
    const token = type + '\0' + text;
    if (assignments.get(key)?.token === token) return;
    if (assignments.has(key)) {
      const suffix = createHash('sha256').update(token).digest('hex').slice(0, 10);
      key += 'X' + suffix;
    }
    if (!translationKeyPattern.test(key) || assignments.has(key)) throw new Error(`無效或衝突的 key ${key}。`);
    assignments.set(key, { type, text, token });
    covered.add(token);
  }
}

/** 沿用已發佈的對照，避免重產時因呼叫點移動而重新命名。 */
function preserveAssignments(generated, registry, snapshot, published) {
  const assignments = new Map();
  const registered = new Set();
  const retired = new Set(registry.retired ?? []);
  for (const type of ['text', 'item', 'monster']) {
    for (const [text, keys] of Object.entries(registry[type] ?? {})) {
      if (!Object.hasOwn(snapshot['zh-TW'][type], text)) continue;
      registered.add(`${type}\0${text}`);
      for (const key of keys) if (!retired.has(key)) assignments.set(key, { type, text });
    }
  }
  for (const key of published.keys()) {
    if (!assignments.has(key) && !retired.has(key)) assignments.set(key, { published: true });
  }
  for (const [key, entry] of generated) {
    if (!assignments.has(key) && !registered.has(entry.token) && !retired.has(key)) assignments.set(key, entry);
  }
  return assignments;
}

/** 產出五份目錄與分語境的原文對照，並提供可逐項比較的快照。 */
async function main(command, output, mode) {
  if (!output || !['snapshot', 'generate'].includes(command)) throw new Error('用法：i18n-locales.mjs snapshot <檔案> [migrated] 或 generate <key-map.json>');
  const registry = readKeyMap();
  const { snapshot, locations, data, current } = await sourceEntries(registry);
  if (command === 'snapshot') {
    if (mode === 'migrated') {
      const keys = Object.keys(registry.migrated ?? {}).sort();
      const values = Object.fromEntries(Object.entries(current).map(([locale, catalog]) =>
        [locale, Object.fromEntries(keys.map((key) => [key, catalog.get(key) ?? null]))]));
      fs.writeFileSync(output, json(values));
      console.log(`已擷取 ${keys.length} 個已遷移的 key × 5 語系。`);
      return;
    }
    fs.writeFileSync(output, json(snapshot));
    console.log(`已擷取 ${Object.values(snapshot['zh-TW']).reduce((count, values) => count + Object.keys(values).length, 0)} 個來源條目 × 5 語系。`);
    return;
  }
  const assignments = preserveAssignments(assignKeys(snapshot, locations, data), registry, snapshot, current['zh-TW']);
  const keyMap = { text: Object.create(null), item: Object.create(null), monster: Object.create(null) };
  const trees = new Map();
  for (const [locale, folder] of Object.entries(localeFolders)) {
    const tree = Object.create(null);
    for (const key of [...assignments.keys()].sort()) {
      const { type, text, published } = assignments.get(key);
      const textValue = published || Object.hasOwn(registry.migrated ?? {}, key)
        ? current[locale].get(key) : snapshot[locale][type][text];
      if (textValue === undefined) throw new Error(`已遷移的 key ${key} 缺少 ${locale} 譯文。`);
      writeNested(tree, key, textValue);
      if (locale === 'zh-TW' && !published) (keyMap[type][text] ??= []).push(key);
    }
    trees.set(folder, tree);
  }
  writeDomains(trees);
  if (registry.migrated) keyMap.migrated = registry.migrated;
  if (registry.retired) keyMap.retired = registry.retired;
  fs.writeFileSync(output, json(keyMap));
  console.log(`已產生 ${assignments.size} 個 key × 5 語系。`);
}

/** 序列化語系檔以供版本控制與大小檢查。 */
function json(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

/** 按所有語系的最大檔案大小決定一致的領域切法。 */
function writeDomains(trees) {
  const layout = {};
  const base = path.join(root, 'public/locales');
  fs.mkdirSync(base, { recursive: true });
  const index = path.join(base, 'index.json');
  const previous = fs.existsSync(index) ? JSON.parse(fs.readFileSync(index, 'utf8')) : {};
  for (const domain of domains) {
    const byLocale = [...trees].map(([folder, tree]) => [folder, tree[domain] ?? {}]);
    // 標題只匯入公告預覽，因此更新紀錄固定保留兩個獨立片段。
    const split = domain === 'changelog' || byLocale.some(([, branch]) => Buffer.byteLength(json(branch)) > splitThreshold);
    const sections = split ? Object.keys(byLocale[0][1]).sort() : [];
    layout[domain] = sections.length ? sections.map((section) => `${domain}/${section}.json`) : [`${domain}.json`];
    for (const [folder, branch] of byLocale) {
      for (const file of layout[domain]) {
        const section = file.includes('/') ? path.basename(file, '.json') : undefined;
        const filename = path.join(base, folder, file);
        fs.mkdirSync(path.dirname(filename), { recursive: true });
        fs.writeFileSync(filename, json(section ? branch[section] : branch));
      }
    }
  }
  const current = new Set(Object.values(layout).flat());
  for (const file of Object.values(previous).flat()) {
    if (typeof file !== 'string' || !/^[a-z][A-Za-z0-9]*(?:\/[A-Za-z0-9]+)?\.json$/.test(file) || current.has(file)) continue;
    for (const folder of trees.keys()) fs.rmSync(path.join(base, folder, file), { force: true });
  }
  fs.writeFileSync(index, json(layout));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv[2], process.argv[3], process.argv[4]);
}
