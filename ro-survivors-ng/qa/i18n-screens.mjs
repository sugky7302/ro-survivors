import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { launchChrome } from './cdp.mjs';

const baseUrl = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4173';
const reportFile = process.env.QA_I18N_REPORT;
const LANGUAGES = { 'zh-tw': 'zh-TW', 'en-us': 'en' };
const KEY = /\b(?:achievement|app|attribute|battle|card|character|chat|equipment|festival|global|hud|job|map|monster|npc|pet|plaza|settings|skill|stage|talent|title|tower|wiki)\.[\w.]+\b/u;
const RAW_ID = /\b(?:[a-z][a-z\d]+(?:[A-Z][a-z\d]+)+|(?:atk|mob|npc|pet)_[a-z\d_]+)\b/u;
const SPANISH = /[¡¿]|\b(?:Anterior|Siguiente|Perfil|Teclado|Novedades sin leer|de daño|de vida|daño|al enemigo|más cercano|más fuerte|Poción|Aturdimiento|Perforación|velocidad de giro|velocidad de proyectil|cuerpo a cuerpo)\b/iu;
const CJK = /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u;
const LANGUAGE_NAMES = new Set(['繁體中文', '日本語', 'Español', 'Português (BR)', 'English']);
const READY_PICKER = 'level-up-picker #picker[aria-busy="false"]';
const NPCS = {
  smith: 'ro-blacksmith-dialog', jeweler: 'ro-jeweler-dialog', festival: 'ro-festival-dialog',
  librarian: 'ro-wiki-dialog', tower: 'towerkeeper', vendor: 'ro-npc-shop dialog[open]',
  petkeeper: 'ro-petkeeper dialog[open]', stylist: 'ro-cosmetics dialog[open]',
  chronicle: 'ro-achievements dialog[open]', armory: 'ro-armory-dialog',
  kafra: 'ro-loadout-presets-dialog',
};

/** 擷取已呈現的文字與控制項名稱，納入可捲動區域的內容。 */
async function capture(cdp, screens, name, selector) {
  await cdp.wait(() => cdp.evaluate((sel) => {
    const root = document.querySelector(sel);
    return root && !root.closest('dialog:not([open])') &&
      (root.getClientRects().length || [...root.children].some((element) => element.getClientRects().length));
  }, selector), { label: name, timeoutMs: 30_000 });
  const lines = await cdp.evaluate((sel) => {
    const root = document.querySelector(sel);
    const text = new Set();
    /** 合併換行和多餘空白，讓同一畫面的重複文字只檢查一次。 */
    const collect = (value) => {
      const normalized = value?.trim().replace(/\s+/gu, ' ');
      if (normalized) text.add(normalized);
    };
    /** 將下拉選項視為選單的一部分，並略過隱藏的視窗。 */
    const rendered = (element) => {
      const target = element.closest('option') ? element.closest('select') : element;
      return !target?.closest('dialog:not([open]),[hidden]')
        && target?.getClientRects().length > 0 && getComputedStyle(target).visibility !== 'hidden';
    };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement && rendered(node.parentElement)) collect(node.textContent);
    }
    for (const element of [root, ...root.querySelectorAll('[aria-label],[title],[placeholder]')]) {
      if (rendered(element)) {
        for (const attribute of ['aria-label', 'title', 'placeholder']) collect(element.getAttribute(attribute));
      }
    }
    return [...text];
  }, selector);
  assert.ok(lines.length, `${name} 應有可擷取的文字`);
  screens[name] = lines;
  console.log(`[掃描] ${name} (${lines.length})`);
}

/** 連續切換頁籤，確認選取狀態更新後才擷取文字。 */
async function captureTabs(cdp, screens, prefix, root, tabs, ids) {
  assert.equal(await cdp.evaluate((selector) => document.querySelectorAll(selector).length, tabs), ids.length);
  for (const [index, id] of ids.entries()) {
    await cdp.evaluate((selector, i) => document.querySelectorAll(selector)[i].click(), tabs, index);
    await cdp.wait(() => cdp.evaluate((selector, i) =>
      document.querySelectorAll(selector)[i]?.getAttribute('aria-selected') === 'true', tabs, index));
    await capture(cdp, screens, `${prefix}.${id}`, root);
  }
}

/** 啟用指定導覽鈕並確認 Angular 已更新其選取狀態。 */
async function selectNavigation(cdp, selector, attribute) {
  await cdp.evaluate((sel) => document.querySelector(sel).click(), selector);
  await cdp.wait(() => cdp.evaluate((sel, name) =>
    document.querySelector(sel)?.getAttribute(name) === 'true', selector, attribute), { label: selector });
}

/** 重複走完遊戲行程。開發建置的 Angular 偵錯 API 只用於安排測試狀態。 */
async function scan(language, screens) {
  const cdp = await launchChrome({ width: 1440, height: 1000 });
  try {
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('ro-survivors:settings', JSON.stringify({
        lang: ${JSON.stringify(language)}, expandedContent: true, cheatsEnabled: true, master: 0
      }));`,
    });
    await cdp.goto(baseUrl);
    await cdp.wait(() => cdp.evaluate((locale) => document.documentElement.lang === locale, language));
    await cdp.wait('#splash button.sp-submit:not([disabled])', { timeoutMs: 30_000 });
    await capture(cdp, screens, 'title', '#splash');
    await cdp.evaluate(() => document.querySelector('#splash button.sp-submit').click());
    await cdp.wait('#charselect #slots button.slot.empty', { timeoutMs: 25_000 });
    await capture(cdp, screens, 'character-select', '#charselect');
    await cdp.click('#charselect .roster-actions .spacer + button');
    await cdp.fill('app-character-create input[type="text"]', 'QA Knight');
    await capture(cdp, screens, 'character-create', 'app-character-create dialog[open]');
    await cdp.click('app-character-create button[type="submit"]');
    await cdp.wait('#btn-play:not([disabled])');
    await cdp.click('#btn-play');
    await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 35_000 });
    await capture(cdp, screens, 'plaza', 'app-town');
    assert.ok(await cdp.evaluate(() => Boolean(window.ng?.getComponent)), '請使用 pnpm start 的開發建置。');

    await cdp.click('#lobby-char');
    await cdp.wait('ro-character-panel .cp-tabrow [role=tab]');
    await captureTabs(cdp, screens, 'character', 'ro-character-panel', 'ro-character-panel .cp-tabrow [role=tab]',
      ['equip', 'inventory', 'cards', 'pets', 'cosmetics', 'stats', 'job']);
    await cdp.evaluate(() => window.ng.getComponent(document.querySelector('app-town')).closeWindow());
    await cdp.wait('ro-character-panel', { hidden: true });

    for (const [npc, selector] of Object.entries(NPCS)) {
      await cdp.evaluate((id) => {
        const town = window.ng.getComponent(document.querySelector('app-town'));
        // 季節性 NPC 在節慶以外不可互動。用同一個視窗入口取得內容。
        if (id === 'festival') town.openWindow('festival');
        else town.interactNpc(id);
      }, npc);
      await capture(cdp, screens, `npc.${npc}`, selector);
      if (npc === 'smith') {
        await cdp.click('ro-blacksmith-dialog .smith-detail details > summary');
        await capture(cdp, screens, 'runes', 'ro-blacksmith-dialog .smith-detail details[open]');
      }
      if (['vendor', 'petkeeper', 'chronicle', 'festival'].includes(npc)) {
        const tabs = `${selector} [role=tab]`;
        const count = await cdp.evaluate((sel) => document.querySelectorAll(sel).length, tabs);
        assert.ok(count > 1, `${npc} 應有多個頁籤。`);
        await captureTabs(cdp, screens, `npc.${npc}`, selector, tabs,
          Array.from({ length: count }, (_, index) => index + 1));
      }
      if (npc === 'tower') {
        const tabs = await cdp.evaluate(() => [...document.querySelectorAll('towerkeeper [data-tab]')]
          .map((button) => button.dataset.tab));
        assert.ok(tabs.length > 1, '塔樓應有多個頁籤。');
        for (const id of tabs) {
          const tab = `towerkeeper [data-tab="${id}"]`;
          await selectNavigation(cdp, tab, 'aria-current');
          await capture(cdp, screens, `tower.${id}`, selector);
        }
      }
      if (npc === 'librarian') {
        const sections = await cdp.evaluate(() => [...document.querySelectorAll('ro-wiki-dialog [data-section]')]
          .map((link) => link.dataset.section));
        assert.ok(sections.length > 5, '百科應列出各分頁。');
        for (const section of sections) {
          const tab = `ro-wiki-dialog [data-section="${section}"]`;
          await selectNavigation(cdp, tab, 'aria-current');
          await capture(cdp, screens, `wiki.${section}`, 'ro-wiki-dialog');
        }
        await selectNavigation(cdp, 'ro-wiki-dialog [data-section="deity"]', 'aria-current');
        const jobIds = await cdp.evaluate(() => [...document.querySelectorAll('[data-deity-job]')]
          .map((tab) => tab.dataset.deityJob));
        assert.ok(jobIds.length > 5, '百科應列出各職業神祇。');
        for (const job of jobIds) {
          const tab = `[data-deity-job="${job}"]`;
          await selectNavigation(cdp, tab, 'aria-pressed');
          await capture(cdp, screens, `wiki.deity.${job}`, 'ro-wiki-dialog ro-wiki-jobs');
        }
      }
      await cdp.evaluate(() => window.ng.getComponent(document.querySelector('app-town')).closeWindow());
      await cdp.wait(selector, { hidden: true });
    }

    await cdp.evaluate(() => window.ng.getComponent(document.querySelector('app-town')).openOptions());
    await cdp.wait('app-options [role=tab]');
    await captureTabs(cdp, screens, 'settings', 'app-options dialog[open]', 'app-options [role=tab]',
      ['sound', 'graphics', 'game', 'language', 'controls']);
    await cdp.evaluate(() => document.querySelector('#opt-close').click());
    await cdp.wait('app-options dialog[open]', { hidden: true });
    await cdp.evaluate(() => window.ng.getComponent(document.querySelector('app-town')).interactNpc('captain'));
    await cdp.wait('ro-stage-select-dialog button[data-stage="prontera"]');
    await cdp.evaluate(() => document.querySelector('ro-stage-select-dialog [data-stage="prontera"]').click());
    await capture(cdp, screens, 'expedition', 'ro-stage-select-dialog');
    await cdp.click('ro-stage-select-dialog [data-action="depart"]');
    await capture(cdp, screens, 'difficulty', 'ro-difficulty-dialog');
    await cdp.click('ro-difficulty-dialog [data-action="confirm"]');
    await cdp.wait('[data-testid="hud-name"]', { timeoutMs: 30_000 });
    await cdp.wait(() => cdp.evaluate(() => Boolean(window.ng.getComponent(document.querySelector('app-battle'))?.simulator)));
    await capture(cdp, screens, 'battle', 'app-battle');
    await cdp.evaluate(() => document.querySelector('#skillbar .skill-slot.basic').focus());
    await capture(cdp, screens, 'battle.basic-skill', 'ro-skill-tooltip[role="tooltip"]');
    await cdp.evaluate(() => document.activeElement?.blur());

    await cdp.evaluate(() => {
      const page = window.ng.getComponent(document.querySelector('app-battle'));
      page.applyChatCommand({ kind: 'spawn', id: 'poring', count: 1 });
      page.applyChatCommand({ kind: 'kill' });
    });
    await cdp.wait('ro-chat-log [data-channel="battle"]');
    await cdp.pressKey('Enter');
    await captureTabs(cdp, screens, 'chat', 'ro-chat-log', 'ro-chat-log [role=tab]', ['all', 'system', 'battle', 'general']);
    await cdp.evaluate(() => {
      window.ng.getComponent(document.querySelector('ro-chat-log')).endTyping();
      document.activeElement?.blur();
    });
    await cdp.evaluate(() => window.ng.getComponent(document.querySelector('app-battle')).togglePause());
    await cdp.wait('pause-summary .pause-btns');
    await capture(cdp, screens, 'pause', 'pause-summary');
    await cdp.click('pause-summary .pause-btns button:first-child');
    await cdp.wait('pause-summary .pause-btns', { hidden: true });

    for (const [name, kind] of [['level-up', 'levelup'], ['chest', 'chest']]) {
      await cdp.evaluate((command) => {
        const page = window.ng.getComponent(document.querySelector('app-battle'));
        const { simulator } = page;
        const { rng } = simulator;
        // 寶箱先選神器欄位，確保每次都有神器卡可驗證。
        if (command === 'chest') simulator.rng = () => 0.99;
        try {
          page.applyChatCommand({ kind: command });
        } finally {
          simulator.rng = rng;
        }
      }, kind);
      await capture(cdp, screens, name, READY_PICKER);
      await cdp.evaluate((root) => document.querySelector(`${root} .pk-card[data-index="0"]`).click(), READY_PICKER);
      await cdp.wait('level-up-picker .pk-card', { hidden: true });
    }
    await cdp.evaluate(() => {
      const page = window.ng.getComponent(document.querySelector('app-battle'));
      page.applyChatCommand({ kind: 'skill', id: 'bash', level: 1 });
      page.applyChatCommand({ kind: 'lv', amount: 20 });
      page.pickDeity();
    });
    await capture(cdp, screens, 'deity-picker', READY_PICKER);
    await cdp.evaluate((root) => document.querySelector(`${root} .pk-card[data-index="0"]`).click(), READY_PICKER);
    await cdp.wait('level-up-picker .pk-card', { hidden: true });
    await cdp.evaluate(() => {
      const page = window.ng.getComponent(document.querySelector('app-battle'));
      const { simulator } = page;
      page.applyChatCommand({ kind: 'item', id: 1101, count: 1 });
      simulator.hp = 0;
      simulator.dead = true;
      simulator.deathTimerMs = 0;
    });
    await capture(cdp, screens, 'settlement', 'pause-summary .summary-window');
    assert.ok(screens.settlement.includes(language === 'zh-TW' ? '職業' : 'Job'), '結算的職業標籤應使用選取語系。');
    assert.deepEqual(cdp.blockedRequests, [], '掃描只使用本機資料。');
  } catch (error) {
    const pageErrors = cdp.consoleErrors.slice(-5).map(({ text }) => text).join('\n');
    throw new Error(`最後擷取的畫面為 ${Object.keys(screens).at(-1) ?? '無'}。${pageErrors ? '\n' + pageErrors : ''}`,
      { cause: error });
  } finally {
    await cdp.close();
  }
}

/** 回傳每個畫面的外語、未查譯 key、未代入模板欄位和可識別的程式 ID。 */
function findLeaks(snapshot) {
  return Object.entries(snapshot).flatMap(([language, screens]) => Object.entries(screens).flatMap(
    ([screen, lines]) => lines.filter((line) => !LANGUAGE_NAMES.has(line)
      && (KEY.test(line) || RAW_ID.test(line) || SPANISH.test(line) || /\{\w+\}/u.test(line)
        || language === 'en-us' && CJK.test(line)))
      .map((line) => ({ language, screen, line })),
  ));
}

const snapshot = {};
const failures = [];
for (const [folder, language] of Object.entries(LANGUAGES)) {
  console.log(`[語系] ${folder}`);
  const screens = snapshot[folder] = {};
  try {
    await scan(language, screens);
  } catch (error) {
    failures.push(new Error(`${folder} 的畫面掃描未完成`, { cause: error }));
    console.error(`[${folder}] ${error.message} ${error.cause?.message ?? ''}`);
  }
}
const leaks = findLeaks(snapshot);
if (reportFile) await writeFile(reportFile, JSON.stringify({ snapshot, leaks }, null, 2) + '\n');
for (const { language, screen, line } of leaks) console.error(`[漏譯] ${language} ${screen} ${line}`);
if (failures.length) throw new AggregateError(failures, '畫面掃描未完成。');
assert.equal(leaks.length, 0, '畫面應完整使用選取的語系。');
