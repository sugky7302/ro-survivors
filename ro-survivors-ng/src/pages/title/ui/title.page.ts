import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LegalNoticeComponent } from '@features/legal-notice';
import { InstallPrompt, MenuAudio } from '@features/settings';
import { AssetManifestService, loadSpriteAsset, runStartupPreload } from '@shared/lib/assets';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import { EntryBackdropComponent } from '@widgets/entry-backdrop';
import { EntryToolbarComponent } from '@widgets/entry-toolbar';
import { WikiDialogComponent } from '@widgets/wiki';
import { serviceWorkerProgress } from '../model/update-progress';

type TitleState = { phase: 'loading'; percent: number } | { phase: 'ready' } | { phase: 'failed' };

@Component({
  selector: 'app-title-page',
  imports: [
    RouterLink,
    EntryBackdropComponent,
    EntryToolbarComponent,
    LegalNoticeComponent,
    RoButtonDirective,
    RoWindowComponent,
    TranslatePipe,
    WikiDialogComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './title.page.html',
  styleUrl: './title.page.css',
})
export class TitlePageComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly audio = inject(MenuAudio);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly wiki = viewChild.required<ElementRef<HTMLDialogElement>>('wiki');
  private loadRequest = 0;
  protected readonly updating = signal<number | null>(null);
  protected readonly state = signal<TitleState>({ phase: 'loading', percent: 0 });
  protected readonly navigating = signal(false);
  protected readonly showWiki = signal(false);

  constructor() {
    inject(InstallPrompt);
    const worker = inject(DOCUMENT).defaultView?.navigator.serviceWorker;
    if (worker) {
      const listeners = new AbortController();
      worker.addEventListener(
        'message',
        (event) => {
          if (!worker.controller) return;
          const progress = serviceWorkerProgress(event.data);
          if (progress !== null) this.updating.set(progress >= 100 ? null : progress);
        },
        { signal: listeners.signal },
      );
      this.destroy.onDestroy(() => listeners.abort());
    }
    afterNextRender(() => void this.load());
  }

  protected async load(): Promise<void> {
    const request = ++this.loadRequest;
    const current = () => request === this.loadRequest && !this.destroy.destroyed;
    this.state.set({ phase: 'loading', percent: 0 });
    try {
      const manifest = await this.assets.load();
      if (!current()) return;
      this.state.set({ phase: 'loading', percent: 40 });
      await runStartupPreload(
        ['poring', 'drops', 'poporing', 'lunatic', 'dragon_fly', 'vocal'],
        async (id) => {
          const path = manifest.sprites[id];
          if (path) await loadSpriteAsset(path, 0, this.assets.base());
        },
        (ratio) => {
          if (current() && this.state().phase === 'loading')
            this.state.set({ phase: 'loading', percent: 40 + Math.round(ratio * 60) });
        },
      );
      if (current() && this.state().phase === 'loading') this.state.set({ phase: 'ready' });
    } catch {
      if (current() && this.state().phase === 'loading') this.state.set({ phase: 'failed' });
    }
  }

  protected async play(): Promise<void> {
    if (this.state().phase !== 'ready' || this.navigating()) return;
    this.navigating.set(true);
    this.audio.start();
    try {
      await this.router.navigate(['/characters']);
    } catch {
      this.state.set({ phase: 'failed' });
    } finally {
      this.navigating.set(false);
    }
  }

  protected openWiki(): void {
    this.showWiki.set(true);
    this.wiki().nativeElement.showModal();
  }

  protected closeWiki(event?: Event): void {
    event?.preventDefault();
    this.wiki().nativeElement.close();
    this.showWiki.set(false);
  }
}
