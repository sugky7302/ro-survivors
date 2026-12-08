#!/usr/bin/env node
/**
 * RO Survivors 完整遊玩驗收腳本。
 * 順序：標題 → 建角 → 角色列表 → 廣場 → 遠征隊長選關與難度 → 進入戰鬥 →
 * 升級選卡 → 開寶箱選卡 → 撿戰利品 → 死亡結算 → 回廣場確認存檔 → 角色面板 →
 * 鐵匠、商店、寵物、外觀、成就、圖書館員（百科）→ 匯出存檔 →
 * 城堡精銳戰 → 四個擴充關卡 → 料理與冰凍 → 存檔匯入往返。
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchChrome } from './cdp.mjs';
import { verifyExpandedPlayThrough } from './play-through-expansion.mjs';

const DEFAULT_URL = 'http://127.0.0.1:4173';
const CHAR_NAME = 'QA Knight';
const TEST_GEAR_ID = 1101;
const TEST_CARD_ID = 4001;

function parseArgs(argv) {
  let baseUrl = process.env.QA_BASE_URL ?? DEFAULT_URL;
  let outDir = process.env.QA_OUT_DIR ?? '';
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if ((arg === '--url' || arg === '-u') && argv[i + 1]) {
      baseUrl = argv[++i];
    } else if ((arg === '--out' || arg === '-o') && argv[i + 1]) {
      outDir = argv[++i];
    } else if (arg === '--help' || arg === '-h') {
      console.log('用法：node qa/play-through.mjs [--url http://127.0.0.1:4173] [--out <截圖目錄>]');
      process.exit(0);
    } else if (!arg.startsWith('-') && baseUrl === DEFAULT_URL) {
      baseUrl = arg;
    }
  }
  baseUrl = baseUrl.replace(/\/+$/, '');
  if (!outDir) {
    outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ro-survivors-qa-shots-'));
  } else {
    fs.mkdirSync(outDir, { recursive: true });
  }
  return { baseUrl, outDir };
}

/** 驗證目前沒有新增 console errors 並留下該檢查點的截圖。 */
async function checkpoint(cdp, outDir, index, name) {
  const tag = `${String(index).padStart(2, '0')}-${name}`;
  const shotPath = path.join(outDir, `${tag}.png`);
  await cdp.screenshot(shotPath);
  if (cdp.consoleErrors.length > 0) {
    const formatted = cdp.consoleErrors.map((e) => `[${e.source}] ${e.text}`).join('\n  ');
    throw new Error(`檢查點 ${tag} 發現 console errors：\n  ${formatted}`);
  }
  assert.deepEqual(cdp.blockedRequests, [], `檢查點 ${tag} 偵測到對外請求`);
  console.log(`[PASS] ${tag} -> ${shotPath}`);
}

/** 按住指定按鍵一段時間（結束後一定放開）。 */
async function holdKeys(cdp, keys, durationMs) {
  for (const code of keys) await cdp.keyDown(code);
  try {
    await cdp.wait(durationMs);
  } finally {
    for (const code of keys) await cdp.keyUp(code);
  }
}

/** 按住指定按鍵直到條件成立或逾時（結束後一定放開）。 */
async function holdKeysUntil(cdp, keys, predicate, { timeoutMs = 10_000, intervalMs = 80, label } = {}) {
  if (await predicate()) return true;
  for (const code of keys) await cdp.keyDown(code);
  try {
    return await cdp.wait(predicate, { timeoutMs, intervalMs, label });
  } finally {
    for (const code of keys) await cdp.keyUp(code);
  }
}

/** 透過切換角色再進場，將玩家重設回普隆德拉廣場起點，避免路線受先前位置影響。 */
async function resetPlazaSpawn(cdp) {
  await cdp.click('plaza-hud #lobby-switch');
  await cdp.wait('#charselect #slots button.slot:not(.empty)', {
    timeoutMs: 15_000,
    label: '返回角色列表以重設廣場位置',
  });
  await cdp.wait(250);
  const initialSelection = await cdp.evaluate(() => {
    const slots = Array.from(document.querySelectorAll('#slots button.slot'));
    const selectedIndex = slots.findIndex((el) => el.classList.contains('selected'));
    const btnPlayDisabled = Boolean(document.querySelector('#btn-play')?.disabled);
    return { selectedIndex, btnPlayDisabled };
  });
  console.log(
    `[INFO] 返回角色列表後預設選取格：slot=${initialSelection.selectedIndex}（btn-play disabled=${initialSelection.btnPlayDisabled}）`,
  );
  // 進入廣場前先點擊目標角色的格子，再按開始遊戲。
  await cdp.click('#slots button.slot:not(.empty)');
  await cdp.wait('#charselect #btn-play:not([disabled])', {
    timeoutMs: 10_000,
    label: '等待開始遊戲鈕啟用',
  });
  await cdp.wait(150);
  await cdp.click('#btn-play');
  await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 20_000 });
  await cdp.wait('plaza-hud button[data-npc="captain"]', { timeoutMs: 10_000 });
  await cdp.wait(200);
}

/** 在廣場依分段方向移動，直到靠近目標 NPC 並顯示互動鈕。 */
async function walkToNpc(cdp, npcId, steps) {
  const promptSel = `plaza-hud button[data-npc="${npcId}"]`;
  if (await cdp.visible(promptSel)) return;
  for (const step of steps) {
    if (await cdp.visible(promptSel)) return;
    if (step.untilNpc) {
      const waypointSel = `plaza-hud button[data-npc="${step.untilNpc}"]`;
      await holdKeysUntil(
        cdp,
        step.keys,
        async () => (await cdp.visible(promptSel)) || (await cdp.visible(waypointSel)),
        {
          timeoutMs: step.timeoutMs ?? 12_000,
          intervalMs: 60,
          label: `經由 ${step.untilNpc} 前往 ${npcId}`,
        },
      );
    } else if (step.durationMs) {
      // 若途中已靠近目標 NPC 就提早停下。
      const hit = await holdKeysUntil(cdp, step.keys, () => cdp.visible(promptSel), {
        timeoutMs: step.durationMs,
        intervalMs: 60,
        label: `接近 ${npcId}`,
      }).catch(() => false);
      if (hit) return;
    } else {
      await holdKeysUntil(cdp, step.keys, () => cdp.visible(promptSel), {
        timeoutMs: step.timeoutMs ?? 12_000,
        intervalMs: 60,
        label: `走到 NPC ${npcId}`,
      });
      return;
    }
  }
  await cdp.wait(promptSel, { timeoutMs: 2000, label: `等待 NPC 互動鈕 ${npcId}` });
}

/** 開啟廣場 NPC 視窗、截圖並關閉。 */
async function visitPlazaNpc(
  cdp,
  outDir,
  stepNo,
  { npcId, name, walkSteps, dialogSel, closeSel, resetSpawn = false },
) {
  if (resetSpawn) {
    await resetPlazaSpawn(cdp);
  }
  await walkToNpc(cdp, npcId, walkSteps);
  await cdp.click(`plaza-hud button[data-npc="${npcId}"]`);
  await cdp.wait(dialogSel, { timeoutMs: 10_000, label: `開啟 ${name}` });
  await cdp.wait(250);
  await checkpoint(cdp, outDir, stepNo, name);
  await cdp.click(closeSel);
  await cdp.wait(dialogSel, { hidden: true, timeoutMs: 10_000, label: `關閉 ${name}` });
  await cdp.wait(150);
}

async function run() {
  const { baseUrl, outDir } = parseArgs(process.argv.slice(2));
  console.log(`目標網址：${baseUrl}`);
  console.log(`截圖目錄：${outDir}`);

  const cdp = await launchChrome({ width: 1280, height: 800 });
  let currentStep = '啟動瀏覽器';
  try {
    // 1. 標題頁
    currentStep = '01-title';
    await cdp.goto(`${baseUrl}/`);
    await cdp.wait('#splash button.sp-submit:not([disabled])', {
      timeoutMs: 30_000,
      label: '標題頁載入完成',
    });
    await checkpoint(cdp, outDir, 1, 'title');
    await cdp.click('#splash button.sp-submit');

    // 2. 建角
    currentStep = '02-character-create';
    await cdp.wait('#charselect #slots button.slot.empty', { timeoutMs: 15_000 });
    await cdp.click('#charselect .roster-actions .spacer + button');
    await cdp.wait('app-character-create dialog[open]', { timeoutMs: 10_000 });
    await cdp.fill('app-character-create input[type="text"]', CHAR_NAME);
    // 測試分配一點素質確認表單互動正常。
    await cdp.click('app-character-create .cc-stats button[aria-label="STR +"]');
    await cdp.wait(200);
    await checkpoint(cdp, outDir, 2, 'character-create');
    await cdp.click('app-character-create button[type="submit"]');

    // 3. 角色列表
    currentStep = '03-character-list';
    await cdp.wait('app-character-create dialog[open]', { hidden: true, timeoutMs: 10_000 });
    await cdp.wait('#slots button.slot:not(.empty) .slot-name', { timeoutMs: 10_000 });
    const createdChar = await cdp.evaluate(() => {
      const raw = localStorage.getItem('ro-survivors.characters.v1');
      const list = raw ? JSON.parse(raw) : [];
      return list[0] ?? null;
    });
    assert.ok(createdChar, '建角後 localStorage 應存有角色資料');
    assert.equal(createdChar.name, CHAR_NAME, '角色名稱應與建立時一致');
    const characterId = createdChar.id;
    await cdp.wait('#btn-play:not([disabled])');
    await checkpoint(cdp, outDir, 3, 'character-list');
    await cdp.click('#btn-play');

    // 4. 廣場
    currentStep = '04-plaza';
    await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 20_000 });
    await cdp.wait('plaza-hud button[data-npc="captain"]', {
      timeoutMs: 10_000,
      label: '出生點靠近遠征隊長',
    });
    await cdp.wait(300);
    await checkpoint(cdp, outDir, 4, 'plaza');

    // 5. 遠征隊長選關與難度
    currentStep = '05-stage-select';
    await cdp.click('plaza-hud button[data-npc="captain"]');
    await cdp.wait('dialog.town-dialog[open] ro-stage-select-dialog', { timeoutMs: 10_000 });
    await cdp.click('ro-stage-select-dialog button[data-stage="prontera"]');
    // 操作難度面板：切換簡易模式並確認未開啟累積升級（讓升級選卡即時出現）。
    await cdp.check('ro-difficulty-panel input[data-flag="easy"]', true);
    await cdp.check('ro-difficulty-panel input[data-flag="bank"]', false);
    await cdp.wait(150);
    await checkpoint(cdp, outDir, 5, 'stage-select');
    await cdp.click('ro-stage-select-dialog button[data-action="depart"]');
      // 使用者 2026-12-08：按「出發」後會先開難度選單，需再確認一次。
      await cdp
        .wait('ro-difficulty-dialog [data-action="confirm"]', { timeoutMs: 5_000 })
        .then(() => cdp.click('ro-difficulty-dialog [data-action="confirm"]'))
        .catch(() => {});

    // 6. 進入戰鬥
    currentStep = '06-battle-enter';
    await cdp.wait('app-battle canvas.battle-canvas', { timeoutMs: 20_000 });
    await cdp.wait(
      async () =>
        cdp.evaluate(
          (name) => document.querySelector('[data-testid="hud-name"]')?.textContent?.trim() === name,
          CHAR_NAME,
        ),
      { timeoutMs: 20_000, label: '戰鬥 HUD 與主迴圈就緒' },
    );
    await cdp.wait(400);
    await checkpoint(cdp, outDir, 6, 'battle-enter');

    // 透過一般 UI 暫停並按「Salir al menú」（一般關卡可暫存時會寫出暫停快照並返回廣場）。
    currentStep = '06b-suspend-and-resume';
    const pauseExitSel = 'pause-summary .pause-btns button:nth-of-type(3)';
    await cdp.pressKey('Escape');
    await cdp.wait(pauseExitSel, {
      timeoutMs: 10_000,
      label: '戰鬥暫停選單（Salir al menú）',
    });
    await cdp.click(pauseExitSel);
    await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 15_000 });
    await cdp.wait('plaza-hud button[data-npc="captain"]', { timeoutMs: 10_000 });

    // 在遊戲寫出的暫停快照中安排掉落物（經驗寶石、金幣、寶箱、裝備、卡片）。
    const snapshotKey = `ro-survivors.run.v1.${characterId}`;
    const patched = await cdp.evaluate(
      (key, gearId, cardId) => {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const snap = JSON.parse(raw);
        const px = snap.player.x;
        const py = snap.player.y;
        const expNeeded = Math.max(1, Math.ceil((snap.expNext ?? 5) - (snap.exp ?? 0)));
        snap.pickups = [
          // 站在原地即可吸到經驗寶石並精準觸發 1 次升級選卡。
          { kind: 'gem', x: px, y: py, value: expNeeded },
          // 往右走可依序取得金幣並開啟寶箱（第一箱需 30 Zeny）。
          { kind: 'zeny', x: px + 145, y: py, value: 500 },
          { kind: 'chest', x: px + 165, y: py, value: 0 },
          // 繼續往右走可同時拾取裝備與卡片並觸發掉落揭曉。
          { kind: 'loot', x: px + 340, y: py, value: 0, ref: gearId, quality: 2 },
          { kind: 'card', x: px + 345, y: py, value: 0, ref: cardId, quality: 2 },
        ];
        localStorage.setItem(key, JSON.stringify(snap));
        return { x: px, y: py, stage: snap.stage, pickups: snap.pickups.length };
      },
      snapshotKey,
      TEST_GEAR_ID,
      TEST_CARD_ID,
    );
    assert.ok(patched, `遊戲暫停後應寫入暫停快照 ${snapshotKey}`);

    // 走一般 UI 續戰：找遠征隊長 → 出發 → 繼續未完成場次。
    await cdp.click('plaza-hud button[data-npc="captain"]');
    await cdp.wait('ro-stage-select-dialog button[data-action="depart"]', { timeoutMs: 10_000 });
    await cdp.click('ro-stage-select-dialog button[data-action="depart"]');
      // 使用者 2026-12-08：按「出發」後會先開難度選單，需再確認一次。
      await cdp
        .wait('ro-difficulty-dialog [data-action="confirm"]', { timeoutMs: 5_000 })
        .then(() => cdp.click('ro-difficulty-dialog [data-action="confirm"]'))
        .catch(() => {});
    await cdp.wait('dialog.town-dialog[open] .resume-actions button:first-of-type', {
      timeoutMs: 10_000,
      label: '續戰確認視窗',
    });
    await cdp.click('dialog.town-dialog[open] .resume-actions button:first-of-type');

    // 7. 升級選卡（透過 UI 選擇第一張）
    currentStep = '07-level-up-picker';
    await cdp.wait('level-up-picker .pk-card', { timeoutMs: 20_000, label: '升級選卡介面' });
    await cdp.wait(200);
    await checkpoint(cdp, outDir, 7, 'level-up-picker');
    await cdp.click('level-up-picker .pk-card', { index: 0 });
    await cdp.wait('level-up-picker .pk-card', { hidden: true, timeoutMs: 10_000 });

    // 8. 開寶箱選卡（往右走到寶箱位置並透過 UI 選卡）
    currentStep = '08-chest-picker';
    await holdKeysUntil(cdp, ['KeyD'], () => cdp.visible('level-up-picker .pk-card'), {
      timeoutMs: 12_000,
      label: '走到寶箱並開啟寶箱選卡',
    });
    await cdp.wait(200);
    await checkpoint(cdp, outDir, 8, 'chest-picker');
    await cdp.click('level-up-picker .pk-card', { index: 0 });
    await cdp.wait('level-up-picker .pk-card', { hidden: true, timeoutMs: 10_000 });

    // 9. 撿戰利品（繼續往右走拾取裝備與卡片，並透過 UI 確認掉落揭曉）
    currentStep = '09-loot-pickup';
    await holdKeysUntil(cdp, ['KeyD'], () => cdp.visible('dialog.drop-reveal[open]'), {
      timeoutMs: 12_000,
      label: '拾取戰利品並顯示掉落揭曉',
    });
    await cdp.wait(250);
    await checkpoint(cdp, outDir, 9, 'loot-pickup');

    // 逐一透過 UI 確認所有佇列中的掉落揭曉（最多等 5 筆避免無窮迴圈）。
    for (let i = 0; i < 5; i++) {
      if (!(await cdp.visible('dialog.drop-reveal[open]'))) break;
      await cdp.click('dialog.drop-reveal[open] .dr-get', { timeoutMs: 5000 });
      await cdp.wait(300);
    }
    // 稍微再向右走一小段確保裝備與卡片兩者都已進入拾取範圍。
    if (!(await cdp.visible('dialog.drop-reveal[open]'))) {
      const gotSecond = await holdKeysUntil(cdp, ['KeyD'], () => cdp.visible('dialog.drop-reveal[open]'), {
        timeoutMs: 2500,
        label: '確認第二項戰利品拾取',
      }).catch(() => false);
      if (gotSecond) {
        for (let i = 0; i < 5; i++) {
          if (!(await cdp.visible('dialog.drop-reveal[open]'))) break;
          await cdp.click('dialog.drop-reveal[open] .dr-get', { timeoutMs: 5000 });
          await cdp.wait(300);
        }
      }
    }
    await cdp.wait('dialog.drop-reveal[open]', { hidden: true, timeoutMs: 10_000 });

    // 10. 陣亡結算（暫停按 Salir al menú 產出快照 → 把快照改為 hp=1 並在身旁放敵人 → 續戰讓角色死亡進入結算 → 按 Volver al personaje）
    currentStep = '10-battle-summary';
    await cdp.pressKey('Escape');
    await cdp.wait(pauseExitSel, { timeoutMs: 10_000, label: '第二次暫停選單（Salir al menú）' });
    await cdp.click(pauseExitSel);
    await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 15_000 });
    await cdp.wait('plaza-hud button[data-npc="captain"]', { timeoutMs: 10_000 });

    const patchedDeath = await cdp.evaluate((key) => {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const snap = JSON.parse(raw);
      const px = snap.player.x;
      const py = snap.player.y;
      // 清除殘留拾取物與待處理選卡，並拉高升級門檻避免死亡前因升級回血並暫停戰鬥。
      snap.hp = 1;
      snap.exp = 0;
      snap.expNext = 999999;
      snap.pendingLevelUps = 0;
      snap.skillDeityPending = 0;
      snap.hand = null;
      snap.pickups = [];
      snap.bosses = [
        { id: 'mastering', x: px, y: py, hp: 52000, maxHp: 52000, enraged: true },
        { id: 'mastering', x: px + 10, y: py, hp: 52000, maxHp: 52000, enraged: true },
        { id: 'mastering', x: px - 10, y: py, hp: 52000, maxHp: 52000, enraged: true },
      ];
      localStorage.setItem(key, JSON.stringify(snap));
      return { hp: snap.hp, expNext: snap.expNext, bosses: snap.bosses.length };
    }, snapshotKey);
    assert.ok(patchedDeath, `第二次暫停後應寫入暫停快照 ${snapshotKey}`);

    await cdp.click('plaza-hud button[data-npc="captain"]');
    await cdp.wait('ro-stage-select-dialog button[data-action="depart"]', { timeoutMs: 10_000 });
    await cdp.click('ro-stage-select-dialog button[data-action="depart"]');
      // 使用者 2026-12-08：按「出發」後會先開難度選單，需再確認一次。
      await cdp
        .wait('ro-difficulty-dialog [data-action="confirm"]', { timeoutMs: 5_000 })
        .then(() => cdp.click('ro-difficulty-dialog [data-action="confirm"]'))
        .catch(() => {});
    await cdp.wait('dialog.town-dialog[open] .resume-actions button:first-of-type', {
      timeoutMs: 10_000,
      label: '續戰確認視窗（觸發死亡結算）',
    });
    await cdp.click('dialog.town-dialog[open] .resume-actions button:first-of-type');

    await cdp.wait(
      async () => {
        if (await cdp.visible('pause-summary [data-testid="summary-loot"]')) return true;
        // 防禦性處理：若途中仍觸發升級／寶箱選卡或掉落揭曉，立即關閉以免暫停戰鬥迴圈。
        if (await cdp.visible('level-up-picker .pk-card')) {
          await cdp.click('level-up-picker .pk-card', { index: 0 }).catch(() => {});
        } else if (await cdp.visible('dialog.drop-reveal[open] .dr-get')) {
          await cdp.click('dialog.drop-reveal[open] .dr-get').catch(() => {});
        }
        return false;
      },
      {
        timeoutMs: 25_000,
        intervalMs: 150,
        label: '戰鬥死亡結算戰利品清單',
      },
    );
    await cdp.wait(200);
    await checkpoint(cdp, outDir, 10, 'battle-summary');
    await cdp.click('pause-summary .summary-window [roWindowFooter] button');

    // 11. 回廣場確認存檔
    currentStep = '11-plaza-saved';
    await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 20_000 });
    await cdp.wait('plaza-hud [data-player-label]', { timeoutMs: 20_000, label: '返回廣場後顯示玩家' });
    await cdp.wait(300);

    const savedState = await cdp.evaluate(
      (charId, snapKey, gearId, cardId) => {
        const chars = JSON.parse(localStorage.getItem('ro-survivors.characters.v1') || '[]');
        const account = JSON.parse(localStorage.getItem('ro-survivors.account.v1') || '{}');
        const char = chars.find((c) => c.id === charId);
        const snap = localStorage.getItem(snapKey);
        const gearMatches = (account.inventory || []).filter((item) => item.itemId === gearId).length;
        const cardCount = Number(account.cards?.[String(cardId)] ?? 0);
        return {
          hasChar: Boolean(char),
          runs: char?.record?.runs ?? 0,
          snapCleared: snap === null,
          gearMatches,
          cardCount,
        };
      },
      characterId,
      snapshotKey,
      TEST_GEAR_ID,
      TEST_CARD_ID,
    );
    assert.equal(savedState.hasChar, true, '結算後角色資料應保留');
    assert.ok(savedState.runs >= 1, `結算後場次數應 >= 1（實際：${savedState.runs}）`);
    assert.equal(savedState.snapCleared, true, '結算後應清除暫停快照');
    assert.ok(savedState.gearMatches >= 1, `倉庫應收到拾取裝備 ${TEST_GEAR_ID}`);
    assert.ok(savedState.cardCount >= 1, `倉庫應收到拾取卡片 ${TEST_CARD_ID}`);
    await checkpoint(cdp, outDir, 11, 'plaza-saved');

    // 12. 角色面板
    currentStep = '12-character-panel';
    await cdp.click('plaza-hud #lobby-char');
    await cdp.wait('dialog.town-dialog[open] ro-character-panel', { timeoutMs: 10_000 });
    await cdp.wait(250);
    await checkpoint(cdp, outDir, 12, 'character-panel');
    await cdp.click('ro-character-panel .cp-foot button');
    await cdp.wait('dialog.town-dialog[open]', { hidden: true, timeoutMs: 10_000 });
    await cdp.wait(150);

    // 13. 廣場各 NPC：鐵匠、商店、寵物、外觀、成就、圖書館員（百科）
    // 除第一個緊接起點的鐵匠外，其餘 NPC 前皆重設回廣場起點，再沿固定方向走近目標。
    currentStep = '13-npc-blacksmith';
    await visitPlazaNpc(cdp, outDir, 13, {
      npcId: 'smith',
      name: 'npc-blacksmith',
      walkSteps: [{ keys: ['ArrowRight'] }],
      dialogSel: 'dialog.town-dialog[open] ro-blacksmith-dialog',
      closeSel: 'ro-blacksmith-dialog .ro-window-close',
    });

    currentStep = '14-npc-shop';
    await visitPlazaNpc(cdp, outDir, 14, {
      npcId: 'vendor',
      name: 'npc-shop',
      resetSpawn: true,
      walkSteps: [{ keys: ['ArrowRight'], durationMs: 650 }, { keys: ['ArrowRight', 'ArrowDown'] }],
      dialogSel: 'ro-npc-shop dialog[open]',
      closeSel: 'ro-npc-shop [roWindowFooter] .spacer + button',
    });

    currentStep = '15-npc-petkeeper';
    await visitPlazaNpc(cdp, outDir, 15, {
      npcId: 'petkeeper',
      name: 'npc-petkeeper',
      resetSpawn: true,
      walkSteps: [{ keys: ['ArrowLeft'] }],
      dialogSel: 'ro-petkeeper dialog[open]',
      closeSel: 'ro-petkeeper [roWindowFooter] button',
    });

    currentStep = '16-npc-cosmetics';
    await visitPlazaNpc(cdp, outDir, 16, {
      npcId: 'stylist',
      name: 'npc-cosmetics',
      resetSpawn: true,
      walkSteps: [
        { keys: ['ArrowLeft'], untilNpc: 'petkeeper' },
        { keys: ['ArrowLeft', 'ArrowDown'] },
      ],
      dialogSel: 'ro-cosmetics dialog[open]',
      closeSel: 'ro-cosmetics #st-close',
    });

    currentStep = '17-npc-achievements';
    await visitPlazaNpc(cdp, outDir, 17, {
      npcId: 'chronicle',
      name: 'npc-achievements',
      resetSpawn: true,
      walkSteps: [{ keys: ['ArrowLeft'] }],
      dialogSel: 'ro-achievements dialog[open]',
      closeSel: 'ro-achievements #chr-close',
    });

    currentStep = '18-npc-wiki';
    await visitPlazaNpc(cdp, outDir, 18, {
      npcId: 'librarian',
      name: 'npc-wiki',
      resetSpawn: true,
      walkSteps: [{ keys: ['ArrowLeft'], untilNpc: 'petkeeper' }, { keys: ['ArrowDown'] }],
      dialogSel: 'dialog.town-dialog[open] ro-wiki-dialog',
      closeSel: 'ro-wiki-dialog [roWindowFooter] button',
    });

    // 14. 回到角色列表並匯出存檔，檢查下載內容
    currentStep = '19-export-save';
    await cdp.click('plaza-hud #lobby-switch');
    await cdp.wait(
      async () => cdp.evaluate(() => location.pathname === '/characters'),
      { timeoutMs: 15_000, label: '等待路由切換至 /characters' },
    );
    await cdp.wait('#charselect #slots button.slot:not(.empty).selected', {
      timeoutMs: 15_000,
      label: '等待角色格出現且選取完成',
    });
    await cdp.wait('#save-transfer-actions button:first-of-type', { timeoutMs: 10_000 });
    await cdp.wait(300);

    await cdp.click('#save-transfer-actions button:first-of-type');
    const previewOpened = await cdp
      .wait('app-save-transfer dialog[open]', { timeoutMs: 2000 })
      .catch(() => false);
    if (!previewOpened) {
      await cdp.click('#save-transfer-actions button:first-of-type');
    }
    await cdp.wait('app-save-transfer dialog[open] [roWindowFooter] button.primary', {
      timeoutMs: 10_000,
      label: '匯出存檔預覽視窗',
    });
    await cdp.wait(200);
    await checkpoint(cdp, outDir, 19, 'export-save');

    const downloaded = await cdp.download(() =>
      cdp.click('app-save-transfer dialog[open] [roWindowFooter] button.primary'),
    );
    assert.match(downloaded.filename, /\.json$/i, `匯出檔名應為 JSON：${downloaded.filename}`);

    const parsedSave = JSON.parse(downloaded.content);
    assert.equal(parsedSave.format, 'ro-survivors-save', '匯出檔 format 應為 ro-survivors-save');
    assert.equal(parsedSave.version, 1, '匯出檔 version 應為 1');
    assert.equal(typeof parsedSave.exportedAt, 'string', '匯出檔應含 exportedAt 時間戳');

    const exportedChars = parsedSave.data?.['ro-survivors.characters.v1'];
    assert.ok(Array.isArray(exportedChars), '匯出檔應含角色清單');
    const exportedHero = exportedChars.find((c) => c.id === characterId);
    assert.ok(exportedHero, '匯出檔角色清單應包含新建角色');
    assert.equal(exportedHero.name, CHAR_NAME, '匯出檔角色名稱應一致');
    assert.ok((exportedHero.record?.runs ?? 0) >= 1, '匯出檔角色應記錄已完成場次');

    const exportedAccount = parsedSave.data?.['ro-survivors.account.v1'];
    assert.ok(exportedAccount, '匯出檔應含帳號倉庫資料');
    assert.ok(
      (exportedAccount.inventory ?? []).some((item) => item.itemId === TEST_GEAR_ID),
      `匯出檔倉庫應包含拾取裝備 ${TEST_GEAR_ID}`,
    );
    assert.ok(
      Number(exportedAccount.cards?.[String(TEST_CARD_ID)] ?? 0) >= 1,
      `匯出檔倉庫應包含拾取卡片 ${TEST_CARD_ID}`,
    );
    assert.equal(
      parsedSave.data?.[snapshotKey],
      undefined,
      '結算後匯出檔不應殘留進行中快照',
    );
    console.log(`[PASS] 匯出存檔驗證通過：${downloaded.filename}（${downloaded.buffer.length} bytes）`);

    await verifyExpandedPlayThrough(cdp, {
      baseUrl, outDir, characterId,
      setStep: (step) => { currentStep = step; },
      shot: async (index, name, metrics) => {
        currentStep = `${index}-${name}`;
        await checkpoint(cdp, outDir, index, name);
        console.log(`[METRICS] ${currentStep} ${JSON.stringify(metrics)}`);
      },
    });

    // 最後斷言：沒有任何對外請求、沒有任何 console errors。
    currentStep = '37-final-assertions';
    assert.deepEqual(
      cdp.blockedRequests,
      [],
      `偵測到對 127.0.0.1 以外的網路請求：\n${JSON.stringify(cdp.blockedRequests, null, 2)}`,
    );
    assert.deepEqual(
      cdp.consoleErrors,
      [],
      `偵測到 console errors：\n${JSON.stringify(cdp.consoleErrors, null, 2)}`,
    );

    console.log('=== 全部驗收檢查點通過（0 對外請求，0 console errors）===');
  } catch (err) {
    const currentUrl = await cdp.evaluate(() => location.href).catch(() => '(無法取得目前網址)');
    const failShot = path.join(outDir, `fail-${currentStep}.png`);
    const shotSaved = await cdp
      .screenshot(failShot)
      .then(() => failShot)
      .catch(() => '(無法擷取失敗畫面)');
    console.error(`[FAIL] 步驟：${currentStep}`);
    console.error(`[FAIL] 目前網址：${currentUrl}`);
    console.error(`[FAIL] 失敗截圖：${shotSaved}`);
    console.error(`[FAIL] 原因：${err instanceof Error ? err.stack ?? err.message : err}`);
    if (cdp.consoleErrors.length > 0) {
      console.error(`[FAIL] consoleErrors (${cdp.consoleErrors.length})：`);
      for (const item of cdp.consoleErrors) {
        console.error(`  - [${item.source}] ${item.text}`);
      }
    }
    if (cdp.blockedRequests.length > 0) {
      console.error(`[FAIL] blockedRequests (${cdp.blockedRequests.length})：`);
      for (const req of cdp.blockedRequests) {
        console.error(`  - ${req.method} ${req.url} (${req.resourceType})`);
      }
    }
    process.exitCode = 1;
  } finally {
    await cdp.close();
  }
}

run().catch((err) => {
  console.error('[FAIL] 啟動失敗：', err instanceof Error ? err.stack ?? err.message : err);
  process.exitCode = 1;
});
