import { ChangeDetectionStrategy, Component, ElementRef, NgZone, effect, inject, signal, viewChild, type OnDestroy } from '@angular/core';

import { PlayerPreferencesRepository } from '@entities/player-settings';
import { MenuAudio } from '@features/settings';
import { GameAudio } from '@shared/lib/audio';
import { TranslateService } from '@shared/lib/i18n';

import { BattleArenaSession, type BattleArenaHooks, type BattleArenaMountOptions } from './battle-arena-session';

/** 掛載戰場畫布。頁面提供場次資料與組裝介面所需的回呼。 */
@Component({
  selector: 'battle-arena-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas class="battle-canvas" [style.visibility]="session()?.visible() ? null : 'hidden'"></canvas>
    <canvas #monsterHpCanvas class="monster-hp-overlay" aria-hidden="true"
      [style.visibility]="session()?.visible() ? null : 'hidden'"></canvas>
    <span #multiCastNotice class="battle-multi-cast" aria-hidden="true" hidden></span>
  `,
  styles: `
    :host { display: block; width: 100%; height: 100%; }
    .battle-canvas { width: 100%; height: 100%; display: block; }
    .monster-hp-overlay { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    .battle-multi-cast {
      position: absolute; top: 0; left: 0; pointer-events: none; white-space: nowrap;
      color: var(--quality-rare); font-size: var(--fs-lg, 18px); font-weight: 900; line-height: 1.25;
      text-shadow: 0 0 2px var(--quality-surface), 0 1px 3px var(--quality-surface);
    }
    .battle-multi-cast[data-count='4'] { color: var(--quality-epic); }
  `,
})
export class BattleArenaCanvasComponent implements OnDestroy {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly monsterHpCanvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('monsterHpCanvas');
  private readonly multiCastNoticeRef = viewChild.required<ElementRef<HTMLElement>>('multiCastNotice');

  private readonly zone = inject(NgZone);
  private readonly audio = inject(MenuAudio);
  private readonly preferences = inject(PlayerPreferencesRepository);
  private readonly translate = inject(TranslateService);
  private readonly battleSfx = new GameAudio();
  protected readonly session = signal<BattleArenaSession | null>(null);

  /** 訂閱偏好。場次切換時將目前設定同步給場景與音效。 */
  constructor() {
    effect(() => this.session()?.applyPreferences());
  }

  /** 準備新的正式局。呼叫端先持有場次，再以 mount 載入資源。 */
  createSession(options: BattleArenaMountOptions, hooks: BattleArenaHooks): BattleArenaSession {
    this.unmount();
    const run = new BattleArenaSession({
      canvas: this.canvasRef().nativeElement,
      monsterHpCanvas: this.monsterHpCanvasRef().nativeElement,
      multiCastNotice: this.multiCastNoticeRef().nativeElement,
    }, options, hooks, this.zone, this.battleSfx, this.audio,
    () => this.preferences.preferences(), this.translate);
    this.session.set(run);
    return run;
  }

  /** 結束目前場次，以便重新掛載或離開戰鬥。 */
  unmount(options?: { readonly releaseContext?: boolean }): void {
    this.session()?.dispose(options);
    this.session.set(null);
  }

  /** 還原未完成的場次資源，並關閉跨樓層的音效播放器。 */
  ngOnDestroy(): void {
    this.unmount({ releaseContext: true });
    this.battleSfx.dispose();
  }
}
