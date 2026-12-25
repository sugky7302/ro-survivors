import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { BattlePhase, type BattleState } from '@game';
import { createGallopTrial, GALLOP_TRIAL_DURATION_MS, GALLOP_TRIAL_SPAWN_CELL } from '@game/stages';
import { BattleSessionHost, pageDamageNumberOptions } from '@web/adapters/battle';
import { TranslatePipe } from '@web/adapters/locale';
import { BattleArenaCanvasComponent } from '@web/ui/game-canvas';

/** 載入於開發版訓練場入口。場次僅接收合成資料，離開或重開時釋放所有遊戲資源。 */
@Component({
  selector: 'ro-gallop-trial',
  imports: [BattleArenaCanvasComponent, TranslatePipe],
  providers: [BattleSessionHost],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gallop-trial.component.html',
  styleUrl: './gallop-trial.component.scss',
})
export class GallopTrialComponent {
  private readonly host = inject(BattleSessionHost);
  private readonly canvas = viewChild.required(BattleArenaCanvasComponent);
  private readonly marker = viewChild.required<ElementRef<HTMLElement>>('marker');
  private readonly beam = viewChild.required<ElementRef<HTMLElement>>('beam');
  private trial?: ReturnType<typeof createGallopTrial>['gallopTrial'];
  private lastCastCount = 0;
  private lastStoppedCount = 0;
  private traceUntil = 0;
  private extinguishUntil = 0;
  protected readonly running = signal(false);
  protected readonly choosing = signal(false);
  protected readonly paused = signal(false);
  protected readonly visible = signal(false);
  protected readonly failed = signal(false);
  protected readonly elapsedSec = signal(0);
  protected readonly durationSec = GALLOP_TRIAL_DURATION_MS / 1000;
  protected readonly report = signal<ReturnType<NonNullable<typeof this.trial>['read']> | null>(null);

  /** 用同一組入場資料重開，上一局的時間、事件與結果一併捨棄。 */
  protected async start(enabled: boolean): Promise<void> {
    if (this.running()) return;
    this.reset();
    const config = createGallopTrial(enabled);
    this.trial = config.gallopTrial;
    this.running.set(true);
    const session = this.host.createSession(this.canvas().elements(), {
      config, seed: config.seed, spawnCell: GALLOP_TRIAL_SPAWN_CELL, debugEvents: false, damageNumbers: pageDamageNumberOptions,
    }, {
      readOverlays: () => ({ reward: false, dropReveal: false, compactDrops: true, options: false, picker: false }),
      requestPause: () => this.togglePause(),
      onHide: () => { if (!this.paused()) this.togglePause(); },
      onPaint: state => this.paint(state),
      onState: () => {},
      onStory: () => {},
      waitForStoryReward: () => false,
      onBattleEvents: () => {},
      onPresentationEvents: () => {},
      onCheckpoint: () => {},
      onAppearance: () => {},
      prepareTranslations: () => Promise.resolve(),
    });
    try {
      await session.mount();
      if (this.host.session() !== session) return;
      session.simulator?.setAutoSelectSkills(true);
      session.simulator?.setAutoSelectChests(true);
      this.visible.set(session.visible());
    } catch {
      if (this.host.session() !== session) return;
      this.reset();
      this.failed.set(true);
    }
  }

  /** 捨棄上一局並回到選擇。瀏覽器常駐的唯一資料是現有顯示與音量設定。 */
  protected reset(): void {
    this.host.unmount();
    this.trial = undefined;
    this.lastCastCount = this.lastStoppedCount = this.traceUntil = this.extinguishUntil = 0;
    this.running.set(false);
    this.visible.set(false);
    this.paused.set(false);
    this.choosing.set(false);
    this.failed.set(false);
    this.elapsedSec.set(0);
    this.report.set(null);
    this.marker().nativeElement.hidden = true;
    this.beam().nativeElement.hidden = true;
  }

  /** 暫停或恢復目前仍在遊玩的局。結束後只可重新選擇。 */
  protected togglePause(): void {
    const arena = this.host.session();
    if (!arena?.visible() || !arena.simulator || this.report()) return;
    const wasPaused = this.paused();
    arena.state = arena.simulator.setPaused(!wasPaused);
    this.paused.set(arena.state.phase === BattlePhase.Paused);
  }

  /** 按下結束、死亡或到達時限時，把同一份單局統計留在畫面。 */
  protected finish(): void {
    const arena = this.host.session();
    if (!this.trial || !arena?.simulator || this.report()) return;
    arena.state = arena.simulator.setPaused(true);
    this.report.set(this.trial.read());
    this.marker().nativeElement.hidden = this.beam().nativeElement.hidden = true;
  }

  /** 在場景完成投影後定位腳下燈與地面槍線，畫面提示不改變模擬時間。 */
  private paint(state: BattleState): void {
    const session = this.host.session();
    if (!session?.scene || !this.trial || this.report()) return;
    const at = state.wave.elapsedMs;
    this.elapsedSec.set(Math.min(this.durationSec, Math.floor(at / 1000)));
    if (state.summary || state.player.dead || at >= GALLOP_TRIAL_DURATION_MS - 1e-6) {
      this.finish();
      return;
    }
    const info = this.trial.read();
    const marker = this.marker().nativeElement;
    const beam = this.beam().nativeElement;
    if (info.stoppedCount !== this.lastStoppedCount) {
      this.lastStoppedCount = info.stoppedCount;
      this.extinguishUntil = at + 440;
    }
    if (info.castCount !== this.lastCastCount) {
      this.lastCastCount = info.castCount;
      this.traceUntil = at + 420;
      this.extinguishUntil = 0;
    }
    const feet = session.scene.projectPlayerFeet(state.player.x, state.player.y);
    const mode = info.ready ? 'ready' : at < this.extinguishUntil ? 'extinguished' : '';
    marker.hidden = !feet || !mode;
    if (feet && mode) {
      marker.dataset['state'] = mode;
      marker.style.transform = `translate(${feet.x}px,${feet.y}px) translate(-50%,-50%)`;
    }
    beam.hidden = true;
    if (!info.lastThrust || at >= this.traceUntil) return;
    const { origin, end } = info.lastThrust;
    const start = session.scene.projectPlayerFeet(origin.x, origin.y);
    const stop = session.scene.projectPlayerFeet(end.x, end.y);
    if (!start || !stop) return;
    const dx = stop.x - start.x;
    const dy = stop.y - start.y;
    beam.hidden = false;
    beam.style.transform = `translate(${start.x}px,${start.y}px) rotate(${Math.atan2(dy, dx)}rad)`;
    beam.style.width = `${Math.hypot(dx, dy)}px`;
  }
}
