#!/usr/bin/env node
/**
 * RO Survivors 戰鬥畫面並排比對工具（26-battle-hud ～ 30-battle-summary）。
 * - 原作透過 qa/serve-original.py --qa-hook 提供 ../ro-survivors-frontend-2026-12-02/。
 * - 新版透過 qa/serve.py 提供 --dist（或 QA_DIST）指定的建置目錄。
 * - 每個畫面皆先離開戰鬥頁（避免 `window:pagehide` 覆寫快照）再寫入對應快照，
 *   以遊戲內建還原路徑直接進入目標狀態（`pendingLevelUps=1` 觸發 28、玩家腳下寶箱觸發 29、`nextBoss=99` 觸發 30），
 *   零走路、零跨步依賴；單一畫面失敗時自動重試一次並保留其餘截圖。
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
  'src/web/adapters/save-transfer/test-data/original-browser-export.json',
);
const DEFAULT_OUT_DIR = '/private/tmp/claude-501/s/255777120542/scratchpad/wave86/shots';
const CHAR_ID = 'x07gn100mxawa510';
const CHAR_NAME = 'Legacy Marina';
const SNAP_KEY = `ro-survivors.run.v1.${CHAR_ID}`;

const PROFILES = [
  { id: 'desktop-zh', width: 1280, height: 800, mobile: false, lang: 'zh-TW' },
  { id: 'mobile-zh', width: 390, height: 844, mobile: true, lang: 'zh-TW' },
  { id: 'desktop-es', width: 1280, height: 800, mobile: false, lang: 'es' },
  { id: 'mobile-es', width: 390, height: 844, mobile: true, lang: 'es' },
];

const ALL_SCREENS = [
  '26-battle-hud',
  '27-battle-pause',
  '28-battle-levelup',
  '29-battle-chest',
  '30-battle-summary',
];

function parseArgs(argv) {
  let outDir = process.env.QA_BATTLE_OUT ?? DEFAULT_OUT_DIR;
  let distDir = process.env.QA_DIST ?? path.join(NG_ROOT, 'dist/ro-survivors-ng/browser');
  let savePath = process.env.QA_SAVE ?? DEFAULT_SAVE_PATH;
  let origUrl = process.env.QA_ORIG_URL ?? '';
  let ngUrl = process.env.QA_NG_URL ?? '';
  let selectedProfiles = new Set(['desktop-zh', 'mobile-zh']);
  let selectedScreens = new Set(ALL_SCREENS);
  let sizeOverride = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) outDir = argv[++i];
    else if (arg === '--dist' && argv[i + 1]) distDir = argv[++i];
    else if (arg === '--save' && argv[i + 1]) savePath = argv[++i];
    else if (arg === '--orig-url' && argv[i + 1]) origUrl = argv[++i];
    else if (arg === '--ng-url' && argv[i + 1]) ngUrl = argv[++i];
    else if (arg === '--profiles' && argv[i + 1]) {
      selectedProfiles = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg === '--screens' && argv[i + 1]) {
      selectedScreens = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg === '--size' && argv[i + 1]) {
      const m = /^(\d+)x(\d+)$/.exec(argv[++i]);
      if (!m) throw new Error('--size 格式：<寬>x<高>，例如 1216x650');
      sizeOverride = { width: Number(m[1]), height: Number(m[2]) };
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        '用法：node qa/compare-battle.mjs [--dist <建置目錄>] [--out <輸出目錄>] [--profiles desktop-zh,mobile-zh] [--screens 30-battle-summary] [--size 1216x650]',
      );
      process.exit(0);
    }
  }

  const profiles = PROFILES.filter((p) => selectedProfiles.has(p.id));
  if (profiles.length === 0) {
    throw new Error('找不到指定的 profile，可用值：desktop-zh, mobile-zh, desktop-es, mobile-es');
  }
  const screens = new Set(ALL_SCREENS.filter((s) => selectedScreens.has(s)));
  if (screens.size === 0) {
    throw new Error(`找不到指定的 screen，可用值：${ALL_SCREENS.join(', ')}`);
  }
  if (sizeOverride) {
    for (const p of profiles) { p.width = sizeOverride.width; p.height = sizeOverride.height; }
  }
  return { outDir, distDir, savePath, origUrl, ngUrl, profiles, screens };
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

/** 26 的 HP 比例示範：把快照血量調成指定比例（原作與新版共用同一份快照格式）。
 *  快照本身不含 stats，最大生命必須由實戰 HUD 讀到（`maxHp`）；缺值時退回「快照血量即滿血」。 */
function makeHudSnapshotPatch(snap, options) {
  const ratio = Math.max(0, Math.min(1, Number(options?.ratio ?? 1)));
  const max = Number(options?.maxHp) > 0 ? Number(options.maxHp) : snap.hp;
  const maxHp = Number.isFinite(max) && max > 0 ? max : 1;
  snap.hp = Math.max(1, Math.min(maxHp, Math.round(maxHp * ratio)));
  return snap;
}

/** 讀取戰鬥 HUD 上的「目前 / 最大」生命文字，作為 26 血量比例的換算基準。 */
async function readHudHp(cdp, textSelector) {
  return cdp.evaluate((sel) => {
    const text = document.querySelector(sel)?.textContent ?? '';
    const m = /(\d+)\s*\/\s*(\d+)/.exec(text);
    return m ? { hp: Number(m[1]), maxHp: Number(m[2]) } : null;
  }, textSelector);
}

/** 28 升級選卡：設定 pendingLevelUps=1，原作 restore() 與新版 fromSnapshot() 皆於第 0 幀直接開選卡。 */
function makeLevelUpSnapshotPatch(snap) {
  snap.level = Math.max(snap.level ?? 1, 2);
  snap.pendingLevelUps = 1;
  snap.difficulty = { ...(snap.difficulty ?? {}), bank: 0 };
  delete snap.hand;
  snap.pickups = [];
  return snap;
}

/** 29 寶箱選卡：給足 Zeny 並於玩家中心放置寶箱（距離 10px < 34px），兩端於第 1 幀自動觸發開寶箱。 */
function makeChestSnapshotPatch(snap) {
  const px = snap.player.x;
  const py = snap.player.y;
  snap.pendingLevelUps = 0;
  snap.chestsOpened = 0;
  snap.zeny = 500;
  snap.difficulty = { ...(snap.difficulty ?? {}), bank: 0 };
  delete snap.hand;
  snap.pickups = [{ kind: 'chest', x: px, y: py - 10, value: 0 }];
  return snap;
}

/** 30 結算畫面：統一擊殺、戰利品、卡片、DPS 與經驗，nextBoss=99 且無存活 Boss 直接進入勝利拾取階段。 */
function makeSummarySnapshotPatch(snap, isAngular) {
  snap.time = Math.max(snap.time ?? 10, 62);
  snap.level = Math.max(snap.level ?? 2, 4);
  snap.pendingLevelUps = 0;
  snap.difficulty = { ...(snap.difficulty ?? {}), bank: 0 };
  delete snap.hand;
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
  // 原作一般命中預設鍵為 "Golpe"（uR 集合內不加字尾；非 Golpe 如 "hit" 才會顯示「· hit」）。
  snap.dmgLog = [
    ['atk_sword', [['Golpe', 1850]]],
    ['bash', [['Golpe', 920]]],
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

// ── 原作端：先回標題頁（釋放舊戰鬥避免 pagehide 覆寫）再寫快照並續戰 ────────────

async function origImportSaveOnce(cdp, origUrl, profile, savePath) {
  await cdp.goto(`${origUrl}/`);
  await cdp.wait('#sp-play:not([disabled])', { timeoutMs: 30_000, label: '[原作] 標題頁載入' });
  await cdp.click('#sp-lang .sp-lang-btn');
  await cdp.wait(`#sp-lang [data-lang="${profile.lang}"]`, { timeoutMs: 5000 });
  await cdp.click(`#sp-lang [data-lang="${profile.lang}"]`);
  await cdp.wait(200);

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

async function origGotoTitle(cdp, origUrl) {
  await cdp.goto(`${origUrl}/`);
  await cdp.wait('#sp-play:not([disabled])', { timeoutMs: 30_000, label: '[原作] 回到標題頁' });
}

async function origEnterLobbyFromTitle(cdp) {
  await cdp.click('#sp-play');
  await cdp.wait('#slots .slot:not(.empty)', { timeoutMs: 15_000 });
  await cdp.click('#slots .slot:not(.empty)');
  await cdp.wait('#btn-play:not([disabled])', { timeoutMs: 10_000 });
  await cdp.click('#btn-play');
  await cdp.wait('#lobby-ui:not(.hidden)', { timeoutMs: 25_000 });
  await cdp.wait(250);
  if (await cdp.visible('#account-popup:not(.hidden) #acc-decline')) {
    await cdp.click('#account-popup:not(.hidden) #acc-decline');
    await cdp.wait('#account-popup:not(.hidden)', { hidden: true, timeoutMs: 5000 }).catch(() => {});
  }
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

async function origStartFreshBattle(cdp, origUrl) {
  await origGotoTitle(cdp, origUrl);
  await cdp.evaluate((key) => localStorage.removeItem(key), SNAP_KEY);
  await origEnterLobbyFromTitle(cdp);
  // 清除非續戰彈窗（例如線上頻道提示）。
  if (await cdp.visible('#npc-dialog:not(.hidden)')) {
    await cdp.click('#npc-dialog:not(.hidden) #npc-options button:first-of-type');
    await cdp.wait('#npc-dialog:not(.hidden)', { hidden: true, timeoutMs: 5000 }).catch(() => {});
  }
  await origOpenCaptain(cdp);
  await cdp.wait('#stages:not(.hidden) #stg-go:not([disabled])', { timeoutMs: 10_000 });
  await cdp.click('#stg-go');
  await cdp.wait('#npc-dialog:not(.hidden) #npc-options button.primary', { timeoutMs: 10_000 });
  await cdp.click('#npc-dialog:not(.hidden) #npc-options button.primary');
  await cdp.wait('#hud:not(.hidden)', { timeoutMs: 25_000 });
}

/** 先回標題頁寫入覆寫快照，進廣場後確認「進行中的戰鬥」續戰彈窗（絕不誤點頻道彈窗或放棄）。 */
async function origResumeWithPatch(cdp, origUrl, baseSnapJson, patchFn, extraArg) {
  await origGotoTitle(cdp, origUrl);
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
  await origEnterLobbyFromTitle(cdp);

  // 檢查是否已自動彈出「進行中的戰鬥」續戰彈窗（j3）；若出現其他彈窗先拒絕再由隊長開啟。
  let resumeOpened = false;
  for (let i = 0; i < 3; i++) {
    const visible = await cdp
      .wait('#npc-dialog:not(.hidden) #npc-options button.primary', { timeoutMs: 2500 })
      .then(() => true)
      .catch(() => false);
    if (!visible) break;
    const isResumeDlg = await cdp.evaluate(() => {
      const text = (document.getElementById('npc-text')?.textContent ?? '').toLowerCase();
      return text.includes('prontera') || text.includes('普隆德拉') || text.includes('nv') || text.includes('lv');
    });
    if (isResumeDlg) {
      resumeOpened = true;
      break;
    }
    await cdp.click('#npc-dialog:not(.hidden) #npc-options button:first-of-type');
    await cdp.wait('#npc-dialog:not(.hidden)', { hidden: true, timeoutMs: 5000 }).catch(() => {});
    await cdp.wait(150);
  }

  if (!resumeOpened) {
    await origOpenCaptain(cdp);
    await cdp.wait('#stages:not(.hidden) #stg-go', { timeoutMs: 10_000 });
    await cdp.click('#stg-go');
    await cdp.wait('#npc-dialog:not(.hidden) #npc-options button.primary', { timeoutMs: 10_000 });
  }
  await cdp.click('#npc-dialog:not(.hidden) #npc-options button.primary');
  await cdp.wait('#hud:not(.hidden)', { timeoutMs: 25_000 });
}

async function captureOriginalBattle(origUrl, profile, savePath, screens) {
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
  // 26 的血量比例需要「最大生命」，快照沒有 stats，所以由 ensureBaseSnap 的實戰 HUD 讀回來。
  let baseMaxHp = null;
  const ensureBaseSnap = async () => {
    if (baseSnapJson) return baseSnapJson;
    await origStartFreshBattle(cdp, origUrl);
    await cdp.wait(300);
    baseMaxHp = (await readHudHp(cdp, '#hp-text'))?.maxHp ?? null;
    await origOpenPause(cdp);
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
        await cdp.wait(250);
      }
    }
    return false;
  };

  try {
    await origImportSaveOnce(cdp, origUrl, profile, savePath);

    // 26. 戰鬥 HUD
    if (screens.has('26-battle-hud')) {
      await tryStep('26-battle-hud', async () => {
        if (process.env.QA_HP_RATIO) {
          const base = await ensureBaseSnap();
          const options = { ratio: Number(process.env.QA_HP_RATIO), maxHp: baseMaxHp };
          await origResumeWithPatch(cdp, origUrl, base, makeHudSnapshotPatch, options);
          await cdp.wait('#hud:not(.hidden)', { timeoutMs: 25_000 });
          await cdp.wait(900);
          console.log(`  [ORIG ${profile.id}] hp 比例 ${options.ratio}（maxHp=${baseMaxHp}）: ${JSON.stringify(await readHudHp(cdp, '#hp-text'))}`);
        } else {
          await origStartFreshBattle(cdp, origUrl);
          await cdp.wait(800);
        }
        await snap('26-battle-hud');
        // QA：按 C 開啟角色資訊視窗後截圖（QA_STATS_SHOT=1）。
        if (process.env.QA_STATS_SHOT) {
          await cdp.pressKey('KeyC');
          await cdp.wait('[data-testid="battle-stat-rows"]', { timeoutMs: 10_000 }).catch(() => {});
          await cdp.wait(400);
          await snap('26-battle-stats');
        }
        // 不需要 QA hook：用玩家血條的實際寬度推算 pixelScale（原作 50 世界單位寬，main @584176）。
        let barInfo = null;
        for (let i = 0; i < 30; i++) {
          barInfo = await cdp.evaluate(() => {
            const bar = document.querySelector('.player-bar') ?? document.querySelector('[data-testid="hud-player-bar"]');
            if (!bar) return { found: false };
            const r = bar.getBoundingClientRect();
            const cs = getComputedStyle(bar);
            return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, transform: cs.transform };
          });
          if (barInfo && barInfo.found !== false) break;
          await cdp.wait(300);
        }
        console.log(`  [NG   ${profile.id}] player bar: ${JSON.stringify(barInfo)} -> pixelScale=${barInfo ? (barInfo.w / 50).toFixed(3) : 'n/a'}`);
        const px = await measureBattlePlayerPixelsSafe(
          cdp,
          async (hide) => cdp.evaluate((h) => {
            const pl = globalThis.__qaLobby?.player;
            if (pl?.view) pl.view.visible = !h;
          }, hide),
        );
        console.log(`  [ORIG ${profile.id}] battle player pixels: ${JSON.stringify(px)}`);
      });
    }

    // 27. 暫停畫面（同時保存基準暫停快照供 28～30 獨立使用）
    if (screens.has('27-battle-pause')) {
      await tryStep('27-battle-pause', async () => {
        if (!(await cdp.visible('#hud:not(.hidden)'))) {
          await origStartFreshBattle(cdp, origUrl);
          await cdp.wait(400);
        }
        baseMaxHp = (await readHudHp(cdp, '#hp-text'))?.maxHp ?? baseMaxHp;
        await origOpenPause(cdp);
        await cdp.wait(250);
        await snap('27-battle-pause');
        await cdp.click('#btn-quit');
        await cdp.wait('#lobby-ui:not(.hidden)', { timeoutMs: 20_000 });
        const raw = await cdp.evaluate((key) => localStorage.getItem(key), SNAP_KEY);
        if (raw) baseSnapJson = raw;
      });
    }

    // 28. 升級選卡（pendingLevelUps=1，進場第 0 幀即開 #picker）
    if (screens.has('28-battle-levelup')) {
      await tryStep('28-battle-levelup', async () => {
        const base = await ensureBaseSnap();
        await origResumeWithPatch(cdp, origUrl, base, makeLevelUpSnapshotPatch, undefined);
        await cdp.wait('#picker:not(.hidden) .pk-card', { timeoutMs: 15_000, label: '[原作] 升級選卡 #picker' });
        await cdp.wait(300);
        await snap('28-battle-levelup');
        if (process.env.QA_PK_DUMP) {
          console.log(`  [NG   ${profile.id}] pk cards: ` + JSON.stringify(await cdp.evaluate(() =>
            [...document.querySelectorAll('.pk-card')].map((card) => ({
              name: card.querySelector('.pk-name')?.textContent?.trim(),
              sub: card.querySelector('.pk-sub')?.textContent?.trim(),
              lines: [...card.querySelectorAll('.pk-lines > span')].map((l) => l.textContent?.trim()),
            })))));
        }
        console.log(`  [ORIG ${profile.id}] picker: ${JSON.stringify(await measurePicker(cdp))}`);
      });
    }

    // 29. 寶箱選卡（玩家中心寶箱＋500 Zeny，第 1 幀自動開啟 #picker）
    if (screens.has('29-battle-chest')) {
      await tryStep('29-battle-chest', async () => {
        const base = await ensureBaseSnap();
        await origResumeWithPatch(cdp, origUrl, base, makeChestSnapshotPatch, undefined);
        await cdp.wait('#picker:not(.hidden) .pk-card', { timeoutMs: 15_000, label: '[原作] 寶箱選卡 #picker' });
        await cdp.wait(300);
        await snap('29-battle-chest');
      });
    }

    // 30. 結算畫面（nextBoss=99 直接出現 #finish-btn，點擊進入 #gameover）
    if (screens.has('30-battle-summary')) {
      await tryStep('30-battle-summary', async () => {
        const base = await ensureBaseSnap();
        await origResumeWithPatch(cdp, origUrl, base, makeSummarySnapshotPatch, false);
        await cdp.wait('#finish-btn:not(.hidden)', { timeoutMs: 15_000, label: '[原作] 等待結束按鈕 #finish-btn' });
        await cdp.click('#finish-btn');
        await cdp.wait('#gameover:not(.hidden)', { timeoutMs: 15_000, label: '[原作] 等待結算視窗 #gameover' });
        await cdp.wait(300);
        await snap('30-battle-summary');
      });
    }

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

// ── 新版端：先切至 /characters（避免 /battle pagehide 覆寫快照）再直達 /battle ──

const NG_PAUSE_QUIT_SEL = 'pause-summary .pause-btns button:nth-of-type(3)';

async function ngImportSaveOnce(cdp, ngUrl, profile, savePath) {
  await cdp.goto(`${ngUrl}/`);
  await cdp.wait('#splash button.sp-submit:not([disabled])', { timeoutMs: 30_000, label: '[新版] 標題頁載入' });
  await cdp.click('#sp-lang .sp-lang-btn');
  await cdp.wait(`#sp-lang [data-lang="${profile.lang}"]`, { timeoutMs: 5000 });
  await cdp.click(`#sp-lang [data-lang="${profile.lang}"]`);
  await cdp.wait(200);

  await cdp.click('#splash button.sp-submit');
  await cdp.wait(async () => cdp.evaluate(() => location.pathname === '/characters'), { timeoutMs: 15_000 });
  await cdp.wait('#charselect #open-save-manager', { timeoutMs: 15_000 });
  await cdp.wait(200);
  await cdp.setFileInputFiles('app-save-transfer input[type="file"]', [savePath]);
  await cdp.wait('app-save-transfer .save-preview[open] [roWindowFooter] button:last-of-type', { timeoutMs: 10_000 });
  await cdp.click('app-save-transfer .save-preview[open] [roWindowFooter] button:last-of-type');
  await cdp.wait(
    async () =>
      cdp.evaluate(() => {
        const dlg = document.querySelector('app-save-transfer .save-preview[open]');
        if (!dlg) return true;
        return dlg.querySelectorAll('[roWindowFooter] button').length === 1;
      }),
    { timeoutMs: 10_000 },
  );
  if (await cdp.visible('app-save-transfer .save-preview[open] [roWindowFooter] button')) {
    await cdp.click('app-save-transfer .save-preview[open] [roWindowFooter] button');
    await cdp.wait('app-save-transfer .save-preview[open]', { hidden: true, timeoutMs: 8000 });
  }
  await cdp.wait('#slots button.slot:not(.empty)', { timeoutMs: 10_000 });
}

async function ngGotoSafePage(cdp, ngUrl) {
  // 先離戰切到 /characters，讓舊戰鬥頁的 pagehide 寫檔結束，避免覆蓋後續寫入的測試快照。
  await cdp.goto(`${ngUrl}/characters`);
  await cdp.wait('#charselect', { timeoutMs: 15_000, label: '[新版] 回到角色頁釋放舊戰鬥' });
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
  await ngGotoSafePage(cdp, ngUrl);
  await cdp.evaluate((key) => localStorage.removeItem(key), SNAP_KEY);
  await cdp.goto(`${ngUrl}/battle?characterId=${CHAR_ID}&stageId=prontera`);
  await ngWaitBattleReady(cdp);
}

async function ngResumeWithPatch(cdp, ngUrl, baseSnapJson, patchFn, extraArg) {
  await ngGotoSafePage(cdp, ngUrl);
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

async function captureAngularBattle(ngUrl, profile, savePath, screens) {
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
  // 26 的血量比例需要「最大生命」，快照沒有 stats，所以由 ensureBaseSnap 的實戰 HUD 讀回來。
  let baseMaxHp = null;
  const ensureBaseSnap = async () => {
    if (baseSnapJson) return baseSnapJson;
    await ngOpenFreshBattle(cdp, ngUrl);
    await cdp.wait(300);
    baseMaxHp = (await readHudHp(cdp, '[data-testid="hud-hp-text"]'))?.maxHp ?? null;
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
        await cdp.wait(250);
      }
    }
    return false;
  };

  try {
    await ngImportSaveOnce(cdp, ngUrl, profile, savePath);

    // 26. 戰鬥 HUD
    if (screens.has('26-battle-hud')) {
      await tryStep('26-battle-hud', async () => {
        if (process.env.QA_HP_RATIO) {
          const base = await ensureBaseSnap();
          const options = { ratio: Number(process.env.QA_HP_RATIO), maxHp: baseMaxHp };
          await ngResumeWithPatch(cdp, ngUrl, base, makeHudSnapshotPatch, options);
          await ngWaitBattleReady(cdp);
          await cdp.wait(700);
          console.log(`  [NG   ${profile.id}] hp 比例 ${options.ratio}（maxHp=${baseMaxHp}）: ${JSON.stringify(await readHudHp(cdp, '[data-testid="hud-hp-text"]'))}`);
        } else {
          await ngOpenFreshBattle(cdp, ngUrl);
          if (process.env.QA_HUD_PIXEL_SHOT) await cdp.pressKey('Escape');
          await cdp.wait(600);
        }
        await snap('26-battle-hud');
        if (process.env.QA_HUD_PIXEL_SHOT) {
          await cdp.pressKey('Escape');
          await cdp.wait(600);
          await cdp.evaluate(() => {
            const pause = document.querySelector('pause-summary');
            if (pause) pause.style.visibility = 'hidden';
            // 世界與小地圖都是即時 canvas（非 CSS），一起隱藏才能比較樣式。
            for (const canvas of document.querySelectorAll('canvas')) canvas.style.visibility = 'hidden';
            // 計時器與天氣是即時文字（暫停的毫秒差會讓兩次建置差 1 秒／換時段），比對樣式時固定成同一字串。
            const timer = document.getElementById('timer');
            if (timer) timer.textContent = '00:00';
            const weather = document.getElementById('weather');
            if (weather) weather.textContent = '早晨 · 晴朗';
          });
          await cdp.wait(300);
          await snap('pixel-hud');
          await cdp.pressKey('c');
          await cdp.wait('[data-testid="battle-stat-rows"]', { timeoutMs: 10_000 }).catch(() => {});
          await cdp.wait(400);
          await snap('pixel-hud-stats');
        }
        // QA：按 C 開啟角色資訊視窗後截圖（QA_STATS_SHOT=1）。
        if (process.env.QA_STATS_SHOT) {
          if (process.env.QA_STATS_CLICK) await cdp.click('[data-testid="hud-stats-button"]');
          else await cdp.pressKey('c');
          await cdp.wait('[data-testid="battle-stat-rows"]', { timeoutMs: 10_000 }).catch(() => {});
          await cdp.wait(400);
          await snap('26-battle-stats');
        }
        const px = await measureBattlePlayerPixelsSafe(
          cdp,
          async (hide) => {
            const ok = await cdp.evaluate((h) => {
              const qa = globalThis.__qaBattle;
              if (!qa) return false;
              qa.setPlayerVisible(!h);
              return true;
            }, hide);
            if (!ok) throw new Error('no-hook');
          },
        );
        console.log(`  [NG   ${profile.id}] battle player pixels: ${JSON.stringify(px)}`);
      });
    }

    // 27. 暫停畫面（同時保存基準暫停快照供 28～30 獨立使用）
    if (screens.has('27-battle-pause')) {
      await tryStep('27-battle-pause', async () => {
        if (!(await cdp.visible('[data-testid="battle-hud"]'))) {
          await ngOpenFreshBattle(cdp, ngUrl);
          await cdp.wait(400);
        }
        baseMaxHp = (await readHudHp(cdp, '[data-testid="hud-hp-text"]'))?.maxHp ?? baseMaxHp;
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
    }

    // 28. 升級選卡（pendingLevelUps=1，進場第 0 幀即開選卡）
    if (screens.has('28-battle-levelup')) {
      await tryStep('28-battle-levelup', async () => {
        const base = await ensureBaseSnap();
        await ngResumeWithPatch(cdp, ngUrl, base, makeLevelUpSnapshotPatch, undefined);
        await cdp.wait('level-up-picker .pk-card', { timeoutMs: 15_000, label: '[新版] 升級選卡' });
        await cdp.wait(300);
        // 升級選單有約 500 ms 的出現動畫，等動畫結束再拍。
        await cdp.wait(700);
        await snap('28-battle-levelup');
        // QA：用 Web Animations API 把出現動畫停在指定時間點，逐格截圖。
        if (process.env.QA_PICKER_FRAMES) {
          for (const ms of [0, 80, 160, 240, 400]) {
            await cdp.evaluate((time) => {
              for (const animation of document.getAnimations()) {
                animation.pause();
                animation.currentTime = time;
              }
            }, ms);
            await cdp.wait(80);
            await snap(`28-frame-${ms}`);
          }
          await cdp.evaluate(() => {
            for (const animation of document.getAnimations()) animation.play();
          });
        }
        console.log(`  [NG   ${profile.id}] picker: ${JSON.stringify(await measurePicker(cdp))}`);
      });
    }

    // 29. 寶箱選卡（玩家中心寶箱＋500 Zeny，第 1 幀自動開啟選卡）
    if (screens.has('29-battle-chest')) {
      await tryStep('29-battle-chest', async () => {
        const base = await ensureBaseSnap();
        await ngResumeWithPatch(cdp, ngUrl, base, makeChestSnapshotPatch, undefined);
        await cdp.wait('level-up-picker .pk-card', { timeoutMs: 15_000, label: '[新版] 寶箱選卡' });
        await cdp.wait(300);
        // 升級選單有約 500 ms 的出現動畫，等動畫結束再拍。
        await cdp.wait(700);
        await snap('29-battle-chest');
      });
    }

    // 30. 結算畫面（nextBoss=99 + lootUntil=time+0.35 自動進入結算）
    if (screens.has('30-battle-summary')) {
      await tryStep('30-battle-summary', async () => {
        const base = await ensureBaseSnap();
        await ngResumeWithPatch(cdp, ngUrl, base, makeSummarySnapshotPatch, true);
        await cdp.wait('pause-summary [data-testid="summary-loot"]', {
          timeoutMs: 20_000,
          label: '[新版] 結算視窗',
        });
        await cdp.wait(300);
        await snap('30-battle-summary');
      });
    }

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


/** 包裝：沒有 QA hook（一般建置）時回傳 null。 */
async function measureBattlePlayerPixelsSafe(cdp, hidePlayer, windowBox) {
  try {
    return await measureBattlePlayerPixels(cdp, hidePlayer, windowBox);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('no-hook')) return null;
    throw err;
  }
}

/**
 * 以「顯示／隱藏玩家精靈」兩張截圖差異量出玩家在戰鬥畫面上的實際外框（像素）。
 * 原作隱藏 Pixi 玩家 view；新版呼叫 instrumented 建置提供的 __qaBattle.setPlayerVisible。
 */
async function measureBattlePlayerPixels(cdp, hidePlayer, windowBox) {
  const win = windowBox ?? { x: 0, y: 0, w: 0, h: 0 };
  const withSprite = await capturePng(cdp);
  await hidePlayer(true);
  await cdp.wait(200);
  const withoutSprite = await capturePng(cdp);
  await hidePlayer(false);
  await cdp.wait(100);
  return cdp.evaluate(async (aB64, bB64, w0) => {
    const load = (b64) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('decode failed'));
      img.src = `data:image/png;base64,${b64}`;
    });
    const [a, b] = await Promise.all([load(aB64), load(bB64)]);
    const w = a.width, h = a.height;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(a, 0, 0);
    const da = ctx.getImageData(0, 0, w, h).data;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(b, 0, 0);
    const db = ctx.getImageData(0, 0, w, h).data;
    const x0 = w0.w > 0 ? Math.max(0, Math.floor(w0.x)) : 0;
    const x1 = w0.w > 0 ? Math.min(w, Math.ceil(w0.x + w0.w)) : w;
    const y0 = w0.w > 0 ? Math.max(0, Math.floor(w0.y)) : 0;
    const y1 = w0.w > 0 ? Math.min(h, Math.ceil(w0.y + w0.h)) : h;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, hit = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * w + x) * 4;
        const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
        if (d > 24) {
          hit++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (!hit) return { hit: 0 };
    return { hit, x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }, withSprite.toString('base64'), withoutSprite.toString('base64'), win);
}


/** 量測升級選單幾何（原作 `#picker` / 新版 `level-up-picker`）。 */
async function measurePicker(cdp) {
  if (process.env.QA_PK_EXTRA_LINES) {
    await cdp.evaluate((n) => {
      for (const list of document.querySelectorAll('.pk-lines')) {
        for (let i = 0; i < n; i++) {
          const li = document.createElement('li');
          li.textContent = 'Nv ' + (i + 2) + ': +2% daño de la skill (línea extra de prueba)';
          list.appendChild(li);
        }
      }
    }, Number(process.env.QA_PK_EXTRA_LINES));
    await cdp.wait(200);
  }
  return cdp.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom) }; };
    const cs = (el, p) => (el ? getComputedStyle(el)[p] : null);
    const inner = q('.pk-inner');
    return {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      ui: getComputedStyle(document.documentElement).getPropertyValue('--ui').trim(),
      inner: r(inner), innerZoom: cs(inner, 'zoom'), innerMaxH: cs(inner, 'maxHeight'), innerOverflowY: cs(inner, 'overflowY'),
      scrollH: inner ? inner.scrollHeight : null, clientH: inner ? inner.clientHeight : null,
      cards: r(q('#pk-cards')), cardsGap: cs(q('#pk-cards'), 'gap'), cardsPad: cs(q('#pk-cards'), 'padding'),
      slot: r(q('.pk-slot')), slotW: cs(q('.pk-slot'), 'width'),
      card: r(q('.pk-card')), cardMinH: cs(q('.pk-card'), 'minHeight'),
      title: r(q('#pk-title')), titleFs: cs(q('#pk-title'), 'fontSize'),
      hint: r(q('#pk-hint')),
      count: document.querySelectorAll('.pk-card').length,
    };
  });
}

async function run() {
  const { outDir, distDir, savePath, origUrl: cliOrigUrl, ngUrl: cliNgUrl, profiles, screens } = parseArgs(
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
        const origRes = await captureOriginalBattle(origUrl, profile, savePath, screens);
        const ngRes = await captureAngularBattle(ngUrl, profile, savePath, screens);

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
