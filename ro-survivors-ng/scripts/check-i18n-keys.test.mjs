import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkI18nKeys } from './check-i18n-keys.mjs';
import { domains, localeFolders } from './i18n-locales.mjs';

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

test('收集 Angular 與 TS 用到的多層 key，容許 K8 前的原文相容層', (t) => {
  const { root, write } = makeFixture(t);
  write('src/app/app.html', "{{ ('global.newVersion' | translate) }}");
  write('src/pages/future-mode/ui/future-mode.html', "{{ 'Versión nueva' | translate }}");
  write('src/app/app.ts', "i18n.t('pet.training.title');");
  assert.deepEqual(checkI18nKeys(root), { count: 2, warnings: [], errors: [] });
  write('src/app/app.html', "{{ 'global.missingInHtml' | translate }}");
  write('src/app/app.ts', "i18n.translate('pet.training.missingInTs');");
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

test('已遷移的樣板與 TS 拒絕括號內的原文，其他切片沿用相容層', (t) => {
  const { root, write } = makeFixture(t);
  write('src/features/settings/ui/settings.html', "{{ (enabled ? 'Cancelar' : '確定！') | translate }}");
  write('src/shared/ui/component.ts', "i18n.t(ready ? 'global.newVersion' : 'Cargando…');");
  write('src/pages/future-mode/ui/future-mode.html', "{{ 'Cancelar' | translate }}");
  const { errors } = checkI18nKeys(root);
  assert.deepEqual(errors.map(({ message }) => message).sort(), [
    '已遷移介面必須使用語言 key，收到 "Cancelar"。',
    '已遷移介面必須使用語言 key，收到 "Cargando…"。',
    '已遷移介面必須使用語言 key，收到 "確定！"。',
  ]);
});

test('K3 拒絕廣場與 NPC 的原文呼叫，後續階段保留相容層', (t) => {
  const { root, write } = makeFixture(t);
  write('src/pages/plaza/ui/town.html', "{{ '與卡普拉交談' | translate }}");
  write('src/widgets/npc-shop/ui/shop.ts', "translate.transform('Vender.');");
  write('src/features/loadout-presets/ui/presets.ts', "i18n.t('Preset {n}');");
  write('src/widgets/future-event/ui/festival.html', "{{ 'Festival de los Faroles' | translate }}");
  write('src/widgets/future-mode/ui/tower.html', "{{ 'Torre sin fin' | translate }}");
  const { errors } = checkI18nKeys(root);
  assert.deepEqual(errors.map(({ message }) => message).sort(), [
    '已遷移介面必須使用語言 key，收到 "Preset {n}"。',
    '已遷移介面必須使用語言 key，收到 "Vender."。',
    '已遷移介面必須使用語言 key，收到 "與卡普拉交談"。',
  ]);
});

test('K4 驗證角色視窗和天賦，維持未遷移頁面的相容層', (t) => {
  const { root, write } = makeFixture(t);
  write('src/widgets/character-panel/ui/stats.html', "{{ 'Puntos restantes:' | translate }}");
  write('src/features/talent-tree/ui/tree.ts', "i18n.t('需求未達成');");
  write('src/features/manage-cosmetics/ui/cosmetic-wardrobe.component.html', "{{ 'Tu equipo' | translate }}");
  write('src/widgets/future-reference/ui/entry.html', "{{ 'Puntos restantes:' | translate }}");
  const { errors } = checkI18nKeys(root);
  assert.deepEqual(errors.map(({ message }) => message).sort(), [
    '已遷移介面必須使用語言 key，收到 "Puntos restantes:"。',
    '已遷移介面必須使用語言 key，收到 "Tu equipo"。',
    '已遷移介面必須使用語言 key，收到 "需求未達成"。',
  ]);
});

test('K6 檢查五個介面的原文與資料欄位所用的語言 key', (t) => {
  const { root, write } = makeFixture(t);
  write('src/widgets/stage-select/ui/stages.html', "{{ 'Expediciones' | translate }}");
  write('src/widgets/wiki/model/wiki.catalog.ts', "export const title = 'wiki.guide.title';");
  write('src/widgets/achievements/ui/achievements.ts', "i18n.t('Logros');");
  write('src/widgets/festival/ui/festival.html', "{{ 'Gacha' | translate }}");
  write('src/widgets/towerkeeper/ui/tower.html', "{{ 'Endless Tower' | translate }}");
  const { errors } = checkI18nKeys(root);
  assert.deepEqual(errors.map(({ message }) => message).sort(), [
    '已遷移介面必須使用語言 key，收到 "Endless Tower"。',
    '已遷移介面必須使用語言 key，收到 "Expediciones"。',
    '已遷移介面必須使用語言 key，收到 "Gacha"。',
    '已遷移介面必須使用語言 key，收到 "Logros"。',
    '繁中缺少 key wiki.guide.title。',
  ]);
});

test('K5 和 K6 同時檢查戰鬥與百科的翻譯呼叫', (t) => {
  const { root, write } = makeFixture(t);
  write('src/pages/battle/ui/battle.html', "{{ 'Pausa' | translate }}");
  write('src/widgets/chat-log/ui/chat.ts', "export const key = 'chat.summary.ready';");
  write('src/widgets/wiki/ui/wiki.html', "{{ 'Libros' | translate }}");
  const { errors } = checkI18nKeys(root);
  assert.deepEqual(errors.map(({ message }) => message).sort(), [
    '已遷移介面必須使用語言 key，收到 "Libros"。',
    '已遷移介面必須使用語言 key，收到 "Pausa"。',
    '繁中缺少 key chat.summary.ready。',
  ]);
});
