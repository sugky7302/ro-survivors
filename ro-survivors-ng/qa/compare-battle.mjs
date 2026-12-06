#!/usr/bin/env node
/**
 * RO Survivors 戰鬥畫面並排比對工具（26-battle-hud ～ 30-battle-summary）。
 * - 原作透過 qa/serve-original.py --qa-hook 提供 ../ro-survivors-frontend-2026-12-02/。
 * - 新版透過 qa/serve.py 提供 --dist（或 QA_DIST）指定的建置目錄。
 * - 原作端每個畫面獨立重新載入並續戰覆寫快照（不依賴前一步關閉彈窗）；
 *   新版端直接導向 `/battle?characterId=...&stageId=prontera`（續戰加 `&resume=1`），不經由廣場走路。
 * - 每個畫面失敗時自動重試一次並保留已拍截圖繼續下一個。
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome } from './cdp.mjs';

const QA_DIR = path.dirname(fileURLToPath(import.meta.url));
const NG_ROOT = path.resolve(QA_DIR, '..');
const DEFAULT_SAVE_PATH = path.join(
  NG_ROOT,
  'src/features/save-transfer/test-data/original-browser-export.json',
);
const DEFAULT_OUT_DIR = '/private/tmp/claude-501/s/255777120542/scratchpad/wave76/shots';
const CHAR_ID = 'x07gn100mxawa510';
const CHAR_NAME = 'Legacy Marina';
const SNAP_KEY = `ro-survivors.run.v1.${CHAR_ID}`;

const PROFILES = [
  { id: 'desktop-zh', width: 1280, height: 800, mobile: false, lang: 'zh-TW' },
  { id: 'mobile-zh', width: 390, height: 844, mobile: true, lang: 'zh-TW' },
  { id: 'desktop-es', width: 1280, height: 800, mobile: false, lang: 'es' },
  { id: 'mobile-es', width: 390, height: 844, mobile: true, lang: 'es' },
];

function parseArgs(argv) {
  let outDir = process.env.QA_BATTLE_OUT ?? DEFAULT_OUT_DIR;
  let distDir = process.env.QA_DIST ?? path.join(NG_ROOT, 'dist/ro-survivors-ng/browser');
  let savePath = process.env.QA_SAVE ?? DEFAULT_SAVE_PATH;
  let origUrl = process.env.QA_ORIG_URL ?? '';
  let ngUrl = process.env.QA_NG_URL ?? '';
  let selectedProfiles = new Set(['desktop-zh', 'mobile-zh']);

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) outDir = argv[++i];
    else if (arg === '--dist' && argv[i + 1]) distDir = argv[++i];
    else if (arg === '--save' && argv[i + 1]) savePath = argv[++i];
    else if (arg === '--orig-url' && argv[i + 1]) origUrl = argv[++i];
    else if (arg === '--ng-url' && argv[i + 1]) ngUrl = argv[++i];
    else if (arg === '--profiles' && argv[i + 1]) {
      selectedProfiles = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        '用法：node qa/compare-battle.mjs [--dist <建置目錄>] [--out <輸出目錄>] [--profiles desktop-zh,mobile-zh]',
      );
      process.exit(0);
    }
  }

  const profiles = PROFILES.filter((p) => selectedProfiles.has(p.id));
  if (profiles.length === 0) {
    throw new Error('找不到指定的 profile，可用值：desktop-zh, mobile-zh, desktop-es, mobile-es');
  }
  return { outDir, distDir, savePath, origUrl, ngUrl, profiles };
}

async function startServer(scriptPath, args) {
  const proc = spawn('python3', [scriptPath, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  const logs = [];
  const url = await new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      reject(new Error(`啟動 ${path.basename(scriptPath)} 逾時：\n${logs.join('\n')}`));
    }, 10_000);

    const handle = (chunk) => {
      for (const line of chunk.toString('utf8').split(/\r?\n/)) {
        if (!line) continue;
        logs.push(line);
        const m = line.match(/^READY\s+(http:\/\/127\.0\.0\.1:\d+)\/?$/);
        if (m && !done) {
          done = true;
          clearTimeout(timer);
          resolve(m[1]);
        }
      }
    };
    proc.stdout.on('data', handle);
    proc.stderr.on('data', handle);
    proc.on('exit', (code) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        reject(new Error(`${path.basename(scriptPath)} 提前結束（code=${code}）：\n${logs.join('\n')}`));
      }
    });
  });

  return {
    url,
    stop: async () => {
      if (proc.exitCode === null && !proc.killed) {
        proc.kill('SIGTERM');
        await Promise.race([
          new Promise((r) => proc.once('exit', r)),
          new Promise((r) => setTimeout(r, 1500)),
        ]);
        if (proc.exitCode === null && !proc.killed) proc.kill('SIGKILL');
      }
    },
  };
}

async function holdKeysUntil(cdp, keys, predicate, { timeoutMs = 12_000, intervalMs = 70, label } = {}) {
  if (await predicate()) return true;
  for (const code of keys) await cdp.keyDown(code);
  try {
    return await cdp.wait(predicate, { timeoutMs, intervalMs, label });
  } finally {
    for (const code of keys) await cdp.keyUp(code);
  }
}

async function capturePng(cdp) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  return Buffer.from(data, 'base64');
}

async function stitchSideBySide(cdp, leftBuf, rightBuf, { screen, profile }) {
  const leftData = `data:image/png;base64,${leftBuf.toString('base64')}`;
  const rightData = `data:image/png;base64,${rightBuf.toString('base64')}`;
  const labelLeft = `ORIGINAL (原作)  ·  ${screen}  [${profile.width}x${profile.height} ${profile.lang}]`;
  const labelRight = `ANGULAR (新版)  ·  ${screen}  [${profile.width}x${profile.height} ${profile.lang}]`;

  const dataUrl = await cdp.evaluate(
    async (lSrc, rSrc, lText, rText) => {
      const loadImg = (src) =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('無法載入截圖影像'));
          img.src = src;
        });
      const [imgL, imgR] = await Promise.all([loadImg(lSrc), loadImg(rSrc)]);
      const header = 34;
      const gap = 4;
      const w = imgL.width + gap + imgR.width;
      const h = Math.max(imgL.height, imgR.height) + header;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#18233f';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px -apple-system, BlinkMacSystemFont, "Noto Sans TC", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(lText, 12, header / 2, Math.max(80, imgL.width - 20));
      ctx.fillText(rText, imgL.width + gap + 12, header / 2, Math.max(80, imgR.width - 20));

      ctx.fillStyle = '#6f8fd8';
      ctx.fillRect(imgL.width, 0, gap, h);

      ctx.drawImage(imgL, 0, header);
      ctx.drawImage(imgR, imgL.width + gap, header);
      return canvas.toDataURL('image/png');
    },
    leftData,
    rightData,
    labelLeft,
    labelRight,
  );
  return Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
}

/** 僅觸發升級選卡（給足經驗值並置於玩家腳下，不含寶箱）。 */
function makeLevelUpSnapshotPatch(snap) {
  const px = snap.player.x;
  const py = snap.player.y;
  const expNeeded = Math.max(100, Math.ceil(((snap.expNext ?? 5) - (snap.exp ?? 0)) * 2));
  snap.pickups = [
    { kind: 'gem', x: px, y: py, value: expNeeded },
    { kind: 'zeny', x: px + 10, y: py, value: 500 },
  ];
  return snap;
}

/** 僅觸發寶箱選卡（給足 Zeny 並將寶箱放於玩家右側，不含升級寶石）。 */
function makeChestSnapshotPatch(snap) {
  const px = snap.player.x;
  const py = snap.player.y;
  snap.zeny = Math.max(snap.zeny ?? 0, 500);
  snap.pickups = [
    { kind: 'zeny', x: px, y: py, value: 500 },
    { kind: 'chest', x: px + 95, y: py, value: 0 },
  ];
  return snap;
}

/** 建立統一的結算快照（相同擊殺、戰利品、卡片、DPS 與經驗）。 */
function makeSummarySnapshotPatch(snap, isAngular) {
  snap.time = Math.max(snap.time ?? 10, 62);
  snap.level = Math.max(snap.level ?? 2, 4);
  snap.kills = 42;
  snap.bossKills = 1;
  snap.nextBoss = 99;
  snap.bosses = [];
  snap.pickups = [];
  snap.charExp = { base: 180, job: 110, level: 2, exp: 51 };
  snap.runLoot = [
    {
      id: 1104,
      itemId: 1104,
      quality: 2,
      tier: 1,
      ilvl: 12,
      cards: [null, null],
      affixes: [{ stat: 'str', value: 3 }],
    },
    {
      id: 2301,
      itemId: 2301,
      quality: 1,
      tier: 1,
      ilvl: 10,
      cards: [null],
      affixes: [{ stat: 'vit', value: 2 }],
    },
  ];
  snap.runCards = [4001];
  snap.dmgLog = [
    ['atk_sword', [['hit', 1850]]],
    ['bash', [['hit', 920]]],
  ];
  snap.dmgSince = [
    ['atk_sword', 0],
    ['bash', 5],
  ];
  snap.dmgMax = [
    ['atk_sword', 85],
    ['bash', 140],
  ];
  if (isAngular) {
    snap.lootUntil = snap.time + 0.35;
  }
  return snap;
}

// ── 原作端：每個畫面透過重新載入＋獨立快照續戰，徹底消除跨步干擾 ───────────────

async function origDismissNonResumePopups(cdp) {
  await cdp.wait(300);
  for (let i = 0; i < 4; i++) {
    const hasAccDlg = await cdp.visible('#account-popup:not(.hidden) #acc-decline');
    if (hasAccDlg) {
      await cdp.click('#account-popup:not(.hidden) #acc-decline');
      await cdp.wait('#account-popup:not(.hidden)', { hidden: true, timeoutMs: 5000 }).catch(() => {});
      await cdp.wait(150);
      continue;
    }
    const hasNpcDlg = await cdp.visible('#npc-dialog:not(.hidden)');
    if (hasNpcDlg) {
      const hasSnap = await cdp.evaluate((key) => Boolean(localStorage.getItem(key)), SNAP_KEY);
      if (hasSnap) break; // 保留續戰彈窗，絕不點「放棄」刪除快照。
      await cdp.click('#npc-dialog:not(.hidden) #npc-options button:first-of-type');
      await cdp.wait('#npc-dialog:not(.hidden)', { hidden: true, timeoutMs: 5000 }).catch(() => {});
      await cdp.wait(150);
      continue;
    }
    break;
  }
}

async function origImportSaveOnce(cdp, origUrl, profile, savePath) {
  await cdp.goto(`${origUrl}/`);
  await cdp.wait('#sp-play:not([disabled])', { timeoutMs: 30_000, label: '[原作] 標題頁載入' });
  await cdp.click('#sp-lang .sp-lang-btn');
  await cdp.wait(`#sp-lang [data-lang="${profile.lang}"]`, { timeoutMs: 5000 });
  await cdp.click(`#sp-lang [data-lang="${profile.lang}"]`);
  await cdp.wait(250);

  await cdp.click('#sp-play');
  await cdp.wait('#charselect:not(.hidden) #save-transfer-actions:not(.hidden)', { timeoutMs: 15_000 });
  await cdp.setFileInputFiles('#save-import-file', [savePath]);
  await cdp.wait('#npc-dialog:not(.hidden) #npc-options button.primary', { timeoutMs: 10_000 });
  await cdp.click('#npc-dialog:not(.hidden) #npc-options button.primary');
  await cdp.wait(
    async () =>
      cdp.evaluate(() => {
        const dlg = document.getElementById('npc-dialog');
        if (!dlg || dlg.classList.contains('hidden')) return true;
        return dlg.querySelectorAll('#npc-options button').length === 1;
      }),
    { timeoutMs: 10_000 },
  );
  if (await cdp.visible('#npc-dialog:not(.hidden) #npc-options button')) {
    await cdp.click('#npc-dialog:not(.hidden) #npc-options button');
    await cdp.wait('#npc-dialog:not(.hidden)', { hidden: true, timeoutMs: 8000 });
  }
  await cdp.wait('#slots .slot:not(.empty)', { timeoutMs: 10_000 });
}

/** 重新載入原作並進入廣場（保留或清除快照由呼叫端控制）。 */
async function origReloadToLobby(cdp, origUrl) {
  await cdp.goto(`${origUrl}/`);
  await cdp.wait('#sp-play:not([disabled])', { timeoutMs: 30_000 });
  await cdp.click('#sp-play');
  await cdp.wait('#slots .slot:not(.empty)', { timeoutMs: 15_000 });
  await cdp.click('#slots .slot:not(.empty)');
  await cdp.wait('#btn-play:not([disabled])', { timeoutMs: 10_000 });
  await cdp.click('#btn-play');
  await cdp.wait('#lobby-ui:not(.hidden)', { timeoutMs: 25_000 });
  await origDismissNonResumePopups(cdp);
}

async function origOpenCaptain(cdp) {
  await cdp.wait(
    async () => cdp.evaluate(() => Boolean(globalThis.__qaLobby?.npcs?.some((n) => n.id === 'captain'))),
    { timeoutMs: 15_000, label: '[原作] 等待遠征隊長載入' },
  );
  await cdp.evaluate(() => {
    globalThis.__qaLobby?.npcs?.find((n) => n.id === 'captain')?.onTalk();
  });
}

async function origOpenPause(cdp) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await cdp.visible('#pause:not(.hidden)')) return;
    await cdp.evaluate(() => window.dispatchEvent(new Event('ro-pause')));
    if (await cdp.wait('#pause:not(.hidden)', { timeoutMs: 3000 }).then(() => true).catch(() => false)) {
      return;
    }
    await cdp.click('canvas.world3d').catch(() => {});
    await cdp.pressKey('Escape');
    if (await cdp.wait('#pause:not(.hidden)', { timeoutMs: 3000 }).then(() => true).catch(() => false)) {
      return;
    }
  }
  await cdp.wait('#pause:not(.hidden)', { timeoutMs: 4000, label: '[原作] 等待暫停視窗 #pause' });
}

async function origEnterFreshBattle(cdp, origUrl) {
  await cdp.evaluate((key) => localStorage.removeItem(key), SNAP_KEY).catch(() => {});
  await origReloadToLobby(cdp, origUrl);
  await origOpenCaptain(cdp);
  await cdp.wait('#stages:not(.hidden) #stg-go:not([disabled])', { timeoutMs: 10_000 });
  await cdp.click('#stg-go');
  await cdp.wait('#npc-dialog:not(.hidden) #npc-options button.primary', { timeoutMs: 10_000 });
  await cdp.click('#npc-dialog:not(.hidden) #npc-options button.primary');
  await cdp.wait('#hud:not(.hidden)', { timeoutMs: 25_000 });
}

/** 將覆寫後的快照寫入 localStorage，重載進廣場後直接點「進行中的戰鬥 → 繼續」進戰。 */
async function origResumeWithPatch(cdp, origUrl, baseSnapJson, patchFn, extraArg) {
  await cdp.evaluate(
    (key, rawBase, patchFnSrc, arg) => {
      const patch = new Function(`return (${patchFnSrc})`)();
      localStorage.setItem(key, JSON.stringify(patch(JSON.parse(rawBase), arg)));
    },
    SNAP_KEY,
    baseSnapJson,
    patchFn.toString(),
    extraArg,
  );
  await origReloadToLobby(cdp, origUrl);
  // 原作載入廣場時若偵測到快照會自動彈出「進行中的戰鬥」；若未彈出則開啟隊長觸發。
  const hasAutoResume = await cdp
    .wait('#npc-dialog:not(.hidden) #npc-options button.primary', { timeoutMs: 4000 })
    .then(() => true)
    .catch(() => false);
  if (!hasAutoResume) {
    await origOpenCaptain(cdp);
    await cdp.wait('#stages:not(.hidden) #stg-go', { timeoutMs: 10_000 });
    await cdp.click('#stg-go');
    await cdp.wait('#npc-dialog:not(.hidden) #npc-options button.primary', { timeoutMs: 10_000 });
  }
  await cdp.click('#npc-dialog:not(.hidden) #npc-options button.primary');
  await cdp.wait('#hud:not(.hidden)', { timeoutMs: 25_000 });
}

async function captureOriginalBattle(origUrl, profile, savePath) {
  const shots = new Map();
  const errors = [];
  const cdp = await launchChrome({
    width: profile.width,
    height: profile.height,
    mobile: profile.mobile,
  });

  const snap = async (name) => {
    shots.set(name, await capturePng(cdp));
    console.log(`  [ORIG ${profile.id}] ${name}`);
  };

  let baseSnapJson = null;
  const ensureBaseSnap = async () => {
    if (baseSnapJson) return baseSnapJson;
    if (!(await cdp.visible('#hud:not(.hidden)'))) {
      await origEnterFreshBattle(cdp, origUrl);
      await cdp.wait(300);
    }
    await origOpenPause(cdp);
    await cdp.wait('#pause:not(.hidden) #btn-quit', { timeoutMs: 8000 });
    await cdp.click('#btn-quit');
    await cdp.wait('#lobby-ui:not(.hidden)', { timeoutMs: 20_000 });
    const raw = await cdp.evaluate((key) => localStorage.getItem(key), SNAP_KEY);
    if (!raw) throw new Error('原作基準暫停快照建立失敗');
    baseSnapJson = raw;
    return baseSnapJson;
  };

  const tryStep = async (screen, fn) => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await fn();
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (attempt === 2) {
          errors.push({ side: 'original', screen, message: msg });
          console.warn(`  [WARN ORIG ${profile.id}] ${screen}: ${msg}`);
          return false;
        }
        console.warn(`  [RETRY ORIG ${profile.id}] ${screen} 第 1 次失敗（${msg}），重試中…`);
        await cdp.wait(300);
      }
    }
    return false;
  };

  try {
    await origImportSaveOnce(cdp, origUrl, profile, savePath);

    // 26. 戰鬥 HUD
    await tryStep('26-battle-hud', async () => {
      await origEnterFreshBattle(cdp, origUrl);
      await cdp.wait(900);
      await snap('26-battle-hud');
    });

    // 27. 暫停畫面（同時趁暫停取出基準快照）
    await tryStep('27-battle-pause', async () => {
      if (!(await cdp.visible('#hud:not(.hidden)'))) {
        await origEnterFreshBattle(cdp, origUrl);
        await cdp.wait(400);
      }
      await origOpenPause(cdp);
      await cdp.wait(250);
      await snap('27-battle-pause');
      await cdp.click('#btn-quit');
      await cdp.wait('#lobby-ui:not(.hidden)', { timeoutMs: 20_000 });
      const raw = await cdp.evaluate((key) => localStorage.getItem(key), SNAP_KEY);
      if (raw) baseSnapJson = raw;
    });

    // 28. 升級選卡（獨立重載＋快照續戰，若未立即彈出則短暫移動拾取經驗）
    await tryStep('28-battle-levelup', async () => {
      const base = await ensureBaseSnap();
      await origResumeWithPatch(cdp, origUrl, base, makeLevelUpSnapshotPatch, undefined);
      await holdKeysUntil(cdp, ['KeyD'], () => cdp.visible('#picker:not(.hidden) .pk-card'), {
        timeoutMs: 14_000,
        label: '[原作] 升級選卡 #picker',
      });
      await cdp.wait(350);
      await snap('28-battle-levelup');
    });

    // 29. 寶箱選卡（獨立重載＋僅放寶箱與 Zeny）
    await tryStep('29-battle-chest', async () => {
      const base = await ensureBaseSnap();
      await origResumeWithPatch(cdp, origUrl, base, makeChestSnapshotPatch, undefined);
      await cdp.wait(250);
      await holdKeysUntil(cdp, ['KeyD'], () => cdp.visible('#picker:not(.hidden) .pk-card'), {
        timeoutMs: 14_000,
        label: '[原作] 開寶箱選卡',
      });
      await cdp.wait(350);
      await snap('29-battle-chest');
    });

    // 30. 結算畫面（獨立重載＋勝利結算快照）
    await tryStep('30-battle-summary', async () => {
      const base = await ensureBaseSnap();
      await origResumeWithPatch(cdp, origUrl, base, makeSummarySnapshotPatch, false);
      await cdp.wait('#finish-btn:not(.hidden)', { timeoutMs: 20_000 });
      await cdp.click('#finish-btn');
      await cdp.wait('#gameover:not(.hidden)', { timeoutMs: 15_000 });
      await cdp.wait(350);
      await snap('30-battle-summary');
    });

    return {
      shots,
      errors,
      blockedRequests: [...cdp.blockedRequests],
      consoleErrors: [...cdp.consoleErrors],
    };
  } catch (err) {
    errors.push({ side: 'original', screen: 'battle', message: err instanceof Error ? err.message : String(err) });
    return {
      shots,
      errors,
      blockedRequests: [...cdp.blockedRequests],
      consoleErrors: [...cdp.consoleErrors],
    };
  } finally {
    await cdp.close();
  }
}

// ── 新版端：直接導向 /battle 路由，不經由廣場走路 ───────────────────────────────

const NG_PAUSE_QUIT_SEL = 'pause-summary .pause-btns button:nth-of-type(3)';

async function ngImportSaveOnce(cdp, ngUrl, profile, savePath) {
  await cdp.goto(`${ngUrl}/`);
  await cdp.wait('#splash button.sp-submit:not([disabled])', { timeoutMs: 30_000, label: '[新版] 標題頁載入' });
  await cdp.click('#sp-lang .sp-lang-btn');
  await cdp.wait(`#sp-lang [data-lang="${profile.lang}"]`, { timeoutMs: 5000 });
  await cdp.click(`#sp-lang [data-lang="${profile.lang}"]`);
  await cdp.wait(250);

  await cdp.click('#splash button.sp-submit');
  await cdp.wait(async () => cdp.evaluate(() => location.pathname === '/characters'), { timeoutMs: 15_000 });
  await cdp.wait('#charselect #save-transfer-actions', { timeoutMs: 15_000 });
  await cdp.wait(250);
  await cdp.setFileInputFiles('app-save-transfer input[type="file"]', [savePath]);
  await cdp.wait('app-save-transfer dialog[open] [roWindowFooter] button:last-of-type', { timeoutMs: 10_000 });
  await cdp.click('app-save-transfer dialog[open] [roWindowFooter] button:last-of-type');
  await cdp.wait(
    async () =>
      cdp.evaluate(() => {
        const dlg = document.querySelector('app-save-transfer dialog[open]');
        if (!dlg) return true;
        return dlg.querySelectorAll('[roWindowFooter] button').length === 1;
      }),
    { timeoutMs: 10_000 },
  );
  if (await cdp.visible('app-save-transfer dialog[open] [roWindowFooter] button')) {
    await cdp.click('app-save-transfer dialog[open] [roWindowFooter] button');
    await cdp.wait('app-save-transfer dialog[open]', { hidden: true, timeoutMs: 8000 });
  }
  await cdp.wait('#slots button.slot:not(.empty)', { timeoutMs: 10_000 });
}

async function ngWaitBattleReady(cdp) {
  await cdp.wait(
    async () =>
      cdp.evaluate(
        (name) => document.querySelector('[data-testid="hud-name"]')?.textContent?.trim() === name,
        CHAR_NAME,
      ),
    { timeoutMs: 25_000, label: '[新版] 等待戰鬥 HUD 載入' },
  );
  await cdp
    .wait(
      async () =>
        cdp.evaluate(() => {
          const img = document.getElementById('hud-portrait');
          return Boolean(img && img.tagName === 'IMG' && img.complete && img.naturalWidth > 0);
        }),
      { timeoutMs: 10_000 },
    )
    .catch(() => {});
}

async function ngOpenFreshBattle(cdp, ngUrl) {
  await cdp.evaluate((key) => localStorage.removeItem(key), SNAP_KEY);
  await cdp.goto(`${ngUrl}/battle?characterId=${CHAR_ID}&stageId=prontera`);
  await ngWaitBattleReady(cdp);
}

async function ngResumeWithPatch(cdp, ngUrl, baseSnapJson, patchFn, extraArg) {
  await cdp.evaluate(
    (key, rawBase, patchFnSrc, arg) => {
      const patch = new Function(`return (${patchFnSrc})`)();
      localStorage.setItem(key, JSON.stringify(patch(JSON.parse(rawBase), arg)));
    },
    SNAP_KEY,
    baseSnapJson,
    patchFn.toString(),
    extraArg,
  );
  await cdp.goto(`${ngUrl}/battle?characterId=${CHAR_ID}&stageId=prontera&resume=1`);
}

async function captureAngularBattle(ngUrl, profile, savePath) {
  const shots = new Map();
  const errors = [];
  const cdp = await launchChrome({
    width: profile.width,
    height: profile.height,
    mobile: profile.mobile,
  });

  const snap = async (name) => {
    shots.set(name, await capturePng(cdp));
    console.log(`  [NG   ${profile.id}] ${name}`);
  };

  let baseSnapJson = null;
  const ensureBaseSnap = async () => {
    if (baseSnapJson) return baseSnapJson;
    await ngOpenFreshBattle(cdp, ngUrl);
    await cdp.wait(300);
    await cdp.pressKey('Escape');
    await cdp.wait(NG_PAUSE_QUIT_SEL, { timeoutMs: 10_000 });
    await cdp.click(NG_PAUSE_QUIT_SEL);
    await cdp.wait(async () => cdp.evaluate((key) => Boolean(localStorage.getItem(key)), SNAP_KEY), {
      timeoutMs: 15_000,
      label: '[新版] 等待基準暫停快照寫入',
    });
    const raw = await cdp.evaluate((key) => localStorage.getItem(key), SNAP_KEY);
    if (!raw) throw new Error('新版基準暫停快照建立失敗');
    baseSnapJson = raw;
    return baseSnapJson;
  };

  const tryStep = async (screen, fn) => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await fn();
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (attempt === 2) {
          errors.push({ side: 'angular', screen, message: msg });
          console.warn(`  [WARN NG ${profile.id}] ${screen}: ${msg}`);
          return false;
        }
        console.warn(`  [RETRY NG ${profile.id}] ${screen} 第 1 次失敗（${msg}），重試中…`);
        await cdp.wait(300);
      }
    }
    return false;
  };

  try {
    await ngImportSaveOnce(cdp, ngUrl, profile, savePath);

    // 26. 戰鬥 HUD
    await tryStep('26-battle-hud', async () => {
      await ngOpenFreshBattle(cdp, ngUrl);
      await cdp.wait(600);
      await snap('26-battle-hud');
    });

    // 27. 暫停畫面（同時儲存一份基準快照）
    await tryStep('27-battle-pause', async () => {
      if (!(await cdp.visible('[data-testid="battle-hud"]'))) {
        await ngOpenFreshBattle(cdp, ngUrl);
        await cdp.wait(400);
      }
      await cdp.pressKey('Escape');
      await cdp.wait(NG_PAUSE_QUIT_SEL, { timeoutMs: 10_000 });
      await cdp.wait(250);
      await snap('27-battle-pause');
      await cdp.click(NG_PAUSE_QUIT_SEL);
      await cdp
        .wait(async () => cdp.evaluate((key) => Boolean(localStorage.getItem(key)), SNAP_KEY), {
          timeoutMs: 10_000,
        })
        .catch(() => {});
      const raw = await cdp.evaluate((key) => localStorage.getItem(key), SNAP_KEY);
      if (raw) baseSnapJson = raw;
    });

    // 28. 升級選卡（直接導向 /battle&resume=1）
    await tryStep('28-battle-levelup', async () => {
      const base = await ensureBaseSnap();
      await ngResumeWithPatch(cdp, ngUrl, base, makeLevelUpSnapshotPatch, undefined);
      await holdKeysUntil(cdp, ['KeyD'], () => cdp.visible('level-up-picker .pk-card'), {
        timeoutMs: 15_000,
        label: '[新版] 升級選卡',
      });
      await cdp.wait(300);
      await snap('28-battle-levelup');
    });

    // 29. 寶箱選卡（直接導向 /battle&resume=1，僅放寶箱與 Zeny）
    await tryStep('29-battle-chest', async () => {
      const base = await ensureBaseSnap();
      await ngResumeWithPatch(cdp, ngUrl, base, makeChestSnapshotPatch, undefined);
      await ngWaitBattleReady(cdp);
      await cdp.wait(250);
      await holdKeysUntil(cdp, ['KeyD'], () => cdp.visible('level-up-picker .pk-card'), {
        timeoutMs: 15_000,
        label: '[新版] 開寶箱選卡',
      });
      await cdp.wait(300);
      await snap('29-battle-chest');
    });

    // 30. 結算畫面（直接導向 /battle&resume=1）
    await tryStep('30-battle-summary', async () => {
      const base = await ensureBaseSnap();
      await ngResumeWithPatch(cdp, ngUrl, base, makeSummarySnapshotPatch, true);
      await cdp.wait('pause-summary [data-testid="summary-loot"]', { timeoutMs: 20_000 });
      await cdp.wait(300);
      await snap('30-battle-summary');
    });

    return {
      shots,
      errors,
      blockedRequests: [...cdp.blockedRequests],
      consoleErrors: [...cdp.consoleErrors],
    };
  } catch (err) {
    errors.push({ side: 'angular', screen: 'battle', message: err instanceof Error ? err.message : String(err) });
    return {
      shots,
      errors,
      blockedRequests: [...cdp.blockedRequests],
      consoleErrors: [...cdp.consoleErrors],
    };
  } finally {
    await cdp.close();
  }
}

async function run() {
  const { outDir, distDir, savePath, origUrl: cliOrigUrl, ngUrl: cliNgUrl, profiles } = parseArgs(
    process.argv.slice(2),
  );
  if (!fs.existsSync(savePath)) {
    throw new Error(`找不到共同存檔檔：${savePath}`);
  }
  fs.mkdirSync(outDir, { recursive: true });

  const ownedServers = [];
  let origUrl = cliOrigUrl;
  let ngUrl = cliNgUrl;

  try {
    if (!origUrl) {
      const origSrv = await startServer(path.join(QA_DIR, 'serve-original.py'), [
        path.resolve(NG_ROOT, '../ro-survivors-frontend-2026-12-02'),
        '0',
        '--qa-hook',
      ]);
      ownedServers.push(origSrv);
      origUrl = origSrv.url;
    }
    if (!ngUrl) {
      const ngSrv = await startServer(path.join(QA_DIR, 'serve.py'), [distDir, '0']);
      ownedServers.push(ngSrv);
      ngUrl = ngSrv.url;
    }

    console.log(`原作網址：${origUrl}`);
    console.log(`新版網址：${ngUrl}（建置：${distDir}）`);
    console.log(`共同存檔：${savePath}`);
    console.log(`輸出目錄：${outDir}`);

    const summary = {
      generatedAt: new Date().toISOString(),
      distDir,
      savePath,
      profiles: {},
    };

    const compositor = await launchChrome({ width: 800, height: 600 });
    try {
      for (const profile of profiles) {
        console.log(`\n=== Profile: ${profile.id} (${profile.width}x${profile.height}, ${profile.lang}) ===`);
        const origRes = await captureOriginalBattle(origUrl, profile, savePath);
        const ngRes = await captureAngularBattle(ngUrl, profile, savePath);

        const profileDir = path.join(outDir, profile.id);
        fs.rmSync(profileDir, { recursive: true, force: true });
        fs.mkdirSync(profileDir, { recursive: true });

        const allScreens = [...new Set([...origRes.shots.keys(), ...ngRes.shots.keys()])].sort();
        const paired = [];
        const missing = [];

        for (const screen of allScreens) {
          const left = origRes.shots.get(screen);
          const right = ngRes.shots.get(screen);
          if (left && right) {
            const combined = await stitchSideBySide(compositor, left, right, { screen, profile });
            fs.writeFileSync(path.join(profileDir, `${screen}.png`), combined);
            paired.push(screen);
          } else {
            missing.push({ screen, hasOriginal: Boolean(left), hasAngular: Boolean(right) });
            if (left) fs.writeFileSync(path.join(profileDir, `${screen}-orig-only.png`), left);
            if (right) fs.writeFileSync(path.join(profileDir, `${screen}-ng-only.png`), right);
          }
        }

        summary.profiles[profile.id] = {
          pairedCount: paired.length,
          paired,
          missing,
          errors: [...origRes.errors, ...ngRes.errors],
          ngBlockedRequests: ngRes.blockedRequests,
          ngConsoleErrors: ngRes.consoleErrors,
          origBlockedRequestsCount: origRes.blockedRequests.length,
          origConsoleErrors: origRes.consoleErrors,
        };
        console.log(
          `完成 ${profile.id}：成功並排 ${paired.length} 張，缺漏 ${missing.length} 張，錯誤 ${origRes.errors.length + ngRes.errors.length}`,
        );
      }
    } finally {
      await compositor.close();
    }

    const manifestPath = path.join(outDir, 'manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(summary, null, 2));
    console.log(`\n清單已寫入：${manifestPath}`);

    const totalErrors = Object.values(summary.profiles).reduce(
      (sum, p) => sum + p.errors.length + p.missing.length + p.ngBlockedRequests.length,
      0,
    );
    if (totalErrors > 0) {
      console.error(`發現 ${totalErrors} 項拍攝缺漏、步驟錯誤或新版對外請求，詳見 manifest.json。`);
      process.exitCode = 1;
    } else {
      console.log('=== 戰鬥畫面並排拍攝完成（5 畫面 × 各尺寸全部成功）===');
    }
  } finally {
    for (const srv of ownedServers) {
      await srv.stop();
    }
  }
}

run().catch((err) => {
  console.error('[FAIL]', err instanceof Error ? err.stack ?? err.message : err);
  process.exitCode = 1;
});
