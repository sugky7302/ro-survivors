/** 以獨立 Chromium context 驗證選角入口、存檔交易及不同尺寸的畫面。 */
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const url = new URL('/characters', process.argv[2] ?? 'http://127.0.0.1:4407').href;
const output = process.argv[3];
const mode = process.argv[4] ?? 'all';
const rosterKey = 'ro-survivors.characters.v1';
const stashKey = 'ro-survivors.account.v1';
const settingsKey = 'ro-survivors:settings';
const playerNames = [
  '莉芙', '艾爾文', '露娜', '伊芙', '里歐', '米菈', '菲恩', '亞莎', '維恩', '伊森', '珂拉', '諾亞', '絲翠', '羅恩', '澄月',
];
const jobs = ['swordsman', 'archer', 'mage', 'acolyte', 'thief', 'merchant'];
const defaultStash = { kafra: 1280 };

/** 產生有固定欄位與角色識別碼的測試名單。 */
function fixtures(count) {
  return playerNames.slice(0, count).map((name, id) => ({
    id: 'qa-character-' + id, name,
    slot: count === 3 ? [1, 4, 7][id] : id,
    job: jobs[id % jobs.length],
    look: { gender: id % 3 ? 'm' : 'f', hair: id % 6 + 1, hairColor: id % 4, cloth: 0 },
    level: [48, 32, 21][id] ?? 12 + id, jobLevel: [36, 24, 16][id] ?? 9 + id,
    levelRules: 3, createdAt: id + 1,
    record: id === 0 ? { runs: 18, wins: 6, bestLevel: 54, totalKills: 2486, totalTime: 7840 } : {},
  }));
}

/** 以訂好的測試資料開啟選角。每個情境都隔離網站儲存空間與下載。 */
async function withRoster(browser, options, run) {
  const context = await browser.newContext({
    viewport: { width: options.width ?? 1440, height: options.height ?? 900 },
    deviceScaleFactor: 1, hasTouch: options.touch ?? false, isMobile: options.touch ?? false,
    reducedMotion: 'reduce', locale: options.locale ?? 'zh-TW', acceptDownloads: true,
  });
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === new URL(url).origin
      ? route.continue() : route.abort());
    await context.addInitScript(({ characters, stash, locale, bad, rosterKey, stashKey, settingsKey }) => {
      // 同一個 context 重新載入時應保留測試流程剛寫入的存檔。
      if (sessionStorage.getItem('characters-qa-initialized')) return;
      sessionStorage.setItem('characters-qa-initialized', '1');
      localStorage.setItem(rosterKey, bad ? '{' : JSON.stringify(characters));
      localStorage.setItem(stashKey, JSON.stringify(stash));
      localStorage.setItem(settingsKey, JSON.stringify({ lang: locale, music: 0 }));
    }, { characters: options.characters ?? fixtures(options.count ?? 3), stash: options.stash ?? defaultStash,
      locale: options.locale ?? 'zh-TW', bad: options.bad ?? false, rosterKey, stashKey, settingsKey });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await page.locator('#open-save-manager').waitFor();
    await page.evaluate(() => document.fonts.ready);
    await run(page);
    assert.deepEqual(errors, [], '選角流程不應產生前端例外');
  } finally {
    await context.close();
  }
}

/** 開啟選中角色的操作視窗並執行指定動作。 */
async function roleAction(page, name) {
  await page.locator('#role-more-trigger').click();
  await page.locator(`#role-more[open] [data-role-${name}]`).click();
}

/** 讀取受角色及存檔流程影響的資料，保留語系與音量偏好供比對。 */
async function state(page) {
  return page.evaluate(keys => keys.map(key => JSON.parse(localStorage.getItem(key))), [rosterKey, stashKey, settingsKey]);
}

/** 測試正常選角、建立、改名、移動、排序與刪除，以及原生視窗的焦點還原。 */
async function testRoster(browser) {
  await withRoster(browser, { touch: true, width: 390, height: 844 }, async page => {
    await page.locator('#btn-create').click();
    await page.locator('#character-create-form input').first().fill('測試新角');
    await page.locator('[form="character-create-form"]').click();
    await page.locator('#slot-info').getByRole('heading', { name: '測試新角' }).waitFor();
    const created = (await state(page))[0].find(item => item.name === '測試新角');
    assert.equal(created.slot, 0);
    await roleAction(page, 'rename');
    await page.locator('#rename-character-form input').fill('測試改名');
    await page.locator('[form="rename-character-form"]').click();
    await page.locator('#slot-info').getByRole('heading', { name: '測試改名' }).waitFor();
    await roleAction(page, 'move');
    await page.locator('#slots [data-slot="14"]').waitFor();
    assert.equal(await page.locator('#slots [data-slot]').count(), 15);
    assert.equal(await page.locator('#btn-play').count(), 0);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.id === 'role-more-trigger');
    await roleAction(page, 'move');
    await page.locator('[data-slot="6"]').click();
    assert.equal((await state(page))[0].find(item => item.id === created.id).slot, 6);
    await roleAction(page, 'move');
    await page.locator('[data-slot="4"]').click();
    const swapped = (await state(page))[0];
    assert.equal(swapped.find(item => item.id === created.id).slot, 4);
    assert.equal(swapped.find(item => item.name === '艾爾文').slot, 6);
    await roleAction(page, 'sort');
    assert.deepEqual((await state(page))[0].map(item => item.slot), [0, 1, 2, 3]);
    await page.locator('#slot-info').getByRole('heading', { name: '測試改名' }).waitFor();

    const beforeCancel = await state(page);
    await roleAction(page, 'delete');
    const confirm = page.locator('dialog[open]').filter({ has: page.locator('button.danger') });
    await confirm.waitFor();
    assert.equal(await confirm.locator('button').first().evaluate(button => document.activeElement === button), true);
    await confirm.locator('button').first().click();
    assert.deepEqual(await state(page), beforeCancel);
    await roleAction(page, 'delete');
    await confirm.locator('button.danger').click();
    assert.equal((await state(page))[0].some(item => item.id === created.id), false);

    await page.locator('#slots [data-slot]').first().click();
    await page.locator('#btn-play').click();
    await page.waitForURL(target => target.pathname === '/town' && target.searchParams.has('characterId'));
  });

  await withRoster(browser, {}, async page => {
    const first = page.locator('#slots [data-slot="1"]');
    const from = await first.boundingBox();
    if (!from) throw new Error('沒有可拖曳的角色。');
    await page.mouse.move(from.x + 27, from.y + 26);
    await page.mouse.down();
    await page.mouse.move(from.x + 51, from.y + 45, { steps: 5 });
    const target = page.locator('#slots [data-slot="3"]');
    await target.waitFor();
    const to = await target.boundingBox();
    if (!to) throw new Error('拖曳時沒有可放置的格位。');
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).some(c => c.id === 'qa-character-0' && c.slot === 3), rosterKey);
  });
}

/** 下載確認視窗的結果並讀回 JSON，確保備份確實由瀏覽器產生。 */
async function downloadArchive(page, trigger) {
  const [download] = await Promise.all([page.waitForEvent('download'), trigger.click()]);
  return JSON.parse(await readFile(await download.path(), 'utf8'));
}

/** 關閉目前的交易預覽並回到存檔管理。 */
async function closePreview(page) {
  await page.locator('.save-preview[open] [roWindowFooter] button').first().click();
  await page.locator('.save-preview').waitFor({ state: 'hidden' });
}

/** 走過七個存檔入口，並比較備份、替換和還原後的資料。 */
async function testSaves(browser) {
  await withRoster(browser, {}, async page => {
    const manager = page.locator('#save-manager');
    const confirm = page.locator('.save-preview[open] [data-confirm]');
    await page.locator('#open-save-manager').click();
    assert.equal(await manager.locator('#save-transfer-actions button').count(), 7);

    await page.locator('[data-export-full]').click();
    const full = await downloadArchive(page, confirm);
    assert.equal(full.version, 2);
    await page.locator('[data-export-compatible]').click();
    const compatible = await downloadArchive(page, confirm);
    assert.equal(compatible.version, 1);
    assert.deepEqual(compatible.data[rosterKey].map(c => c.id), full.data[rosterKey].map(c => c.id));

    await page.locator('[data-copy-code]').click();
    const textarea = page.locator('app-save-code textarea').first();
    await textarea.waitFor();
    await page.waitForFunction(() => document.querySelector('app-save-code textarea')?.value.startsWith('ROS1'));
    const code = await page.locator('app-save-code textarea').evaluateAll(list => list.map(area => area.value).join('\n'));
    await closePreview(page);

    await page.locator('[data-history]').click();
    await page.locator('[data-manual]').click();
    await page.locator('.history-row').first().waitFor();
    await closePreview(page);

    const beforeImport = await state(page);
    const edited = structuredClone(full);
    edited.data[rosterKey][0].name = '匯入的角色';
    edited.data[stashKey].kafra = 999;
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-import-file]').click()]);
    await picker.setFiles({ name: 'import.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(edited)) });
    await confirm.waitFor();
    assert.deepEqual(await state(page), beforeImport);
    const backup = await downloadArchive(page, confirm);
    assert.deepEqual(backup.data[rosterKey], beforeImport[0]);
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))[0]?.name === '匯入的角色', rosterKey);
    const afterImport = await state(page);
    assert.deepEqual(afterImport, [edited.data[rosterKey], edited.data[stashKey], beforeImport[2]]);
    await closePreview(page);

    await page.locator('[data-paste-code]').click();
    await page.locator('#save-code-input').fill(code);
    await page.locator('[data-preview-code]').click();
    assert.deepEqual(await state(page), afterImport);
    const pastedBackup = await downloadArchive(page, confirm);
    assert.deepEqual(pastedBackup.data[rosterKey], afterImport[0]);
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))[0]?.name === '莉芙', rosterKey);
    assert.deepEqual(await state(page), [full.data[rosterKey], full.data[stashKey], beforeImport[2]]);
    await closePreview(page);

    await page.locator('[data-history]').click();
    const imported = page.locator('.history-row').filter({ hasText: '匯入的角色' });
    await imported.locator('[data-restore]').click();
    assert.deepEqual(await state(page), [full.data[rosterKey], full.data[stashKey], beforeImport[2]]);
    const restoredBackup = await downloadArchive(page, confirm);
    assert.deepEqual(restoredBackup.data[rosterKey], full.data[rosterKey]);
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))[0]?.name === '匯入的角色', rosterKey);
    assert.deepEqual(await state(page), afterImport);
    await closePreview(page);

    const legacyStash = { ...afterImport[1], jewels: { 'r.bash.0': 2 } };
    await page.evaluate(([key, stash]) => localStorage.setItem(key, JSON.stringify(stash)), [stashKey, legacyStash]);
    await page.locator('[data-migrate]').click();
    await page.locator('[data-migration-preview]').waitFor();
    assert.deepEqual(await state(page), [afterImport[0], legacyStash, beforeImport[2]]);
    const migratedBackup = await downloadArchive(page, confirm);
    assert.deepEqual(migratedBackup.data[stashKey].jewels, { 'r.bash.0': 2 });
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).affixShards?.str === 2, stashKey);
    const [migratedRoster, migratedStash, settings] = await state(page);
    // 既有轉換規則補齊天賦池和符文選擇，其他角色資料必須完全保留。
    assert.deepEqual(migratedRoster, afterImport[0].map(character => ({
      ...character, talents: {}, runeWordChoice: { uid: null },
    })));
    assert.deepEqual(migratedStash.jewels ?? {}, {});
    assert.equal(migratedStash.kafra, 999);
    assert.deepEqual(settings, beforeImport[2]);
  });
}

/** 將審核尺寸的可見狀態寫入指定目錄，並核對精靈、操作區及捲動容器的幾何位置。 */
async function screenshotStates(browser) {
  const viewports = [
    { label: 'phone', width: 390, height: 844, touch: true },
    { label: 'landscape', width: 844, height: 390, touch: true },
    { label: 'desktop', width: 1440, height: 900 },
    { label: 'tall', width: 1340, height: 1559 },
  ];
  if (output) await mkdir(output, { recursive: true });
  for (const view of viewports) {
    const variants = view.label === 'phone' || view.label === 'desktop'
      ? ['selected', 'empty', 'full', 'save', 'more', 'move'] : ['selected'];
    for (const variant of variants) {
      await withRoster(browser, { ...view, count: variant === 'empty' ? 0 : variant === 'full' ? 15 : 3 }, async page => {
        await page.locator(variant === 'empty' ? '#btn-create' : '#btn-play').waitFor();
        if (variant === 'save') await page.locator('#open-save-manager').click();
        if (variant === 'more') await page.locator('#role-more-trigger').click();
        if (variant === 'move') await roleAction(page, 'move');
        await page.waitForFunction(mode => {
          const canvas = document.querySelector(mode === 'empty' ? '.empty-card canvas' :
            mode === 'move' ? '#pb-portrait canvas' : '.hero-side canvas');
          return canvas?.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((value, i) => i % 4 === 3 && value > 32);
        }, variant);
        const geometry = await page.evaluate(() => {
          const heroRole = document.querySelector('.hero-side canvas');
          const more = document.querySelector('#role-more-trigger');
          const primary = document.querySelector('.main-action button');
          const slots = document.querySelector('#slots');
          const board = document.querySelector('.select-window');
          return {
            width: document.querySelector('#charselect').scrollWidth,
            primaryBottom: primary?.getBoundingClientRect().bottom,
            mediaHeight: innerHeight, boardBottom: board.getBoundingClientRect().bottom,
            separated: !heroRole || heroRole.getBoundingClientRect().top > more.getBoundingClientRect().bottom,
            slotOverflow: slots?.scrollHeight > slots?.clientHeight,
            slotScroll: slots ? getComputedStyle(slots).overflowY : null,
          };
        });
        assert.equal(geometry.width, view.width, `${view.label} ${variant} 的水平版面溢出`);
        assert.ok(geometry.separated, '更多按鈕不得遮住角色');
        if (variant === 'move') assert.equal(geometry.primaryBottom, undefined);
        if (geometry.primaryBottom) assert.ok(geometry.primaryBottom <= geometry.mediaHeight, `${view.label} ${variant} 主按鈕超出首屏`);
        if (variant === 'full' && view.label === 'desktop') {
          assert.equal(geometry.slotOverflow, true);
          assert.equal(geometry.slotScroll, 'auto');
        }
        if (output) await page.screenshot({ path: path.join(output, `${view.label}-${variant}.png`) });
      });
    }
  }
}

/** 檢查面板本身及共用視窗外框滿寬，避免露出底部的遊戲操作。 */
async function assertFullWidthSheet(page, selector, view) {
  const sheet = page.locator(`${selector}[open]`);
  await sheet.waitFor();
  for (const region of [sheet, sheet.locator('ro-window')]) {
    const bounds = await region.boundingBox();
    assert.ok(bounds, `${view.label} ${selector} 沒有可見範圍`);
    assert.ok(Math.abs(bounds.x) <= 1, `${view.label} ${selector} 左端為 ${bounds.x}px`);
    assert.ok(Math.abs(bounds.width - view.width) <= 1, `${view.label} ${selector} 寬為 ${bounds.width}px`);
  }
  const bounds = await sheet.boundingBox();
  assert.ok(Math.abs(bounds.y + bounds.height - view.height) <= 1, `${view.label} ${selector} 未貼齊底部`);
  assert.ok(bounds.y >= -1, `${view.label} ${selector} 超出頂部`);
}

/** 驗證兩種底部面板的寬度與分組字型，以及桌面取消移動的位置。 */
async function testSheets(browser, screenshotDir) {
  const views = [
    { label: 'phone', width: 390, height: 844, touch: true },
    { label: 'landscape', width: 844, height: 390, touch: true },
    { label: 'phone-compact', width: 360, height: 640, touch: true },
    { label: 'tall', width: 1340, height: 1559 },
  ];
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
  for (const view of views) {
    await withRoster(browser, view, async page => {
      await page.locator('#role-more-trigger').click();
      await assertFullWidthSheet(page, '#role-more', view);
      if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, `${view.label}-more.png`) });
      await page.keyboard.press('Escape');
      await page.locator('#role-more[open]').waitFor({ state: 'hidden' });

      await page.locator('#open-save-manager').click();
      await assertFullWidthSheet(page, '#save-manager', view);
      const headings = await page.locator('#save-manager h3').evaluateAll(elements => elements.map(heading => {
        const style = getComputedStyle(heading);
        const swatch = document.createElement('span');
        swatch.style.color = 'var(--ro-blue-3)';
        heading.append(swatch);
        const expected = getComputedStyle(swatch).color;
        swatch.remove();
        return [style.color === expected, style.textShadow, style.fontSynthesis, style.fontWeight];
      }));
      assert.deepEqual(headings, Array.from({ length: 3 }, () => [true, 'none', 'none', '600']));
      if (view.label === 'tall') {
        const phoneFontSize = await page.locator('#save-manager .save-group button span').first().evaluate(
          description => parseFloat(getComputedStyle(description).fontSize) * 390 / innerWidth,
        );
        assert.ok(phoneFontSize >= 12, '寬幅直向縮到手機寬度後，存檔說明維持至少 12px');
      }
      if (view.label === 'landscape') {
        const body = page.locator('#save-manager .ro-body');
        const scrollable = await body.evaluate(element => {
          element.scrollTop = element.scrollHeight;
          const reachedEnd = element.scrollTop + element.clientHeight >= element.scrollHeight - 1;
          element.scrollTop = 0;
          return reachedEnd;
        });
        assert.ok(scrollable, '橫向短視窗可捲至存檔管理清單底部');
      }
      if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, `${view.label}-save.png`) });
    });
  }

  await withRoster(browser, { width: 1440, height: 900 }, async page => {
    await roleAction(page, 'move');
    await page.locator('#cancel-move').waitFor();
    const roster = await page.locator('#slots').boundingBox();
    const cancel = await page.locator('#cancel-move').boundingBox();
    assert.ok(roster && cancel);
    assert.ok(Math.abs(roster.x + roster.width / 2 - (cancel.x + cancel.width / 2)) <= 1);
    assert.ok(cancel.y >= roster.y + roster.height + 8);
    assert.ok(cancel.width >= 200 && cancel.height >= 48);
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, 'desktop-move.png') });
  });
}

/** 驗證長名字、其他語系及讀檔失敗狀態仍能維持可用入口。 */
async function testVariants(browser) {
  const long = fixtures(3);
  long[0].name = 'ABCDEFGHIJKLMNOP';
  await withRoster(browser, { width: 390, height: 844, touch: true, locale: 'pt-BR', characters: long }, async page => {
    await page.locator('#slot-info h2').waitFor();
    assert.equal(await page.locator('#slot-info h2').innerText(), long[0].name);
    assert.equal(await page.locator('#charselect').evaluate(main => main.scrollWidth), 390);
    await page.locator('.entry-menu').click();
    await page.locator('#news-btn').click();
    await page.locator('#news-popup[open]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#news-popup[open]').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.entry-menu .entry-unread').count(), 0);
  });
  await withRoster(browser, { bad: true }, async page => {
    await page.locator('.roster-error[role="alert"]').waitFor();
    assert.equal(await page.locator('#btn-create, #btn-play').count(), 0);
    await page.locator('#open-save-manager').click();
    await page.locator('#save-manager[open]').waitFor();
  });
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
try {
  if (mode === 'sheets') {
    await testSheets(browser, output);
    console.log('四種視窗的滿寬面板、存檔分組標題及桌面取消移動的位置通過。');
  } else {
    if (mode !== 'flows') {
      await screenshotStates(browser);
      console.log('四個尺寸的選角畫面與捲動檢查通過。');
    }
    if (mode !== 'shots') {
      await testRoster(browser);
      await testSaves(browser);
      await testVariants(browser);
      await testSheets(browser);
      console.log('選角、角色更動、存檔七入口與資料前後比對通過。');
    }
  }
} finally {
  await browser.close();
}
