import { DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

@Injectable({ providedIn: 'root' })
export class InstallPrompt {
  private readonly event = signal<InstallPromptEvent | null>(null);
  readonly available = this.event.asReadonly();

  constructor() {
    const view = inject(DOCUMENT).defaultView;
    const controller = new AbortController();
    view?.addEventListener(
      'beforeinstallprompt',
      (event) => {
        event.preventDefault();
        this.event.set(event as InstallPromptEvent);
      },
      { signal: controller.signal },
    );
    view?.addEventListener('appinstalled', () => this.event.set(null), {
      signal: controller.signal,
    });
    inject(DestroyRef).onDestroy(() => controller.abort());
  }

  async install(): Promise<void> {
    const event = this.event();
    if (!event) return;
    this.event.set(null);
    await event.prompt();
  }
}
