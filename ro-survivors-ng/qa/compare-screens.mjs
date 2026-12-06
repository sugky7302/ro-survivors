#!/usr/bin/env node
/**
 * RO Survivors 原作與新版畫面並排比對工具。
 * - 原作透過 qa/serve-original.py 提供 ../ro-survivors-frontend-2026-12-02/。
 * - 新版透過 qa/serve.py 提供 QA_DIST（或 --dist）指定的建置目錄。
 * - 兩邊使用相同視窗大小（1280x800、390x844）、相同語系（es、zh-TW）、匯入同一份 ro-survivors-save v1 存檔。
 * - 依序拍攝相同畫面並合成左原作、右新版的 side-by-side PNG。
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
const DEFAULT_OUT_DIR = '/private/tmp/claude-501/s/255777120542/scratchpad/wave55';
const CHAR_ID = 'x07gn100mxawa510';
const CHAR_NAME = 'Legacy Marina';

const PROFILES = [
  { id: 'desktop-es', width: 1280, height: 800, mobile: false, lang: 'es' },
  { id: 'desktop-zh', width: 1280, height: 800, mobile: false, lang: 'zh-TW' },
  { id: 'mobile-es', width: 390, height: 844, mobile: true, lang: 'es' },
  { id: 'mobile-zh', width: 390, height: 844, mobile: true, lang: 'zh-TW' },
];

/** 原作 #lobby-prompt 在各語系對應各 NPC 的提示文字關鍵詞。 */
const ORIG_NPC_PROMPT = {
  captain: { es: 'capitán', 'zh-TW': '隊長' },
  smith: { es: 'herrero', 'zh-TW': '鐵匠' },
  jeweler: { es: 'joyero', 'zh-TW': '珠寶商' },
  vendor: { es: 'vendedor', 'zh-TW': '商人' },
  petkeeper: { es: 'cuidadora', 'zh-TW': '寵物管理員' },
  stylist: { es: 'estilista', 'zh-TW': '造型師' },
  chronicle: { es: 'cronista', 'zh-TW': '記錄者' },
  tower: { es: 'guardián', 'zh-TW': '守護者' },
  librarian: { es: 'bibliotecario', 'zh-TW': '圖書館員' },
};

const WIKI_CHAPTERS = [
  { id: 'start', shot: '22-wiki-start' },
  { id: 'stats', shot: '23-wiki-stats' },
  { id: 'gear', shot: '24-wiki-gear' },
  { id: 'stages', shot: '25-wiki-stages' },
];

function parseArgs(argv) {
  let outDir = process.env.QA_WAVE55_OUT ?? DEFAULT_OUT_DIR;
  let distDir = process.env.QA_DIST ?? path.join(NG_ROOT, 'dist/ro-survivors-ng/browser');
  let savePath = process.env.QA_SAVE ?? DEFAULT_SAVE_PATH;
  let origUrl = process.env.QA_ORIG_URL ?? '';
  let ngUrl = process.env.QA_NG_URL ?? '';
  let selectedProfiles = null;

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
        '用法：node qa/compare-screens.mjs [--dist <建置目錄>] [--out <輸出目錄>] [--profiles desktop-es,desktop-zh,mobile-es,mobile-zh]',
      );
      process.exit(0);
    }
  }

  const profiles = selectedProfiles
    ? PROFILES.filter((p) => selectedProfiles.has(p.id))
    : PROFILES;
  if (profiles.length === 0) {
    throw new Error('找不到指定的 profile，可用值：desktop-es, desktop-zh, mobile-es, mobile-zh');
  }
  return { outDir, distDir, savePath, origUrl, ngUrl, profiles };
}

/** 啟動本機 Python 靜態伺服器並解析 READY 網址。 */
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

/** 透過瀏覽器內建 Canvas 將左原作、右新版截圖合成為並排 PNG（零外部套件相依）。 */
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

/** 建立統一的暫停快照掉落（升級 + 寶箱）。 */
function makePickerSnapshotPatch(snap) {
  const px = snap.player.x;
  const py = snap.player.y;
  const expNeeded = Math.max(1, Math.ceil((snap.expNext ?? 5) - (snap.exp ?? 0)));
  snap.pickups = [
    { kind: 'gem', x: px, y: py, value: expNeeded },
    { kind: 'zeny', x: px + 10, y: py, value: 500 },
    { kind: 'chest', x: px + 105, y: py, value: 0 },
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

// ── 原作（Original）拍攝流程 ──────────────────────────────────────────────────

async function origNearNpc(cdp, npcId, lang) {
  const token = ORIG_NPC_PROMPT[npcId]?.[lang] ?? npcId;
  return cdp.evaluate((expected) => {
    const el = document.getElementById('lobby-prompt');
    if (!el || el.classList.contains('hidden')) return false;
    return (el.textContent || '').toLowerCase().includes(expected.toLowerCase());
  }, token);
}

async function origWalkToNpc(cdp, npcId, lang, steps) {
  if (await origNearNpc(cdp, npcId, lang)) return;
  for (const step of steps) {
    if (await origNearNpc(cdp, npcId, lang)) return;
    if (step.untilNpc) {
      await holdKeysUntil(
        cdp,
        step.keys,
        async () => (await origNearNpc(cdp, npcId, lang)) || (await origNearNpc(cdp, step.untilNpc, lang)),
        { timeoutMs: 14_000, label: `[原作] 經由 ${step.untilNpc} 前往 ${npcId}` },
      );
    } else if (step.durationMs) {
      const hit = await holdKeysUntil(cdp, step.keys, () => origNearNpc(cdp, npcId, lang), {
        timeoutMs: step.durationMs,
        label: `[原作] 接近 ${npcId}`,
      }).catch(() => false);
      if (hit) return;
    } else {
      await holdKeysUntil(cdp, step.keys, () => origNearNpc(cdp, npcId, lang), {
        timeoutMs: 14_000,
        label: `[原作] 走到 ${npcId}`,
      });
      return;
    }
  }
  await cdp.wait(() => origNearNpc(cdp, npcId, lang), {
    timeoutMs: 2500,
    label: `[原作] 等待 NPC 提示 ${npcId}`,
  });
}

/** 關閉原作進入廣場時自動彈出的線上頻道邀請等提示（保留「進行中的戰鬥」續戰彈窗，絕不點「放棄」刪除快照）。 */
async function origDismissPopups(cdp, { keepResume = false } = {}) {
  await cdp.wait(350);
  for (let i = 0; i < 4; i++) {
    const hasNpcDlg = await cdp.visible('#npc-dialog:not(.hidden)');
    if (hasNpcDlg) {
      if (keepResume) {
        const hasSnap = await cdp.evaluate((charId) => {
          return Boolean(localStorage.getItem(`ro-survivors.run.v1.${charId}`));
        }, CHAR_ID);
        if (hasSnap) {
          await cdp.evaluate(() => document.getElementById('npc-dialog')?.classList.add('hidden'));
          await cdp.wait(150);
          continue;
        }
      }
      // 第一顆為「Ahora no / 現在不要」等拒絕鈕，避免開啟線上頻道。
      await cdp.click('#npc-dialog:not(.hidden) #npc-options button:first-of-type');
      await cdp.wait('#npc-dialog:not(.hidden)', { hidden: true, timeoutMs: 5000 }).catch(() => {});
      await cdp.wait(250);
      continue;
    }
    const hasAccDlg = await cdp.visible('#account-popup:not(.hidden) #acc-decline');
    if (hasAccDlg) {
      await cdp.click('#account-popup:not(.hidden) #acc-decline');
      await cdp.wait('#account-popup:not(.hidden)', { hidden: true, timeoutMs: 5000 }).catch(() => {});
      await cdp.wait(250);
      continue;
    }
    break;
  }
}

/** 透過原作廣場實例的 NPC 互動回呼開啟視窗（與玩家靠近按下空白鍵完全相同）。 */
async function origOpenNpc(cdp, npcId, { keepResume = false } = {}) {
  await origDismissPopups(cdp, { keepResume });
  await cdp.wait(
    async () =>
      cdp.evaluate((id) => Boolean(globalThis.__qaLobby?.npcs?.some((n) => n.id === id)), npcId),
    { timeoutMs: 15_000, label: `[原作] 等待 NPC 載入 ${npcId}` },
  );
  const ok = await cdp.evaluate((id) => {
    const npc = globalThis.__qaLobby?.npcs?.find((n) => n.id === id);
    if (!npc) return false;
    npc.onTalk();
    return true;
  }, npcId);
  if (!ok) throw new Error(`[原作] 無法開啟 NPC：${npcId}`);
}

async function captureOriginal(origUrl, profile, savePath) {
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

  const safeStep = async (name, fn) => {
    try {
      await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push({ side: 'original', screen: name, message: msg });
      console.warn(`  [WARN ORIG ${profile.id}] ${name}: ${msg}`);
    }
  };

  try {
    // 1. 標題頁 + 設定語系
    await cdp.goto(`${origUrl}/`);
    await cdp.wait('#sp-play:not([disabled])', { timeoutMs: 30_000, label: '[原作] 標題頁載入' });
    await cdp.click('#sp-lang .sp-lang-btn');
    await cdp.wait(`#sp-lang [data-lang="${profile.lang}"]`, { timeoutMs: 5000 });
    await cdp.click(`#sp-lang [data-lang="${profile.lang}"]`);
    await cdp.wait(350);
    await snap('01-title');

    // 2. 公告（最新消息）
    await safeStep('02-news', async () => {
      await cdp.click('#news-btn');
      await cdp.wait('#news-popup:not(.hidden)', { timeoutMs: 10_000 });
      await cdp.wait(400);
      await snap('02-news');
      await cdp.click('#news-close');
      await cdp.wait('#news-popup:not(.hidden)', { hidden: true, timeoutMs: 8000 });
    });

    // 進入角色列表並匯入共同存檔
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
          const btns = dlg.querySelectorAll('#npc-options button');
          return btns.length === 1;
        }),
      { timeoutMs: 10_000 },
    );
    if (await cdp.visible('#npc-dialog:not(.hidden) #npc-options button')) {
      await cdp.click('#npc-dialog:not(.hidden) #npc-options button');
      await cdp.wait('#npc-dialog:not(.hidden)', { hidden: true, timeoutMs: 8000 });
    }
    await cdp.wait('#slots .slot:not(.empty)', { timeoutMs: 10_000 });
    await cdp.wait(400);

    // 3. 角色列表
    await snap('03-characters');

    // 4. 設定
    await safeStep('04-options', async () => {
      await cdp.click('#btn-options');
      await cdp.wait('#options:not(.hidden)', { timeoutMs: 10_000 });
      await cdp.wait(250);
      await snap('04-options');
      await cdp.click('#opt-close');
      await cdp.wait('#options:not(.hidden)', { hidden: true, timeoutMs: 8000 });
    });

    // 5. 建角
    await safeStep('05-charcreate', async () => {
      await cdp.click('#slots .slot.empty');
      await cdp.wait('#btn-create:not([disabled])', { timeoutMs: 8000 });
      await cdp.click('#btn-create');
      await cdp.wait('#charcreate:not(.hidden)', { timeoutMs: 10_000 });
      await cdp.wait(400);
      await snap('05-charcreate');
      await cdp.click('#cc-cancel');
      await cdp.wait('#charcreate:not(.hidden)', { hidden: true, timeoutMs: 8000 });
    });

    // 進入廣場
    await cdp.click('#slots .slot:not(.empty)');
    await cdp.wait('#btn-play:not([disabled])', { timeoutMs: 10_000 });
    await cdp.wait(150);
    await cdp.click('#btn-play');
    await cdp.wait('#lobby-ui:not(.hidden)', { timeoutMs: 25_000 });
    await cdp.wait('#lobby-prompt:not(.hidden)', { timeoutMs: 15_000 });
    await origDismissPopups(cdp);
    await cdp.wait(450);

    // 6. 廣場
    await snap('06-plaza');

    // 7~13. 角色面板各分頁
    await safeStep('07-charpanel', async () => {
      await cdp.click('#lobby-char');
      await cdp.wait('#charpanel:not(.hidden)', { timeoutMs: 10_000 });
      await cdp.wait(350);
      await snap('07-charpanel-equip');

      const tabs = [
        ['inv', '08-charpanel-inv'],
        ['cards', '09-charpanel-cards'],
        ['pets', '10-charpanel-pets'],
        ['cos', '11-charpanel-cos'],
        ['stats', '12-charpanel-stats'],
        ['talents', '13-charpanel-talents'],
      ];
      for (const [tabId, shotName] of tabs) {
        await cdp.click(`#charpanel .tabs .tab-btn[data-tab="${tabId}"]`);
        await cdp.wait(300);
        await snap(shotName);
      }
      await cdp.click('#cp-back');
      await cdp.wait('#charpanel:not(.hidden)', { hidden: true, timeoutMs: 8000 });
    });

    // 14. 遠征隊長（選關）
    await safeStep('14-npc-stages', async () => {
      await origOpenNpc(cdp, 'captain');
      await cdp.wait('#stages:not(.hidden)', { timeoutMs: 10_000 });
      await cdp.wait(300);
      await snap('14-npc-stages');
      await cdp.click('#stg-close');
      await cdp.wait('#stages:not(.hidden)', { hidden: true, timeoutMs: 8000 });
    });

    // 15~21. 廣場其餘 NPC
    const npcs = [
      { npcId: 'smith', shot: '15-npc-smith', panel: '#smith:not(.hidden)', close: '#smith-close' },
      { npcId: 'jeweler', shot: '16-npc-jeweler', panel: '#jeweler:not(.hidden)', close: '#jw-close' },
      { npcId: 'vendor', shot: '17-npc-shop', panel: '#shop:not(.hidden)', close: '#shop-close' },
      { npcId: 'petkeeper', shot: '18-npc-petkeeper', panel: '#petkeeper:not(.hidden)', close: '#pk-close' },
      { npcId: 'stylist', shot: '19-npc-stylist', panel: '#stylist:not(.hidden)', close: '#st-close' },
      { npcId: 'chronicle', shot: '20-npc-chronicle', panel: '#chronicle:not(.hidden)', close: '#chr-close' },
      { npcId: 'tower', shot: '21-npc-tower', panel: '#towerkeeper:not(.hidden)', close: '#tk-close' },
    ];

    for (const item of npcs) {
      await safeStep(item.shot, async () => {
        await origOpenNpc(cdp, item.npcId);
        await cdp.wait(item.panel, { timeoutMs: 10_000 });
        await cdp.wait(300);
        await snap(item.shot);
        await cdp.click(item.close);
        await cdp.wait(item.panel, { hidden: true, timeoutMs: 8000 });
      });
    }

    // 22~25. 圖書館員（百科各章）
    await safeStep('22-wiki', async () => {
      await origOpenNpc(cdp, 'librarian');
      await cdp.wait('#wiki:not(.hidden)', { timeoutMs: 10_000 });
      for (const ch of WIKI_CHAPTERS) {
        await cdp.click(`#wk-nav [data-sec="${ch.id}"]`);
        await cdp.wait(250);
        await snap(ch.shot);
      }
      await cdp.click('#wk-close');
      await cdp.wait('#wiki:not(.hidden)', { hidden: true, timeoutMs: 8000 });
    });

    // 26~30. 戰鬥流程：HUD、暫停、升級選卡、寶箱選卡、結算
    await safeStep('26-battle', async () => {
      await origOpenNpc(cdp, 'captain');
      await cdp.wait('#stages:not(.hidden) #stg-go:not([disabled])', { timeoutMs: 10_000 });
      await cdp.click('#stg-go');
      // 原作點擊「出發」後會先開啟難度確認視窗（#npc-dialog），按主按鈕「前往戰場」才進入戰鬥。
      await cdp.wait('#npc-dialog:not(.hidden) #npc-options button.primary', { timeoutMs: 10_000 });
      await cdp.click('#npc-dialog:not(.hidden) #npc-options button.primary');
      await cdp.wait('#hud:not(.hidden)', { timeoutMs: 25_000 });
      await cdp.wait(900);
      await snap('26-battle-hud');

      // 暫停畫面（派發原作 `ro-pause` 事件，避免 headless 焦點影響 Escape）
      await cdp.evaluate(() => window.dispatchEvent(new Event('ro-pause')));
      await cdp.wait('#pause:not(.hidden)', { timeoutMs: 10_000 });
      await cdp.wait(250);
      await snap('27-battle-pause');

      // 儲存並返回廣場以安排升級與寶箱掉落（保留快照，不點放棄）
      await cdp.click('#btn-quit');
      await cdp.wait('#lobby-ui:not(.hidden)', { timeoutMs: 20_000 });
      await origDismissPopups(cdp, { keepResume: true });

      const snapKey = `ro-survivors.run.v1.${CHAR_ID}`;
      await cdp.evaluate(
        (key, patchFnSrc) => {
          const raw = localStorage.getItem(key);
          if (!raw) throw new Error('原作暫停快照不存在');
          const patch = new Function(`return (${patchFnSrc})`)();
          const updated = patch(JSON.parse(raw));
          localStorage.setItem(key, JSON.stringify(updated));
        },
        snapKey,
        makePickerSnapshotPatch.toString(),
      );

      // 續戰 → 升級選卡 → 寶箱選卡
      await origOpenNpc(cdp, 'captain', { keepResume: true });
      await cdp.wait('#stages:not(.hidden) #stg-go', { timeoutMs: 10_000 });
      await cdp.click('#stg-go');
      await cdp.wait('#npc-dialog:not(.hidden) #npc-options button.primary', { timeoutMs: 10_000 });
      await cdp.click('#npc-dialog:not(.hidden) #npc-options button.primary');

      await cdp.wait('#picker:not(.hidden) .pk-card', { timeoutMs: 20_000 });
      await cdp.wait(350);
      await snap('28-battle-levelup');
      await cdp.click('#picker .pk-card', { index: 0 });
      await cdp.wait('#picker:not(.hidden)', { hidden: true, timeoutMs: 10_000 });

      await holdKeysUntil(cdp, ['KeyD'], () => cdp.visible('#picker:not(.hidden) .pk-card'), {
        timeoutMs: 12_000,
        label: '[原作] 開寶箱選卡',
      });
      await cdp.wait(350);
      await snap('29-battle-chest');
      await cdp.click('#picker .pk-card', { index: 0 });
      await cdp.wait('#picker:not(.hidden)', { hidden: true, timeoutMs: 10_000 });

      // 再暫停一次，將快照改為統一戰利品與 DPS 的勝利結算
      await cdp.evaluate(() => window.dispatchEvent(new Event('ro-pause')));
      await cdp.wait('#pause:not(.hidden) #btn-quit', { timeoutMs: 10_000 });
      await cdp.click('#btn-quit');
      await cdp.wait('#lobby-ui:not(.hidden)', { timeoutMs: 20_000 });
      await origDismissPopups(cdp, { keepResume: true });

      await cdp.evaluate(
        (key, patchFnSrc) => {
          const raw = localStorage.getItem(key);
          if (!raw) throw new Error('原作第二次暫停快照不存在');
          const patch = new Function(`return (${patchFnSrc})`)();
          const updated = patch(JSON.parse(raw), false);
          localStorage.setItem(key, JSON.stringify(updated));
        },
        snapKey,
        makeSummarySnapshotPatch.toString(),
      );

      await origOpenNpc(cdp, 'captain', { keepResume: true });
      await cdp.wait('#stages:not(.hidden) #stg-go', { timeoutMs: 10_000 });
      await cdp.click('#stg-go');
      await cdp.wait('#npc-dialog:not(.hidden) #npc-options button.primary', { timeoutMs: 10_000 });
      await cdp.click('#npc-dialog:not(.hidden) #npc-options button.primary');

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
  } finally {
    await cdp.close();
  }
}

// ── 新版（Angular）拍攝流程 ───────────────────────────────────────────────────

async function ngWalkToNpc(cdp, npcId, steps) {
  const promptSel = `plaza-hud button[data-npc="${npcId}"]`;
  if (await cdp.visible(promptSel)) return;
  for (const step of steps) {
    if (await cdp.visible(promptSel)) return;
    if (step.untilNpc) {
      const wpSel = `plaza-hud button[data-npc="${step.untilNpc}"]`;
      await holdKeysUntil(
        cdp,
        step.keys,
        async () => (await cdp.visible(promptSel)) || (await cdp.visible(wpSel)),
        { timeoutMs: 14_000, label: `[新版] 經由 ${step.untilNpc} 前往 ${npcId}` },
      );
    } else if (step.durationMs) {
      const hit = await holdKeysUntil(cdp, step.keys, () => cdp.visible(promptSel), {
        timeoutMs: step.durationMs,
        label: `[新版] 接近 ${npcId}`,
      }).catch(() => false);
      if (hit) return;
    } else {
      await holdKeysUntil(cdp, step.keys, () => cdp.visible(promptSel), {
        timeoutMs: 14_000,
        label: `[新版] 走到 ${npcId}`,
      });
      return;
    }
  }
  await cdp.wait(promptSel, { timeoutMs: 2500, label: `[新版] 等待 NPC 提示 ${npcId}` });
}

async function ngResetPlazaSpawn(cdp) {
  await cdp.click('#lobby-switch');
  await cdp.wait(async () => cdp.evaluate(() => location.pathname === '/characters'), { timeoutMs: 15_000 });
  await cdp.wait('#charselect #slots button.slot:not(.empty)', { timeoutMs: 15_000 });
  await cdp.wait(250);
  await cdp.click('#slots button.slot:not(.empty)');
  await cdp.wait('#charselect #btn-play:not([disabled])', { timeoutMs: 10_000 });
  await cdp.wait(150);
  await cdp.click('#btn-play');
  await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 20_000 });
  await cdp.wait('#lobby-place b', { timeoutMs: 20_000 });
  await cdp.wait('plaza-hud button[data-npc="captain"]', { timeoutMs: 10_000 });
  await cdp.wait(300);
}

async function captureAngular(ngUrl, profile, savePath) {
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

  const safeStep = async (name, fn) => {
    try {
      await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push({ side: 'angular', screen: name, message: msg });
      console.warn(`  [WARN NG ${profile.id}] ${name}: ${msg}`);
    }
  };

  try {
    // 1. 標題頁 + 設定語系
    await cdp.goto(`${ngUrl}/`);
    await cdp.wait('#splash button.sp-submit:not([disabled])', {
      timeoutMs: 30_000,
      label: '[新版] 標題頁載入',
    });
    await cdp.click('#sp-lang .sp-lang-btn');
    await cdp.wait(`#sp-lang [data-lang="${profile.lang}"]`, { timeoutMs: 5000 });
    await cdp.click(`#sp-lang [data-lang="${profile.lang}"]`);
    await cdp.wait(400);
    await snap('01-title');

    // 2. 公告（最新消息）
    await safeStep('02-news', async () => {
      await cdp.click('app-changelog button.sp-news-btn');
      await cdp.wait('app-changelog dialog[open] .news-body h2', { timeoutMs: 10_000 });
      await cdp.wait(350);
      await snap('02-news');
      await cdp.click('app-changelog dialog[open] [roWindowFooter] button');
      await cdp.wait('app-changelog dialog[open]', { hidden: true, timeoutMs: 8000 });
    });

    // 進入角色列表並匯入共同存檔
    await cdp.click('#splash button.sp-submit');
    await cdp.wait(async () => cdp.evaluate(() => location.pathname === '/characters'), { timeoutMs: 15_000 });
    await cdp.wait('#charselect #save-transfer-actions', { timeoutMs: 15_000 });
    await cdp.wait(300);
    await cdp.setFileInputFiles('app-save-transfer input[type="file"]', [savePath]);
    await cdp.wait('app-save-transfer dialog[open] [roWindowFooter] button:last-of-type', {
      timeoutMs: 10_000,
    });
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
    await cdp.wait(400);

    // 3. 角色列表
    await snap('03-characters');

    // 4. 設定
    await safeStep('04-options', async () => {
      await cdp.click('#charselect .roster-actions button:nth-of-type(5)');
      await cdp.wait('app-options dialog[open]', { timeoutMs: 10_000 });
      await cdp.wait(250);
      await snap('04-options');
      await cdp.click('app-options dialog[open] [roWindowFooter] button');
      await cdp.wait('app-options dialog[open]', { hidden: true, timeoutMs: 8000 });
    });

    // 5. 建角
    await safeStep('05-charcreate', async () => {
      await cdp.click('#slots button.slot.empty');
      await cdp.wait('#charselect .roster-actions .spacer + button:not([disabled])', { timeoutMs: 8000 });
      await cdp.click('#charselect .roster-actions .spacer + button');
      await cdp.wait('app-character-create dialog[open]', { timeoutMs: 10_000 });
      await cdp.wait(400);
      await snap('05-charcreate');
      await cdp.click('app-character-create [roWindowFooter] .spacer + button');
      await cdp.wait('app-character-create dialog[open]', { hidden: true, timeoutMs: 8000 });
    });

    // 進入廣場
    await cdp.click('#slots button.slot:not(.empty)');
    await cdp.wait('#btn-play:not([disabled])', { timeoutMs: 10_000 });
    await cdp.wait(150);
    await cdp.click('#btn-play');
    await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 20_000 });
    await cdp.wait('#lobby-place b', { timeoutMs: 20_000 });
    await cdp.wait('plaza-hud button[data-npc="captain"]', { timeoutMs: 10_000 });
    await cdp.wait(500);

    // 6. 廣場
    await snap('06-plaza');

    // 7~13. 角色面板各分頁
    await safeStep('07-charpanel', async () => {
      await cdp.click('#lobby-char');
      await cdp.wait('dialog.town-dialog[open] ro-character-panel', { timeoutMs: 10_000 });
      await cdp.wait(350);
      await snap('07-charpanel-equip');

      const tabShots = [
        [1, '08-charpanel-inv'],
        [2, '09-charpanel-cards'],
        [3, '10-charpanel-pets'],
        [4, '11-charpanel-cos'],
        [5, '12-charpanel-stats'],
        [6, '13-charpanel-talents'],
      ];
      for (const [idx, shotName] of tabShots) {
        await cdp.click('ro-character-panel ro-tabs button', { index: idx });
        await cdp.wait(300);
        await snap(shotName);
      }
      await cdp.click('ro-character-panel .ro-window-close');
      await cdp.wait('dialog.town-dialog[open]', { hidden: true, timeoutMs: 8000 });
    });

    // 14. 遠征隊長（選關）
    await safeStep('14-npc-stages', async () => {
      await ngWalkToNpc(cdp, 'captain', []);
      await cdp.click('plaza-hud button[data-npc="captain"]');
      await cdp.wait('dialog.town-dialog[open] ro-stage-select-dialog', { timeoutMs: 10_000 });
      await cdp.wait(300);
      await snap('14-npc-stages');
      await cdp.click('ro-stage-select-dialog .ro-window-close');
      await cdp.wait('dialog.town-dialog[open]', { hidden: true, timeoutMs: 8000 });
    });

    // 15~21. 廣場其餘 NPC
    const npcs = [
      {
        npcId: 'smith',
        shot: '15-npc-smith',
        reset: false,
        steps: [{ keys: ['ArrowRight'] }],
        panel: 'dialog.town-dialog[open] ro-blacksmith-dialog',
        close: 'ro-blacksmith-dialog .ro-window-close',
      },
      {
        npcId: 'jeweler',
        shot: '16-npc-jeweler',
        reset: true,
        steps: [{ keys: ['ArrowRight'], durationMs: 1050 }, { keys: ['ArrowRight', 'ArrowDown'] }],
        panel: 'dialog.town-dialog[open] ro-jeweler-dialog',
        close: 'ro-jeweler-dialog .ro-window-close',
      },
      {
        npcId: 'vendor',
        shot: '17-npc-shop',
        reset: true,
        steps: [{ keys: ['ArrowRight'], durationMs: 650 }, { keys: ['ArrowRight', 'ArrowDown'] }],
        panel: 'ro-npc-shop dialog[open]',
        close: 'ro-npc-shop [roWindowFooter] .spacer + button',
      },
      {
        npcId: 'petkeeper',
        shot: '18-npc-petkeeper',
        reset: true,
        steps: [{ keys: ['ArrowLeft'] }],
        panel: 'ro-petkeeper dialog[open]',
        close: 'ro-petkeeper [roWindowFooter] button',
      },
      {
        npcId: 'stylist',
        shot: '19-npc-stylist',
        reset: true,
        steps: [{ keys: ['ArrowLeft', 'ArrowDown'] }],
        panel: 'ro-cosmetics dialog[open]',
        close: 'ro-cosmetics [roWindowFooter] button',
      },
      {
        npcId: 'chronicle',
        shot: '20-npc-chronicle',
        reset: true,
        steps: [{ keys: ['ArrowLeft'] }],
        panel: 'ro-achievements dialog[open]',
        close: 'ro-achievements [roWindowFooter] button',
      },
      {
        npcId: 'tower',
        shot: '21-npc-tower',
        reset: true,
        steps: [{ keys: ['ArrowLeft'] }],
        panel: 'dialog.town-dialog[open] towerkeeper',
        close: 'towerkeeper .ro-window-close',
      },
    ];

    for (const item of npcs) {
      await safeStep(item.shot, async () => {
        if (item.reset) await ngResetPlazaSpawn(cdp);
        await ngWalkToNpc(cdp, item.npcId, item.steps);
        await cdp.click(`plaza-hud button[data-npc="${item.npcId}"]`);
        await cdp.wait(item.panel, { timeoutMs: 10_000 });
        await cdp.wait(300);
        await snap(item.shot);
        await cdp.click(item.close);
        await cdp.wait(item.panel, { hidden: true, timeoutMs: 8000 });
      });
    }

    // 22~25. 圖書館員（百科各章）
    await safeStep('22-wiki', async () => {
      await ngResetPlazaSpawn(cdp);
      await ngWalkToNpc(cdp, 'librarian', [
        { keys: ['ArrowLeft'], untilNpc: 'petkeeper' },
        { keys: ['ArrowDown'] },
      ]);
      await cdp.click('plaza-hud button[data-npc="librarian"]');
      await cdp.wait('dialog.town-dialog[open] ro-wiki-dialog', { timeoutMs: 10_000 });
      for (const ch of WIKI_CHAPTERS) {
        await cdp.click(`ro-wiki-dialog [data-section="${ch.id}"]`);
        await cdp.wait(250);
        await snap(ch.shot);
      }
      await cdp.click('ro-wiki-dialog .ro-window-close');
      await cdp.wait('dialog.town-dialog[open]', { hidden: true, timeoutMs: 8000 });
    });

    // 26~30. 戰鬥流程：HUD、暫停、升級選卡、寶箱選卡、結算
    await safeStep('26-battle', async () => {
      await ngResetPlazaSpawn(cdp);
      await cdp.click('plaza-hud button[data-npc="captain"]');
      await cdp.wait('ro-stage-select-dialog button[data-action="depart"]', { timeoutMs: 10_000 });
      await cdp.click('ro-stage-select-dialog button[data-action="depart"]');
      await cdp.wait(
        async () =>
          cdp.evaluate(
            (name) => document.querySelector('[data-testid="hud-name"]')?.textContent?.trim() === name,
            CHAR_NAME,
          ),
        { timeoutMs: 25_000 },
      );
      await cdp.wait(600);
      await snap('26-battle-hud');

      // 暫停畫面
      await cdp.pressKey('Escape');
      const pauseQuitSel = 'pause-summary .pause-btns button:nth-of-type(3), pause-summary .panel button:nth-of-type(3)';
      await cdp.wait(pauseQuitSel, { timeoutMs: 10_000 });
      await cdp.wait(250);
      await snap('27-battle-pause');

      // 儲存並返回廣場以安排升級與寶箱掉落
      await cdp.click(pauseQuitSel);
      await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 20_000 });
      await cdp.wait('plaza-hud button[data-npc="captain"]', { timeoutMs: 15_000 });

      const snapKey = `ro-survivors.run.v1.${CHAR_ID}`;
      await cdp.evaluate(
        (key, patchFnSrc) => {
          const raw = localStorage.getItem(key);
          if (!raw) throw new Error('新版暫停快照不存在');
          const patch = new Function(`return (${patchFnSrc})`)();
          const updated = patch(JSON.parse(raw));
          localStorage.setItem(key, JSON.stringify(updated));
        },
        snapKey,
        makePickerSnapshotPatch.toString(),
      );

      // 續戰 → 升級選卡 → 寶箱選卡
      await cdp.click('plaza-hud button[data-npc="captain"]');
      await cdp.wait('ro-stage-select-dialog button[data-action="depart"]', { timeoutMs: 10_000 });
      await cdp.click('ro-stage-select-dialog button[data-action="depart"]');
      await cdp.wait('dialog.town-dialog[open] .resume-actions button:first-of-type', { timeoutMs: 10_000 });
      await cdp.click('dialog.town-dialog[open] .resume-actions button:first-of-type');

      await cdp.wait('level-up-picker .pk-card', { timeoutMs: 20_000 });
      await cdp.wait(300);
      await snap('28-battle-levelup');
      await cdp.click('level-up-picker .pk-card', { index: 0 });
      await cdp.wait('level-up-picker .pk-card', { hidden: true, timeoutMs: 10_000 });

      await holdKeysUntil(cdp, ['KeyD'], () => cdp.visible('level-up-picker .pk-card'), {
        timeoutMs: 12_000,
        label: '[新版] 開寶箱選卡',
      });
      await cdp.wait(300);
      await snap('29-battle-chest');
      await cdp.click('level-up-picker .pk-card', { index: 0 });
      await cdp.wait('level-up-picker .pk-card', { hidden: true, timeoutMs: 10_000 });

      // 再暫停一次，寫入統一戰利品與 DPS 的勝利結算快照
      await cdp.pressKey('Escape');
      await cdp.wait(pauseQuitSel, { timeoutMs: 10_000 });
      await cdp.click(pauseQuitSel);
      await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 20_000 });
      await cdp.wait('plaza-hud button[data-npc="captain"]', { timeoutMs: 15_000 });

      await cdp.evaluate(
        (key, patchFnSrc) => {
          const raw = localStorage.getItem(key);
          if (!raw) throw new Error('新版第二次暫停快照不存在');
          const patch = new Function(`return (${patchFnSrc})`)();
          const updated = patch(JSON.parse(raw), true);
          localStorage.setItem(key, JSON.stringify(updated));
        },
        snapKey,
        makeSummarySnapshotPatch.toString(),
      );

      await cdp.click('plaza-hud button[data-npc="captain"]');
      await cdp.wait('ro-stage-select-dialog button[data-action="depart"]', { timeoutMs: 10_000 });
      await cdp.click('ro-stage-select-dialog button[data-action="depart"]');
      await cdp.wait('dialog.town-dialog[open] .resume-actions button:first-of-type', { timeoutMs: 10_000 });
      await cdp.click('dialog.town-dialog[open] .resume-actions button:first-of-type');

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
        const origRes = await captureOriginal(origUrl, profile, savePath);
        const ngRes = await captureAngular(ngUrl, profile, savePath);

        const profileDir = path.join(outDir, profile.id);
        // 每次執行先清空該設定的輸出資料夾，避免殘留前幾輪的 -ng-only / -orig-only 舊檔。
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
            const outFile = path.join(profileDir, `${screen}.png`);
            fs.writeFileSync(outFile, combined);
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
          `完成 ${profile.id}：成功並排 ${paired.length} 張，缺漏 ${missing.length} 張，新版錯誤 ${ngRes.consoleErrors.length}，新版對外請求 ${ngRes.blockedRequests.length}`,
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
      console.log('=== 全部畫面並排拍攝完成（0 缺漏，0 新版對外請求）===');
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
