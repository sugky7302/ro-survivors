/**
 * 以 Node 內建 WebSocket 與 Chrome DevTools Protocol 控制 headless Chrome（無外部套件相依）。
 * 支援：暫時設定檔啟動、封鎖並記錄非本機請求、收集 console errors、
 * click / visible / check / wait / evaluate / screenshot / 檔案下載與鍵盤操作。
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_TIMEOUT_MS = 15_000;

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const KEY_CODES = {
  Escape: { key: 'Escape', keyCode: 27 },
  Enter: { key: 'Enter', keyCode: 13 },
  Space: { key: ' ', keyCode: 32 },
  Tab: { key: 'Tab', keyCode: 9 },
  ArrowUp: { key: 'ArrowUp', keyCode: 38 },
  ArrowDown: { key: 'ArrowDown', keyCode: 40 },
  ArrowLeft: { key: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { key: 'ArrowRight', keyCode: 39 },
  KeyW: { key: 'w', keyCode: 87 },
  KeyA: { key: 'a', keyCode: 65 },
  KeyS: { key: 's', keyCode: 83 },
  KeyD: { key: 'd', keyCode: 68 },
  KeyQ: { key: 'q', keyCode: 81 },
  KeyE: { key: 'e', keyCode: 69 },
  KeyK: { key: 'k', keyCode: 75 },
  KeyB: { key: 'b', keyCode: 66 },
  Digit1: { key: '1', keyCode: 49 },
  Digit2: { key: '2', keyCode: 50 },
  Digit3: { key: '3', keyCode: 51 },
};

/** 尋找系統上的 Chrome 執行檔。 */
export function findChromeBinary() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    '找不到 Chrome 執行檔。請安裝 Google Chrome，或設定環境變數 CHROME_BIN 指向執行檔路徑。',
  );
}

/** 判斷 URL 是否允許放行（僅放行 127.0.0.1 與非網路內建 scheme）。 */
export function isAllowedRequestUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol === 'about:' || parsed.protocol === 'data:' || parsed.protocol === 'blob:') {
    return true;
  }
  if (
    parsed.protocol === 'http:' ||
    parsed.protocol === 'https:' ||
    parsed.protocol === 'ws:' ||
    parsed.protocol === 'wss:'
  ) {
    return parsed.hostname === '127.0.0.1';
  }
  return false;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatRemoteArg(arg) {
  if (!arg) return '';
  if (Object.hasOwn(arg, 'value')) {
    return typeof arg.value === 'string' ? arg.value : JSON.stringify(arg.value);
  }
  if (arg.description) return arg.description;
  if (arg.unserializableValue) return arg.unserializableValue;
  return arg.type ?? '';
}

/** 透過單一瀏覽器 WebSocket 通道與 CDP 溝通。 */
class CdpConnection {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id !== undefined) {
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (msg.error) {
          entry.reject(new Error(`CDP ${entry.method} 失敗：${msg.error.message} (${msg.error.code})`));
        } else {
          entry.resolve(msg.result ?? {});
        }
        return;
      }
      if (msg.method) {
        const set = this.listeners.get(msg.method);
        if (set) {
          for (const handler of [...set]) {
            handler(msg.params ?? {}, msg.sessionId);
          }
        }
      }
    });

    ws.addEventListener('close', () => {
      this.closed = true;
      for (const [, entry] of this.pending) {
        entry.reject(new Error(`CDP 連線已關閉（等待 ${entry.method} 回應時中斷）`));
      }
      this.pending.clear();
    });
  }

  send(method, params = {}, sessionId = undefined) {
    if (this.closed) {
      return Promise.reject(new Error(`CDP 連線已關閉，無法呼叫 ${method}`));
    }
    const id = this.nextId++;
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify(payload));
    });
  }

  on(method, handler) {
    let set = this.listeners.get(method);
    if (!set) {
      set = new Set();
      this.listeners.set(method, set);
    }
    set.add(handler);
    return () => set.delete(handler);
  }

  close() {
    if (!this.closed) {
      this.closed = true;
      try {
        this.ws.close();
      } catch {
        // 忽略關閉時的例外。
      }
    }
  }
}

/** 啟動隔離的 headless Chrome。預設使用 SwiftShader，發布測試可指定本機 PWA 連接埠。 */
export async function launchChrome(options = {}) {
  const {
    width = 1280,
    height = 800,
    mobile = false,
    metal = false,
    releasePort,
    chromePath = findChromeBinary(),
    downloadDir: customDownloadDir,
    extraArgs = [],
    startupTimeoutMs = 20_000,
  } = options;

  if (typeof globalThis.WebSocket !== 'function') {
    throw new Error('目前 Node 版本未提供內建 WebSocket，請使用 Node 22 以上版本。');
  }

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ro-survivors-qa-profile-'));
  const ownsDownloadDir = !customDownloadDir;
  const downloadDir =
    customDownloadDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'ro-survivors-qa-downloads-'));
  fs.mkdirSync(downloadDir, { recursive: true });

  const args = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-default-apps',
    '--disable-extensions',
    '--metrics-recording-only',
    '--mute-audio',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-gl=angle',
    ...(metal ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    '--ignore-gpu-blocklist',
    `--window-size=${width},${height}`,
    ...(releasePort ? ['--host-resolver-rules=MAP release.localhost 127.0.0.1', '--no-proxy-server'] : []),
    ...extraArgs,
    'about:blank',
  ];

  const proc = spawn(chromePath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const stderrLines = [];

  const wsUrl = await new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(
        new Error(
          `啟動 headless Chrome 逾時（${startupTimeoutMs}ms）。stderr：\n${stderrLines.slice(-20).join('\n')}`,
        ),
      );
    }, startupTimeoutMs);

    const onChunk = (chunk) => {
      const text = chunk.toString('utf8');
      for (const line of text.split(/\r?\n/)) {
        if (!line) continue;
        stderrLines.push(line);
        const match = line.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[^\s]+)/);
        if (match && !settled) {
          settled = true;
          clearTimeout(timer);
          resolve(match[1]);
        }
      }
    };

    proc.stderr.on('data', onChunk);
    proc.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`無法執行 Chrome（${chromePath}）：${err.message}`));
    });
    proc.on('exit', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(
        new Error(
          `Chrome 在連線前結束（code=${code}, signal=${signal}）。stderr：\n${stderrLines.slice(-20).join('\n')}`,
        ),
      );
    });
  });

  const cleanupFailedLaunch = () => {
    try {
      if (proc.exitCode === null && !proc.killed) proc.kill('SIGKILL');
    } catch {
      // 忽略清理時的例外。
    }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch (rmErr) {
      console.warn(`[WARN] 無法完整刪除暫存設定檔 ${userDataDir}：${rmErr?.message ?? rmErr}`);
    }
    if (ownsDownloadDir) {
      try {
        fs.rmSync(downloadDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      } catch (rmErr) {
        console.warn(`[WARN] 無法完整刪除暫存下載目錄 ${downloadDir}：${rmErr?.message ?? rmErr}`);
      }
    }
  };

  let ws;
  try {
    ws = await new Promise((resolve, reject) => {
      const socket = new globalThis.WebSocket(wsUrl);
      const onOpen = () => {
        socket.removeEventListener('error', onError);
        resolve(socket);
      };
      const onError = (err) => {
        socket.removeEventListener('open', onOpen);
        const detail = err?.error?.message ?? err?.message ?? String(err);
        reject(new Error(`連接 Chrome DevTools WebSocket 失敗：${detail}`));
      };
      socket.addEventListener('open', onOpen, { once: true });
      socket.addEventListener('error', onError, { once: true });
    });

    const conn = new CdpConnection(ws);
    const controller = new CdpController({
      proc,
      conn,
      userDataDir,
      downloadDir,
      ownsDownloadDir,
      width,
      height,
      mobile,
    });
    await controller.init(releasePort);
    return controller;
  } catch (err) {
    try {
      ws?.close();
    } catch {
      // 忽略關閉失敗。
    }
    cleanupFailedLaunch();
    throw err;
  }
}

/** Headless Chrome 頁面控制器。 */
export class CdpController {
  constructor({ proc, conn, userDataDir, downloadDir, ownsDownloadDir, width, height, mobile = false }) {
    this.proc = proc;
    this.conn = conn;
    this.userDataDir = userDataDir;
    this.downloadDir = downloadDir;
    this.ownsDownloadDir = ownsDownloadDir;
    this.width = width;
    this.height = height;
    this.mobile = mobile;
    this.sessionId = null;
    this.targetId = null;
    this.blockedRequests = [];
    this.consoleErrors = [];
    this.downloads = new Map();
    this.downloadWaiters = [];
    this.closed = false;
  }

  /** 啟用頁面與 Worker 的請求限制。僅發布測試額外開放指定的本機回環來源。 */
  async init(releasePort) {
    const preview = Number.isInteger(releasePort) ? `http://release.localhost:${releasePort}/` : null;
    // 允許下載至暫存目錄並回報下載事件。
    await this.conn.send('Browser.setDownloadBehavior', {
      behavior: 'allowAndName',
      downloadPath: this.downloadDir,
      eventsEnabled: true,
    });

    this.conn.on('Browser.downloadWillBegin', (params) => {
      const record = {
        guid: params.guid,
        url: params.url,
        suggestedFilename: params.suggestedFilename,
        state: 'inProgress',
      };
      this.downloads.set(params.guid, record);
    });

    this.conn.on('Browser.downloadProgress', (params) => {
      const record = this.downloads.get(params.guid);
      if (!record) return;
      record.state = params.state;
      if (params.state === 'completed' || params.state === 'canceled') {
        const waiters = this.downloadWaiters.splice(0);
        for (const notify of waiters) notify(record);
      }
    });

    // 正式 PWA 不會在 127.0.0.1 註冊。額外來源只能是本機測試伺服器。
    this.conn.on('Fetch.requestPaused', (params, sessionId) => {
      const url = params.request?.url ?? '';
      if (isAllowedRequestUrl(url) || (preview && url.startsWith(preview))) {
        void this.conn.send('Fetch.continueRequest', { requestId: params.requestId }, sessionId).catch(() => {});
        return;
      }
      this.blockedRequests.push({
        url,
        method: params.request?.method ?? 'GET',
        resourceType: params.resourceType ?? 'Other',
        timestamp: Date.now(),
      });
      void this.conn
        .send('Fetch.failRequest', { requestId: params.requestId, errorReason: 'BlockedByClient' }, sessionId)
        .catch(() => {});
    });

    // 自動附加至 Service Worker / Worker，同樣啟用網路封鎖。
    this.conn.on('Target.attachedToTarget', (params) => {
      if (params.sessionId === this.sessionId) return;
      const type = params.targetInfo?.type;
      if (type === 'service_worker' || type === 'worker' || type === 'shared_worker') {
        void this.conn
          .send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, params.sessionId)
          .catch(() => {});
      }
    });

    // 收集 console.error、未捕捉例外與瀏覽器錯誤日誌。
    this.conn.on('Runtime.consoleAPICalled', (params, sessionId) => {
      if (sessionId !== this.sessionId) return;
      if (params.type !== 'error' && params.type !== 'assert') return;
      const text = (params.args ?? []).map(formatRemoteArg).join(' ');
      this.consoleErrors.push({ source: 'console', type: params.type, text, timestamp: Date.now() });
    });

    this.conn.on('Runtime.exceptionThrown', (params, sessionId) => {
      if (sessionId !== this.sessionId) return;
      const details = params.exceptionDetails ?? {};
      const desc = details.exception?.description ?? details.text ?? 'Uncaught exception';
      this.consoleErrors.push({ source: 'exception', text: desc, timestamp: Date.now() });
    });

    this.conn.on('Log.entryAdded', (params, sessionId) => {
      if (sessionId !== this.sessionId) return;
      const entry = params.entry;
      if (!entry || entry.level !== 'error') return;
      const suffix = entry.url ? ` (${entry.url})` : '';
      this.consoleErrors.push({
        source: `log:${entry.source ?? 'browser'}`,
        text: `${entry.text ?? ''}${suffix}`,
        timestamp: Date.now(),
      });
    });

    const { targetInfos } = await this.conn.send('Target.getTargets');
    const pageTarget = targetInfos.find((t) => t.type === 'page');
    if (pageTarget) {
      this.targetId = pageTarget.targetId;
    } else {
      const created = await this.conn.send('Target.createTarget', { url: 'about:blank' });
      this.targetId = created.targetId;
    }

    const attached = await this.conn.send('Target.attachToTarget', {
      targetId: this.targetId,
      flatten: true,
    });
    this.sessionId = attached.sessionId;

    await this.conn.send('Target.setAutoAttach', {
      autoAttach: true,
      waitForDebuggerOnStart: false,
      flatten: true,
    });

    await Promise.all([
      this.send('Page.enable'),
      this.send('Runtime.enable'),
      this.send('Log.enable'),
      this.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }),
      this.send('Emulation.setDeviceMetricsOverride', {
        width: this.width,
        height: this.height,
        deviceScaleFactor: 1,
        mobile: this.mobile,
      }),
    ]);
  }

  send(method, params = {}) {
    return this.conn.send(method, params, this.sessionId);
  }

  /** 前往指定 URL 並等待頁面載入完成。 */
  async goto(url, options = {}) {
    const { timeoutMs = 30_000 } = options;
    let resolveLoad;
    const loaded = new Promise((resolve) => {
      resolveLoad = resolve;
    });
    const off = this.conn.on('Page.loadEventFired', (_params, sessionId) => {
      if (sessionId === this.sessionId) resolveLoad();
    });
    try {
      const nav = await this.send('Page.navigate', { url });
      if (nav.errorText) {
        throw new Error(`導覽至 ${url} 失敗：${nav.errorText}`);
      }
      await Promise.race([
        loaded,
        sleep(timeoutMs).then(() => {
          throw new Error(`等待頁面載入逾時：${url}`);
        }),
      ]);
    } finally {
      off();
    }
  }

  /** 在頁面內執行函式或運算式並回傳序列化結果。 */
  async evaluate(fnOrExpr, ...args) {
    const expression =
      typeof fnOrExpr === 'function'
        ? `(${fnOrExpr.toString()})(...${JSON.stringify(args)})`
        : String(fnOrExpr);
    const result = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      const desc =
        result.exceptionDetails.exception?.description ??
        result.exceptionDetails.text ??
        '頁面運算發生錯誤';
      throw new Error(`evaluate 失敗：${desc}`);
    }
    return result.result?.value;
  }

  /** 檢查指定選擇器是否有可見元素。 */
  async visible(selector, options = {}) {
    const { index = 0 } = options;
    return Boolean(
      await this.evaluate(
        (sel, idx) => {
          const all = Array.from(document.querySelectorAll(sel));
          const shown = all.filter((el) => {
            if (!el.isConnected) return false;
            if (el.closest('dialog:not([open])')) return false;
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
              return false;
            }
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          });
          return Boolean(shown[idx]);
        },
        selector,
        index,
      ),
    );
  }

  /**
   * 等待條件成立：
   * - 傳入數字：等待指定毫秒。
   * - 傳入字串：等待選擇器出現（或搭配 hidden: true 等待消失）。
   * - 傳入函式：重複輪詢直到回傳真值，並回傳該結果。
   */
  async wait(target, options = {}) {
    if (typeof target === 'number') {
      await sleep(target);
      return true;
    }
    const { timeoutMs = DEFAULT_TIMEOUT_MS, intervalMs = 80, hidden = false, label } = options;
    const deadline = Date.now() + timeoutMs;
    let lastError = null;
    while (Date.now() <= deadline) {
      try {
        if (typeof target === 'string') {
          const isVis = await this.visible(target, options);
          if (hidden ? !isVis : isVis) return true;
        } else if (typeof target === 'function') {
          const value = await target();
          if (value) return value;
        } else {
          throw new Error('wait() 只接受毫秒數、CSS 選擇器或回呼函式。');
        }
      } catch (err) {
        lastError = err;
      }
      await sleep(intervalMs);
    }
    const desc = label ?? (typeof target === 'string' ? `${hidden ? '隱藏' : '顯示'} ${target}` : '條件函式');
    const extra = lastError ? `（最後錯誤：${lastError.message}）` : '';
    throw new Error(`wait 逾時（${timeoutMs}ms）：${desc}${extra}`);
  }

  /** 點擊指定選擇器的可見元素（以真實 CDP 滑鼠事件送出）。 */
  async click(selector, options = {}) {
    const { timeoutMs = DEFAULT_TIMEOUT_MS, index = 0 } = options;
    const point = await this.wait(
      async () =>
        this.evaluate(
          (sel, idx) => {
            const all = Array.from(document.querySelectorAll(sel));
            const shown = all.filter((el) => {
              if (!el.isConnected) return false;
              if (el.closest('dialog:not([open])')) return false;
              const style = getComputedStyle(el);
              if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
                return false;
              }
              const rect = el.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            });
            const el = shown[idx];
            if (!el) return null;
            if ('disabled' in el && el.disabled) return null;
            if (el.getAttribute('aria-disabled') === 'true') return null;
            let rect = el.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            const hit = document.elementFromPoint(cx, cy);
            const inView =
              rect.top >= 0 &&
              rect.left >= 0 &&
              rect.bottom <= window.innerHeight &&
              rect.right <= window.innerWidth &&
              Boolean(hit && (el === hit || el.contains(hit)));
            if (!inView) {
              el.scrollIntoView({ block: 'center', inline: 'center' });
              rect = el.getBoundingClientRect();
            }
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          },
          selector,
          index,
        ),
      { timeoutMs, label: `點擊 ${selector}[${index}]` },
    );

    await this.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: point.x,
      y: point.y,
      button: 'none',
    });
    await this.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: point.x,
      y: point.y,
      button: 'left',
      buttons: 1,
      clickCount: 1,
    });
    await this.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: point.x,
      y: point.y,
      button: 'left',
      buttons: 0,
      clickCount: 1,
    });
  }

  /** 在輸入欄位填入文字並觸發 input 與 change 事件。 */
  async fill(selector, value, options = {}) {
    const { timeoutMs = DEFAULT_TIMEOUT_MS } = options;
    await this.wait(selector, { timeoutMs });
    await this.click(selector, { timeoutMs });
    const ok = await this.evaluate(
      (sel, text) => {
        const el = document.querySelector(sel);
        if (!el) return false;
        el.focus();
        const proto =
          el instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) setter.call(el, text);
        else el.value = text;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return el.value === text;
      },
      selector,
      String(value),
    );
    if (!ok) {
      throw new Error(`fill 失敗：無法設定 ${selector} 的值`);
    }
  }

  /** 切換核取方塊至目標勾選狀態並驗證結果。 */
  async check(selector, checked = true, options = {}) {
    const { timeoutMs = DEFAULT_TIMEOUT_MS } = options;
    await this.wait(selector, { timeoutMs });
    const current = await this.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el || !('checked' in el)) return null;
      return Boolean(el.checked);
    }, selector);
    if (current === null) {
      throw new Error(`check 失敗：找不到核取方塊 ${selector}`);
    }
    if (current !== Boolean(checked)) {
      await this.click(selector, { timeoutMs });
    }
    const after = await this.evaluate((sel) => {
      const el = document.querySelector(sel);
      return el && 'checked' in el ? Boolean(el.checked) : null;
    }, selector);
    if (after !== Boolean(checked)) {
      throw new Error(`check 失敗：${selector} 預期為 ${Boolean(checked)}，實際為 ${after}`);
    }
  }

  /** 按下鍵盤按鍵（不放開）。 */
  async keyDown(code, keyOverride) {
    const info = KEY_CODES[code] ?? { key: keyOverride ?? code, keyCode: 0 };
    await this.send('Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      code,
      key: keyOverride ?? info.key,
      windowsVirtualKeyCode: info.keyCode,
      nativeVirtualKeyCode: info.keyCode,
    });
  }

  /** 放開鍵盤按鍵。 */
  async keyUp(code, keyOverride) {
    const info = KEY_CODES[code] ?? { key: keyOverride ?? code, keyCode: 0 };
    await this.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      code,
      key: keyOverride ?? info.key,
      windowsVirtualKeyCode: info.keyCode,
      nativeVirtualKeyCode: info.keyCode,
    });
  }

  /** 按一下鍵盤按鍵。 */
  async pressKey(code, holdMs = 50) {
    await this.keyDown(code);
    await sleep(holdMs);
    await this.keyUp(code);
  }

  /** 對 `<input type="file">` 指定本機檔案清單（透過 CDP DOM.setFileInputFiles）。 */
  async setFileInputFiles(selector, files, options = {}) {
    const { timeoutMs = DEFAULT_TIMEOUT_MS } = options;
    await this.wait(
      async () => this.evaluate((sel) => Boolean(document.querySelector(sel)), selector),
      { timeoutMs, label: `尋找檔案輸入元素 ${selector}` },
    );
    await this.send('DOM.enable');
    const { root } = await this.send('DOM.getDocument', { depth: -1 });
    const { nodeId } = await this.send('DOM.querySelector', {
      nodeId: root.nodeId,
      selector,
    });
    if (!nodeId) {
      throw new Error(`setFileInputFiles 失敗：找不到 ${selector}`);
    }
    await this.send('DOM.setFileInputFiles', { nodeId, files });
  }

  /** 擷取目前畫面並存成 PNG 檔。 */
  async screenshot(filePath, options = {}) {
    const { fullPage = false } = options;
    const { data } = await this.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: fullPage,
    });
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const buffer = Buffer.from(data, 'base64');
    fs.writeFileSync(filePath, buffer);
    return filePath;
  }

  /** 執行會觸發下載的動作並等待檔案下載完成。 */
  async download(triggerAction, options = {}) {
    const { timeoutMs = DEFAULT_TIMEOUT_MS } = options;
    const seenGuids = new Set(this.downloads.keys());

    let resolveDone;
    let rejectDone;
    const donePromise = new Promise((resolve, reject) => {
      resolveDone = resolve;
      rejectDone = reject;
    });

    const timer = setTimeout(() => {
      rejectDone(new Error(`等待檔案下載逾時（${timeoutMs}ms）`));
    }, timeoutMs);

    const onProgress = (record) => {
      if (seenGuids.has(record.guid)) return;
      if (record.state === 'completed') {
        clearTimeout(timer);
        resolveDone(record);
      } else if (record.state === 'canceled') {
        clearTimeout(timer);
        rejectDone(new Error(`檔案下載被取消：${record.suggestedFilename}`));
      }
    };
    this.downloadWaiters.push(onProgress);

    await triggerAction();

    // 若事件在 triggerAction 完成前就已到達，直接檢查記錄表。
    for (const [guid, record] of this.downloads) {
      if (!seenGuids.has(guid) && record.state === 'completed') {
        clearTimeout(timer);
        resolveDone(record);
        break;
      }
    }

    const record = await donePromise;
    const byGuid = path.join(this.downloadDir, record.guid);
    const byName = path.join(this.downloadDir, record.suggestedFilename);
    const filePath = fs.existsSync(byGuid) ? byGuid : byName;
    if (!fs.existsSync(filePath)) {
      throw new Error(`下載完成但找不到檔案：${byGuid} 或 ${byName}`);
    }
    const buffer = fs.readFileSync(filePath);
    return {
      filename: record.suggestedFilename,
      path: filePath,
      buffer,
      content: buffer.toString('utf8'),
    };
  }

  /** 關閉 Chrome 並清理暫存設定檔與下載目錄。 */
  async close() {
    if (this.closed) return;
    this.closed = true;
    this.conn.close();

    if (this.proc.exitCode === null && !this.proc.killed) {
      this.proc.kill('SIGTERM');
      const exited = await Promise.race([
        new Promise((resolve) => this.proc.once('exit', () => resolve(true))),
        sleep(2000).then(() => false),
      ]);
      if (!exited && this.proc.exitCode === null) {
        this.proc.kill('SIGKILL');
        await new Promise((resolve) => this.proc.once('exit', () => resolve(true)));
      }
    }

    try {
      fs.rmSync(this.userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch (rmErr) {
      console.warn(`[WARN] 無法完整刪除暫存設定檔 ${this.userDataDir}：${rmErr?.message ?? rmErr}`);
    }
    if (this.ownsDownloadDir) {
      try {
        fs.rmSync(this.downloadDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      } catch (rmErr) {
        console.warn(`[WARN] 無法完整刪除暫存下載目錄 ${this.downloadDir}：${rmErr?.message ?? rmErr}`);
      }
    }
  }
}
