import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { firstRunTrial } from '@web/adapters/storage';
import { CharacterRepository } from '@web/adapters/character';
import { Router, RouterLink } from '@angular/router';
import { AutoBackupService } from '@web/adapters/auto-backup';
import { LegalNoticeComponent } from '@web/ui/legal-notice';
import { injectLegacyZenyNotice } from '@web/ui/save-transfer';
import { InstallPrompt, MenuAudio } from '@web/adapters/settings';
import { AssetManifestService, loadSpriteAsset, runStartupPreload } from '@web/adapters/assets';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { PwaChannel } from '@web/adapters/pwa';
import {
  APP_BUILD_INFO, formatAppVersion, RoButtonDirective, RoWindowComponent, RoBrandComponent,
} from '@web/ui/controls';
import { EntryBackdropComponent } from '@web/ui/entry-backdrop';
import { EntryToolbarComponent } from '@web/ui/entry-toolbar';
import { WIKI_TRANSLATION_DOMAINS, WikiDialogComponent, type WikiVisit } from '@web/ui/wiki';
import { TitleShowcaseComponent } from './title-showcase.component';

type TitleState = { phase: 'loading'; percent: number } | { phase: 'ready' } | { phase: 'failed' };

@Component({
  selector: 'app-title-page',
  imports: [
    RouterLink,
    EntryBackdropComponent,
    EntryToolbarComponent,
    LegalNoticeComponent,
    RoBrandComponent,
    RoButtonDirective,
    RoWindowComponent,
    TranslatePipe,
    WikiDialogComponent,
    TitleShowcaseComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './title.page.html',
  styleUrl: './title.page.css',
})
/** 提供遊戲入口與啟動狀態。 */
export class TitlePageComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly audio = inject(MenuAudio);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly wiki = viewChild.required<ElementRef<HTMLDialogElement>>('wiki');
  private loadRequest = 0;
  protected readonly versionText = formatAppVersion(inject(APP_BUILD_INFO));
  protected readonly updating = inject(PwaChannel).progress;
  protected readonly state = signal<TitleState>({ phase: 'loading', percent: 0 });
  protected readonly navigating = signal(false);
  private readonly i18n = inject(TranslateService);
  protected readonly showWiki = signal(false);
  protected readonly wikiVisit = signal(this.router.currentNavigation()?.extras.state?.['wikiVisit'] as WikiVisit | undefined);
  /** 原作沒有的新功能：自動備份需要重新授權時，在標題畫面提供按鈕（需要使用者手勢）。 */
  protected readonly backup = inject(AutoBackupService);

  constructor() {
    inject(InstallPrompt);
    const showLegacyZenyNotice = injectLegacyZenyNotice();
    afterNextRender(() => {
      showLegacyZenyNotice();
      void this.load();
      if (this.wikiVisit()) void this.openWiki();
    });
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

  protected readonly trial = firstRunTrial;
  private readonly roster = firstRunTrial?.mode === 'on' ? inject(CharacterRepository) : null;
  protected readonly directStart = this.roster?.read().length === 0;

  /** 新帳號可直接進入初心者原野。手動選職與已有角色維持選角入口。 */
  protected async play(selectJob = false): Promise<void> {
    if (this.state().phase !== 'ready' || this.navigating()) return;
    this.navigating.set(true);
    this.audio.start();
    try {
      if (!selectJob && this.directStart && !this.roster?.read().length) {
        await this.router.navigate(['/battle'], { queryParams: { trial: 'on', intro: 1 } });
      } else {
        await this.router.navigate(['/characters']);
      }
    } catch {
      this.state.set({ phase: 'failed' });
    } finally {
      this.navigating.set(false);
    }
  }

  /** 載入百科語系後開啟視窗。 */
  protected async openWiki(): Promise<void> {
    await this.i18n.preloadDomains(WIKI_TRANSLATION_DOMAINS);
    this.showWiki.set(true);
    this.wiki().nativeElement.showModal();
  }

  protected closeWiki(event?: Event): void {
    event?.preventDefault();
    this.wiki().nativeElement.close();
    this.showWiki.set(false);
    this.wikiVisit.set(undefined);
  }
}
