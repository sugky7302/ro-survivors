import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { resolveManifestMapUrl, type AssetManifest } from '@shared/lib/assets';
import { clearLocalPreviewWorker, isLocalPreviewHost, previewBuildChanged } from './local-preview';

let warmGeneration = 0;

/** 請離線 worker 預載廣場與關卡地圖。 */
export function warmAssets(manifest: AssetManifest, mapIds: readonly string[]): void {
  const worker = globalThis.navigator?.serviceWorker;
  if (!worker || (!worker.controller && isLocalPreviewHost(globalThis.location?.hostname ?? ''))) return;
  const generation = ++warmGeneration;
  const maps = [...new Set(mapIds)].flatMap((id) => {
    const url = resolveManifestMapUrl(manifest, id);
    return url ? [url] : [];
  });
  void worker.ready.then(({ active }) => {
    if (generation === warmGeneration) active?.postMessage({ t: 'warm', urls: maps });
  });
}

export function stopWarmup(): void {
  warmGeneration++;
  globalThis.navigator?.serviceWorker?.controller?.postMessage({ t: 'warm-stop' });
}

/** 協調遊戲建置更新。戰鬥狀態由啟動端透過路由提供。 */
@Injectable({ providedIn: 'root' })
export class PwaChannel {
  private readonly document = inject(DOCUMENT);
  readonly available = signal(false);
  readonly progress = signal<number | null>(null);
  readonly previewUpdatePending = signal(false);
  private installed?: ServiceWorkerRegistration;
  private pendingReload = false;
  private installingCheck = false;
  private refreshPrompt?: () => void;
  private declinedUntil = 0;

  /** 啟動更新管道。isSafe 必須等到戰鬥離開且既有存檔流程完成才回傳 true。 */
  async start(base: URL, isSafe: () => boolean, commit = ''): Promise<void> {
    const view = this.document.defaultView;
    if (!view) return;
    if (isLocalPreviewHost(base.hostname)) {
      await this.startLocalPreview(view, base, isSafe, commit);
      return;
    }
    const worker = view.navigator.serviceWorker;
    if (!worker || !view.isSecureContext) return;

    const prompt = () => {
      this.available.set(Boolean(this.installed?.waiting && worker.controller && isSafe() && Date.now() >= this.declinedUntil));
    };
    this.refreshPrompt = prompt;
    const register = async () => {
      const url = new URL('sw.js', base);
      const [entry, workerSource] = await Promise.all([
        view.fetch(new URL('index.html', base), { cache: 'no-store' }),
        view.fetch(url, { cache: 'no-store' }),
      ]);
      if (!entry.ok || !workerSource.ok) throw new Error('Cannot read the app shell');
      const html = await entry.text();
      if (!/main-[\w-]+\.js/.test(html)) return;
      const version = await view.crypto.subtle.digest('SHA-256', new TextEncoder().encode(html + await workerSource.text()));
      url.searchParams.set('v', Array.from(new Uint8Array(version).slice(0, 12), (value) => value.toString(16).padStart(2, '0')).join(''));
      const registration = await worker.register(url, { scope: base.href, updateViaCache: 'none' });
      if (this.installed === registration) return;
      this.installed = registration;
      const track = () => {
        registration.installing?.addEventListener('statechange', () => {
          prompt();
          if (registration.installing?.state === 'redundant' || !registration.installing) this.progress.set(null);
        });
      };
      registration.addEventListener('updatefound', track);
      track();
      prompt();
    };
    const check = async () => {
      if (this.installingCheck) return;
      this.installingCheck = true;
      try {
        await register();
      } catch {
        if (worker.controller && this.lastRepairExpired(view)) {
          await this.installed?.update().catch(() => undefined);
        }
      } finally {
        this.installingCheck = false;
      }
    };
    worker.addEventListener('message', ({ data }: MessageEvent) => {
      if (data?.t === 'sw-update-blocked') {
        this.pendingReload = false;
        this.defer();
      }
      if (data?.t === 'sw-progress' && Number.isFinite(data.p)) {
        this.progress.set(data.p >= 1 ? null : Math.round(Math.max(0, data.p) * 100));
      }
    });
    worker.addEventListener('controllerchange', () => {
      if (this.pendingReload && isSafe()) view.location.reload();
      this.pendingReload = false;
      this.available.set(false);
    });
    view.addEventListener('online', check);
    view.addEventListener('focus', () => { prompt(); check(); });
    view.setInterval(() => { prompt(); check(); }, 60_000);
    await check();
  }

  /** 比對伺服器建置，並等到安全畫面再執行版本切換或 worker 交接。 */
  private async startLocalPreview(view: Window, base: URL, isSafe: () => boolean, commit: string): Promise<void> {
    let changed = false;
    let workerCleared = false;
    let reloading = false;
    let checking = false;
    const refresh = () => {
      if (reloading) return;
      const safe = isSafe();
      const pending = changed || workerCleared;
      this.previewUpdatePending.set(pending && !safe);
      if (pending && safe) {
        reloading = true;
        view.location.reload();
      }
    };
    this.refreshPrompt = refresh;
    const check = async () => {
      if (checking || reloading) return;
      checking = true;
      try {
        const response = await view.fetch(new URL('build-info.json', base), { cache: 'no-store' });
        if (response.ok) {
          const next = previewBuildChanged(commit, await response.json());
          if (next !== null) {
            changed = next;
            refresh();
          }
        }
      } catch {
        // 重建期間可能暫時讀不到版本檔。保留已知狀態並等下次輪詢。
      } finally {
        checking = false;
      }
    };
    workerCleared = await clearLocalPreviewWorker(view, base);
    refresh();
    view.setInterval(check, 15_000);
    await check();
  }

  navigationChanged(): void {
    this.refreshPrompt?.();
  }

  requestUpdate(): void {
    const waiting = this.installed?.waiting;
    if (!waiting || !this.available()) return;
    this.pendingReload = true;
    this.available.set(false);
    waiting.postMessage('skip-waiting');
  }

  defer(): void {
    this.declinedUntil = Date.now() + 10 * 60_000;
    this.available.set(false);
  }

  private lastRepairExpired(view: Window): boolean {
    try {
      const key = 'ro-survivors.sw-repair';
      if (Date.now() - Number(view.sessionStorage.getItem(key) ?? 0) < 60_000) return false;
      view.sessionStorage.setItem(key, String(Date.now()));
      return true;
    } catch {
      return false;
    }
  }
}
