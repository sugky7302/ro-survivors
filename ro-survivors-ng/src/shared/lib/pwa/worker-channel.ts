import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { resolveManifestMapUrl, type AssetManifest } from '@shared/lib/assets';

let warmGeneration = 0;

export function warmAssets(manifest: AssetManifest, mapIds: readonly string[]): void {
  const worker = globalThis.navigator?.serviceWorker;
  if (!worker) return;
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

@Injectable({ providedIn: 'root' })
export class PwaChannel {
  private readonly document = inject(DOCUMENT);
  readonly available = signal(false);
  readonly progress = signal<number | null>(null);
  private installed?: ServiceWorkerRegistration;
  private pendingReload = false;
  private installingCheck = false;
  private refreshPrompt?: () => void;
  private declinedUntil = 0;

  async start(base: URL, isSafe: () => boolean): Promise<void> {
    const view = this.document.defaultView;
    const worker = view?.navigator.serviceWorker;
    if (!view || !worker || !view.isSecureContext) return;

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
