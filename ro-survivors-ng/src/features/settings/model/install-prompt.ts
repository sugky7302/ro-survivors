import { DestroyRef, computed, DOCUMENT, inject, Injectable, signal } from '@angular/core';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

@Injectable({ providedIn: 'root' })
export class InstallPrompt {
  private readonly event = signal<InstallPromptEvent | null>(null);
  private readonly installed = signal(false);
  private readonly onIos = signal(false);
  readonly showHelp = signal(false);
  readonly available = computed(() => !this.installed() && (!!this.event() || this.onIos()));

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
