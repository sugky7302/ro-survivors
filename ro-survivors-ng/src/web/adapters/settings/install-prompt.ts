import { DestroyRef, computed, DOCUMENT, inject, Injectable, signal } from '@angular/core';

/** 保留瀏覽器允許延後觸發的安裝事件。 */
interface InstallPromptEvent extends Event {
  /** 只在使用者操作時開啟安裝提示。 */
  prompt(): Promise<unknown>;
}

/** 管理瀏覽器允許使用的安裝機會。 */
@Injectable({ providedIn: 'root' })
export class InstallPrompt {
  private readonly event = signal<InstallPromptEvent | null>(null);
  private readonly installed = signal(false);
  private readonly onIos = signal(false);
  readonly showHelp = signal(false);
  readonly available = computed(() => !this.installed() && (!!this.event() || this.onIos()));

  /** 監看安裝事件以決定安裝按鈕的可用狀態。 */
  constructor() {
    const view = inject(DOCUMENT).defaultView;
    const controller = new AbortController();
    const standalone = view?.matchMedia?.('(display-mode: standalone)');
    const iosNavigator = view?.navigator as (Navigator & { standalone?: boolean }) | undefined;
    this.installed.set(Boolean(standalone?.matches || iosNavigator?.standalone));
    this.onIos.set(!!iosNavigator && (/iPhone|iPad|iPod/.test(iosNavigator.userAgent) ||
      (/Mac/.test(iosNavigator.platform) && iosNavigator.maxTouchPoints > 1)));
    standalone?.addEventListener('change', (event) => this.installed.set(event.matches), { signal: controller.signal });
    view?.addEventListener(
      'beforeinstallprompt',
      (event) => {
        event.preventDefault();
        this.event.set(event as InstallPromptEvent);
      },
      { signal: controller.signal },
    );
    view?.addEventListener('appinstalled', () => {
      this.event.set(null);
      this.installed.set(true);
      this.showHelp.set(false);
    }, {
      signal: controller.signal,
    });
    inject(DestroyRef).onDestroy(() => controller.abort());
  }

  /** 使用已保存的事件請求安裝。 */
  async install(): Promise<void> {
    const event = this.event();
    if (!event) {
      this.showHelp.set(this.onIos());
      return;
    }
    this.event.set(null);
    await event.prompt().catch(() => undefined);
  }
}
