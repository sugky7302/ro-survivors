import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkI18nKeys } from './check-i18n-keys.mjs';
import { domains, flattenCatalog, localeFolders, readLocaleTree } from './i18n-locales.mjs';

/** 建立最小資料集，以實際檔案驗證架構檢查。 */
function makeFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ro-i18n-check-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  /** 將測試的樣板或語系檔放入對應目錄。 */
  function write(relative, content) {
    const filename = path.join(root, relative);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, typeof content === 'string' ? content : JSON.stringify(content));
  }
  fs.mkdirSync(path.join(root, 'src'));
  const layout = Object.fromEntries(domains.map((domain) => [domain, [domain + '.json']]));
  layout.pet = ['pet/training.json'];
  write('public/locales/index.json', layout);
  for (const folder of Object.values(localeFolders)) {
    for (const file of Object.values(layout).flat()) {
      const keys = file === 'global.json' ? { newVersion: '新版' } : file === 'pet/training.json' ? { title: '寵物技' } : {};
      write(`public/locales/${folder}/${file}`, keys);
    }
  }
  return { root, write };
}

test('收集 Angular 與 TS 的多層 key 並回報缺少的譯文', (t) => {
  const { root, write } = makeFixture(t);
  write('src/web/app/app.html', "{{ ('global.newVersion' | translate) }}");
  write('src/web/app/app.ts', "i18n.t('pet.training.title');");
  assert.deepEqual(checkI18nKeys(root), { count: 2, warnings: [], errors: [] });
  write('src/web/app/app.html', "{{ 'global.missingInHtml' | translate }}");
  write('src/web/app/app.ts', "i18n.translate('pet.training.missingInTs');");
  const { errors } = checkI18nKeys(root);
  assert.deepEqual(errors.map(({ message }) => message).sort(), [
    '繁中缺少 key global.missingInHtml。', '繁中缺少 key pet.training.missingInTs。',
  ]);
});

test('繁中空值為錯誤，其他語系缺少子檔中的文字則列清單', (t) => {
  const { root, write } = makeFixture(t);
  write('public/locales/en-us/pet/training.json', {});
  write('public/locales/zh-tw/global.json', { newVersion: '' });
  const { errors, warnings } = checkI18nKeys(root);
  assert.ok(errors.some(({ message }) => message.includes('翻譯為空 global.newVersion')));
  assert.ok(warnings.some(({ file, message }) => file.endsWith('/en-us') && message.includes('pet.training.title')));
});

test('全部樣板及 TS 呼叫都拒絕原文，包含新頁面及三元運算', (t) => {
  const { root, write } = makeFixture(t);
  write('src/web/ui/settings/ui/settings.html', "{{ (enabled ? 'Cancelar' : '確定！') | translate }}");
  write('src/web/ui/controls/component.ts', "i18n.t(ready ? 'global.newVersion' : 'Cargando…');");
  write('src/web/pages/future-mode/ui/future-mode.html', "{{ 'Volver' | translate }}");
  const { errors } = checkI18nKeys(root);
  assert.deepEqual(errors.map(({ message }) => message).sort(), [
    '介面必須使用語言 key，收到 "Cancelar"。',
    '介面必須使用語言 key，收到 "Cargando…"。',
    '介面必須使用語言 key，收到 "Volver"。',
    '介面必須使用語言 key，收到 "確定！"。',
  ]);
});

test('K6 檢查五個介面的原文與資料欄位所用的語言 key', (t) => {
  const { root, write } = makeFixture(t);
  write('src/web/pages/plaza/dialogs/stage-select/ui/stages.html', "{{ 'Expediciones' | translate }}");
  write('src/web/ui/wiki/model/wiki.catalog.ts', "export const title = 'wiki.guide.title';");
  write('src/web/pages/plaza/dialogs/achievements/ui/achievements.ts', "i18n.t('Logros');");
  write('src/web/pages/plaza/dialogs/festival/ui/festival.html', "{{ 'Gacha' | translate }}");
  write('src/web/pages/plaza/dialogs/towerkeeper/ui/tower.html', "{{ 'Endless Tower' | translate }}");
  const { errors } = checkI18nKeys(root);
  assert.deepEqual(errors.map(({ message }) => message).sort(), [
    '介面必須使用語言 key，收到 "Endless Tower"。',
    '介面必須使用語言 key，收到 "Expediciones"。',
    '介面必須使用語言 key，收到 "Gacha"。',
    '介面必須使用語言 key，收到 "Logros"。',
    '繁中缺少 key wiki.guide.title。',
  ]);
});

test('K5 和 K6 同時檢查戰鬥與百科的翻譯呼叫', (t) => {
  const { root, write } = makeFixture(t);
  write('src/web/pages/battle/ui/battle.html', "{{ 'Pausa' | translate }}");
  write('src/web/ui/chat-log/ui/chat.ts', "export const key = 'chat.summary.ready';");
  write('src/web/ui/wiki/ui/wiki.html', "{{ 'Libros' | translate }}");
  const { errors } = checkI18nKeys(root);
  assert.deepEqual(errors.map(({ message }) => message).sort(), [
    '介面必須使用語言 key，收到 "Libros"。',
    '介面必須使用語言 key，收到 "Pausa"。',
    '繁中缺少 key chat.summary.ready。',
  ]);
});

test('任一語系的同一物件有重複 key 時回報檔案、行號與路徑', (t) => {
  const { root, write } = makeFixture(t);
  write('public/locales/en-us/pet/training.json', [
    '{',
    '  "title": "Pet skills",',
    '  "summary": {',
    '    "practice": "Practice ({boss})",',
    '    "practice": "Practice"',
    '  }',
    '}',
  ].join('\n'));
  const { errors } = checkI18nKeys(root);
  assert.deepEqual(errors.filter(({ message }) => message.startsWith('重複')), [
    { file: 'public/locales/en-us/pet/training.json:5', message: '重複的 key summary.practice。' },
  ]);
});

test('各語系在選卡、持有清單及百科使用相同名稱，並能分辨近戰距離與作用範圍', () => {
  const project = import.meta.dirname + '/..';
  const data = path.join(project, 'src/game/run-items/data');
  const specs = JSON.parse(fs.readFileSync(path.join(data, 'run-item-specs.data.json'), 'utf8')).runItems;
  const catalog = JSON.parse(fs.readFileSync(path.join(data, 'run-items.data.json'), 'utf8')).catalog.RUN_ITEMS;
  const layout = { battle: ['battle.json'], equipment: ['equipment.json'], wiki: ['wiki.json'] };
  for (const folder of Object.values(localeFolders)) {
    const labels = flattenCatalog(readLocaleTree(project, folder, layout));
    for (const [prefix, kind] of [['p', '藥水'], ['b', '祝福']]) {
      const names = ['area', 'reach'].map(effect => {
        const id = prefix + '_' + effect;
        const name = labels.get(specs[id].name);
        const wikiKey = 'wiki.runItem.' + prefix + effect[0].toUpperCase() + effect.slice(1);
        assert.ok(name, folder + ' ' + id);
        assert.equal(labels.get(catalog.find(item => item.id === id).name), name, folder + ' ' + id);
        assert.equal(labels.get(wikiKey), name, folder + ' ' + wikiKey);
        return name;
      });
      assert.notEqual(names[0], names[1], folder + ' ' + kind);
      if (folder === 'zh-tw') assert.deepEqual(names, ['範圍' + kind, '近戰範圍' + kind]);
    }
  }
});
