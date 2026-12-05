import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  HostListener,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { GameLoop } from '@shared/lib/game-loop';
import { InputRouter } from '@shared/lib/input';
import { fetchAssetManifest, resolveManifestMapUrl } from '@shared/lib/assets';
import { CharacterRepository, type Character } from '@entities/character';
import { canCaptureRun } from '@entities/run-session';
import { DifficultyRepository } from '@features/difficulty';
import { RunProgress, StoryRewardComponent, storyPromotions, storyWeaponIds, type StoryRewardChoice } from '@features/run-progress';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoWindowComponent, RoButtonDirective } from '@shared/ui';
import { OptionsComponent } from '@widgets/options';
import { CELL_SIZE } from '@shared/lib/world-renderer';
import { battleConfig, battleRewards, isStoryId } from '../model/battle-entry';
import { StoryController, type StoryCommand, type StoryMap } from '../model/story/story-controller';
import { STORY_MAPS } from '../model/story/story-data';
import { resolveStageScript } from '../model/wave-spawner';
import {
  createBattleSimulator,
  type BattleInput,
  type BattleSimulator,
  type BattleState,
} from '../model/index';
import { BattleScene } from '../lib/battle-scene';
import { LevelUpPickerComponent } from '@widgets/level-up-picker';
import { PauseSummaryComponent, type PauseSummaryView } from '@widgets/pause-summary';
import type { BattlePhase, BattlePickerState } from '../model/index';

const STEP_MS = 1000 / 30;

/** 戰鬥頁面（路由 'battle'，由 t24 登記）。 */
@Component({
  selector: 'app-battle',
  imports: [LevelUpPickerComponent, PauseSummaryComponent, OptionsComponent, RoWindowComponent, RoButtonDirective, StoryRewardComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="battle-root">
      <canvas #battleCanvas class="battle-canvas"></canvas>
      <div class="battle-hud">
        <span data-testid="battle-hp">{{ hud().hp }} / {{ hud().maxHp }}</span>
        <span data-testid="battle-level">Lv {{ hud().level }}</span>
        <span data-testid="battle-time">{{ hud().elapsedSec }}s</span>
        <span data-testid="battle-kills">{{ hud().kills }}</span>
        <span data-testid="battle-combo">{{ hud().combo }}</span>
      </div>
      @if (quest(); as objective) {
        <aside class="story-quest">
          <strong>{{ objective.key | translate: { n: objective.n, time: objective.time, mvp: objective.mvp | translate } }}</strong>
          @if (objective.arrow) { <span aria-hidden="true">{{ objective.arrow }}</span> }
          @if (objective.charge > 0) { <progress [value]="objective.charge" max="1"></progress> }
        </aside>
      }
      @if (dialogue(); as line) {
        <div class="story-overlay">
          <ro-window [windowTitle]="line[0] | translate">
            <p>{{ line[1] | translate }}</p>
            <button roButton type="button" (click)="advanceStory()">{{ 'Continuar' | translate }}</button>
          </ro-window>
        </div>
      }
      @if (reward(); as current) {
        <div class="story-overlay">
          <ro-story-reward [character]="current.character" [stageId]="current.stage" (chosen)="chooseStoryReward($event)" />
        </div>
      }
      @if (picker(); as p) {
        <div class="picker-overlay">
          <level-up-picker
            [picker]="p"
            (choose)="choosePicker($event)"
            (reroll)="rerollPicker()"
            (banish)="banishPicker($event)"
            (focus)="focusPicker($event)"
          />
        </div>
      }
      <pause-summary
        [phase]="phase()"
        [summary]="summary()"
        [canSuspend]="canSuspend()"
        (suspend)="suspendRun()"
        (resume)="resume()"
        (openOptions)="openOptions()"
        (abort)="abortRun()"
        (confirm)="confirmSummary()"
      />
      @if (showOptions()) { <app-options (closed)="closeOptions()" /> }
      @if (error(); as message) {
        <div class="battle-error">
          <p role="alert">{{ message | translate }}</p>
          @if (failedSettlement()) {
            <button roButton type="button" (click)="retrySettlement()">{{ 'Reintentar' | translate }}</button>
          }
          <button roButton type="button" (click)="backToTown()">{{ 'Volver a Prontera' | translate }}</button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host { display: block; width: 100%; height: 100%; }
      .battle-root { position: relative; width: 100%; height: 100%; overflow: hidden; background: #68794f; }
      .battle-canvas { width: 100%; height: 100%; display: block; }
      .battle-hud { position: absolute; top: 8px; left: 8px; display: flex; gap: 12px; color: #fff; font-weight: 700; }
      .battle-error { position: absolute; inset: 0; display: grid; place-items: center; color: #fff; background: rgba(0, 0, 0, 0.55); }
      .story-quest { position: absolute; top: 44px; left: 8px; color: #fff; background: rgb(0 0 0 / 70%); padding: 6px 10px; border-radius: 4px; }
      .story-quest span { margin-inline-start: 8px; }
      .story-quest progress { display: block; margin-top: 6px; }
      .story-overlay { position: absolute; z-index: 55; inset: 0; display: grid; align-items: end; justify-items: center; padding: 20px; background: rgb(0 0 0 / 25%); }
      .story-overlay ro-window { width: min(520px, 100%); }
      .picker-overlay { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, 0.45); }
    `,
  ],
})
export class BattlePage implements AfterViewInit, OnDestroy {
  @ViewChild('battleCanvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  protected readonly hud = signal({ hp: 0, maxHp: 1, level: 1, elapsedSec: 0, kills: 0, combo: 0 });
  protected readonly picker = signal<BattlePickerState | null>(null);
  protected readonly summary = signal<PauseSummaryView | null>(null);
  protected readonly phase = signal<BattlePhase>('running');
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly dialogue = signal<StoryController['dialogue']>(undefined);
  protected readonly quest = signal<(ReturnType<StoryController['objective']> & { arrow?: string }) | undefined>(undefined);
  protected readonly failedSettlement = signal(false);
  protected readonly canSuspend = signal(false);
  protected readonly reward = signal<{ character: Character; stage: string } | null>(null);
  protected readonly showOptions = signal(false);

  private readonly zone = inject(NgZone);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly difficulty = inject(DifficultyRepository);
  private readonly runs = inject(RunProgress);
  private readonly characters = inject(CharacterRepository);

  private simulator: BattleSimulator | null = null;
  private state: BattleState | null = null;
  private scene: BattleScene | null = null;
  private input: InputRouter | null = null;
  private loop: GameLoop | null = null;
  private lastHudAt = 0;
  private story?: StoryController;
  private character?: Character;
  private rewardChoice?: StoryRewardChoice;
  private characterId?: string;
  private settled = false;
  private settlementAttempted = false;
  private destroyed = false;
  private lastCheckpoint = 0;

  async ngAfterViewInit(): Promise<void> {
    const query = this.route.snapshot.queryParamMap;
    const id = query.get('characterId') ?? this.characters.activeId();
    const roster = this.characters.read();
    const character = roster.find((entry) => entry.id === id);
    if (!character) {
      void this.router.navigate(['/characters']);
      return;
    }
    this.characterId = character.id;
    const stageId = query.get('stageId') ?? 'prontera';
    const snapshot = this.runs.read(character.id);
    const resume = query.get('resume') === '1' && snapshot?.stage === stageId;
    if (snapshot && !resume) {
      this.backToTown();
      return;
    }
    const config = battleConfig(this.storage, roster, character, stageId, this.difficulty.load(true), query.get('incense') === '1', resume);
    if (!config || (query.get('resume') === '1' && !resume)) {
      this.backToTown();
      return;
    }

    this.character = config.character;
    try {
      const manifest = await fetchAssetManifest();
      if (this.destroyed) return;
      const mapId = isStoryId(stageId) ? STORY_MAPS[stageId] : resolveStageScript(stageId).mapId;
      let map: StoryMap | undefined;
      if (isStoryId(stageId)) {
        const mapUrl = resolveManifestMapUrl(manifest, mapId);
        if (!mapUrl) throw new Error('Missing story terrain');
        const response = await fetch(mapUrl);
        if (!response.ok) throw new Error('Missing story map');
        map = await response.json() as StoryMap;
        if (this.destroyed) return;
      }
      const canvas = this.canvasRef.nativeElement;
      const size = map ? { width: map.width * CELL_SIZE, height: map.height * CELL_SIZE } : undefined;
      const scene = new BattleScene(canvas, manifest, mapId, size);
      this.scene = scene;
      scene.resize(canvas.clientWidth || 1280, canvas.clientHeight || 800);
      if (map) await scene.ready;
      if (this.destroyed) return;
      if (map && isStoryId(stageId)) this.story = new StoryController(stageId, map, (x, y) => scene.isWalkable(x, y));
      const story = this.story;
      const init = story ? {
        ...config, mapBounds: {
          width: story.width, height: story.height, spawnX: story.spawn.x, spawnY: story.spawn.y,
          isWalkable: (x: number, y: number) => scene.isWalkable(x, y),
        },
      } : config;
      this.simulator = createBattleSimulator();
      this.state = resume && snapshot ? this.simulator.fromSnapshot(snapshot, init) : this.simulator.init(init);
      this.lastCheckpoint = this.state.wave.elapsedMs;
      this.syncState();
      this.refreshStory();

      void scene.ready.then(() => scene.loadPlayerPaperdoll(
        character.promotion ?? (character.job === 'novice' ? 'swordsman' : character.job),
        character.look.gender, character.look.hair, character.look.hairColor,
        { weapon: undefined, shield: undefined, headgear: [], cart: undefined },
      )).catch(() => undefined);
    } catch {
      if (!this.destroyed) this.error.set('No se pudo cargar el juego.');
      return;
    }
    this.input = new InputRouter(window, { gamepadEnabled: true });
    this.input.attach();

    this.zone.runOutsideAngular(() => {
      this.loop = new GameLoop({
        fixedStepMs: STEP_MS,
        onUpdate: () => this.step(),
        onRender: () => this.render(),
      });
      this.loop.start();
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.checkpoint();
    this.loop?.stop();
    this.input?.detach();
    this.scene?.dispose();
  }

  @HostListener('window:pagehide')
  protected saveOnExit(): void {
    this.checkpoint();
  }

  @HostListener('document:visibilitychange')
  protected saveOnHide(): void {
    if (document.hidden) this.checkpoint();
  }

  private step(): void {
    const simulator = this.simulator;
    const input = this.input;
    if (!simulator || !input || !this.state) return;
    const intent = input.readIntent();
    if (this.reward()) return;
    if (this.story?.dialogue) {
      if (intent.confirm) this.zone.run(() => this.advanceStory());
      return;
    }
    if (intent.pause && !this.showOptions()) this.togglePause();
    if (this.state.summary) return;

    const battleInput: BattleInput = { moveX: intent.move.x, moveY: intent.move.y };
    this.state = simulator.step(STEP_MS, battleInput);
    if (this.story && this.state.phase === 'running') {
      this.applyStoryCommand(this.story.tick(this.state.player, this.state.wave.elapsedMs, STEP_MS));
    }
    this.syncState();
    if (this.state.wave.elapsedMs - this.lastCheckpoint >= 10_000) {
      this.lastCheckpoint = this.state.wave.elapsedMs;
      this.checkpoint();
    }
  }

  protected advanceStory(): void {
    if (!this.story || !this.state || !this.dialogue()) return;
    this.applyStoryCommand(this.story.advance(this.state.player));
    this.refreshStory();
    this.syncState();
  }

  private applyStoryCommand(command: StoryCommand | undefined): void {
    const simulator = this.simulator;
    if (!command || !simulator) return;
    if (command.type === 'warp') this.state = simulator.moveStoryPlayer(command.point.x, command.point.y);
    if (command.type === 'boss') this.state = simulator.spawnStoryBoss(command.id, command.point.x, command.point.y);
    if (command.type === 'complete') {
      const stage = this.state?.wave.stageId;
      const character = this.character;
      if (stage && character && (storyPromotions(character, stage).length || storyWeaponIds(character, stage).length)) {
        this.reward.set({ stage, character });
      } else {
        this.state = simulator.completeStory();
      }
    }
  }

  protected chooseStoryReward(choice: StoryRewardChoice): void {
    if (!this.simulator || !this.reward()) return;
    this.rewardChoice = choice;
    this.reward.set(null);
    this.state = this.simulator.completeStory();
    this.syncState();
  }

  private refreshStory(): void {
    if (!this.story || !this.state) return;
    this.dialogue.set(this.story.dialogue);
    this.scene?.showStoryTargets([
      ...this.story.targets(),
      ...this.story.warpTargets().map((point) => ({ ...point, warp: true })),
    ]);
    const objective = this.story.objective(this.state.player);
    const target = objective.target;
    const player = this.state.player;
    const directions = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
    const angle = target ? Math.atan2(target.y - player.y, target.x - player.x) : undefined;
    this.quest.set({ ...objective, arrow: angle === undefined ? undefined : directions[(Math.round(angle / (Math.PI / 4)) + 8) % 8] });
  }

  private syncState(): void {
    const state = this.state;
    if (!state) return;
    this.phase.set(state.phase);
    this.picker.set(state.pendingPicker);
    if (state.summary && !this.settlementAttempted) {
      this.settlementAttempted = true;
      this.commitResults();
    }
    this.canSuspend.set(this.captureAllowed());
  }

  private captureAllowed(): boolean {
    const state = this.state;
    return !!state && !!this.characterId && canCaptureRun({
      characterId: this.characterId, stage: state.wave.stageId, state: state.phase,
      dead: state.player.dead, settled: this.settled || !!state.summary, story: !!this.story,
    });
  }

  private checkpoint(showError = false): boolean {
    if (!this.simulator || !this.characterId || !this.captureAllowed()) return false;
    try {
      this.runs.suspend(this.characterId, this.simulator.toSnapshot());
      return true;
    } catch {
      if (showError) this.error.set('No se pudieron guardar los cambios.');
      return false;
    }
  }

  private render(): void {
    const scene = this.scene;
    const simulator = this.simulator;
    const state = this.state;
    if (!scene || !simulator || !state) return;
    const events = simulator.drainEvents();
    for (const event of events) {
      if (event.type === 'monster_die') this.story?.defeated(event.defId);
    }
    scene.render(state, events);
    this.throttleHud(state);
  }

  private throttleHud(state: BattleState): void {
    const now = performance.now();
    if (now - this.lastHudAt < 100) return;
    this.lastHudAt = now;
    this.refreshStory();
    this.hud.set({
      hp: state.player.hp,
      maxHp: state.player.maxHp,
      level: state.player.level,
      elapsedSec: Math.round(state.wave.elapsedMs / 1000),
      kills: state.wave.kills,
      combo: state.combo.count,
    });
  }

  protected choosePicker(index: number): void {
    if (!this.simulator) return;
    this.state = this.simulator.choosePickerOption(index);
    this.picker.set(this.state.pendingPicker);
  }

  protected togglePause(): void {
    if (!this.simulator || !this.state || this.story?.dialogue || this.state.summary) return;
    this.state = this.simulator.setPaused(this.state.phase !== 'paused');
    this.phase.set(this.state.phase);
  }

  protected resume(): void {
    this.togglePause();
  }

  protected openOptions(): void {
    this.input?.detach();
    this.showOptions.set(true);
  }

  protected closeOptions(): void {
    this.showOptions.set(false);
    this.input?.attach();
  }

  protected abortRun(): void {
    if (!this.simulator) return;
    this.simulator.abort();
    this.state = this.simulator.getState();
    this.syncState();
  }

  protected confirmSummary(): void {
    if (this.settled) this.backToTown();
    else if (this.commitResults()) this.backToTown();
  }

  protected rerollPicker(): void {
    if (!this.simulator) return;
    this.state = this.simulator.rerollPicker();
    this.picker.set(this.state.pendingPicker);
  }

  protected banishPicker(index: number): void {
    if (!this.simulator) return;
    this.state = this.simulator.banishPickerOption(index);
    this.picker.set(this.state.pendingPicker);
  }

  protected focusPicker(index: number): void {
    if (!this.simulator) return;
    this.state = this.simulator.focusPickerOption(index);
    this.picker.set(this.state.pendingPicker);
  }

  private toSummaryView(s: { victory: boolean; elapsedMs: number; levelReached: number; kills: number; bossKills: number; baseExpGained: number; jobExpGained: number; zenyEarned: number; kafraEarned: number; lootGear: readonly unknown[]; lootCards: readonly unknown[] } | null): PauseSummaryView | null {
    if (!s) return null;
    return {
      victory: s.victory,
      elapsedMs: s.elapsedMs,
      levelReached: s.levelReached,
      kills: s.kills,
      bossKills: s.bossKills,
      baseExpGained: s.baseExpGained,
      jobExpGained: s.jobExpGained,
      zenyEarned: s.zenyEarned,
      kafraEarned: s.kafraEarned,
      lootGearCount: s.lootGear.length,
      lootCardCount: s.lootCards.length,
    };
  }

  protected suspendRun(): void {
    if (!this.checkpoint(true)) return;
    this.settled = true;
    this.backToTown();
  }

  protected backToTown(): void {
    void this.router.navigate(['/town'], { queryParams: { characterId: this.characterId } });
  }

  protected retrySettlement(): void {
    this.commitResults();
  }

  private commitResults(): boolean {
    const summary = this.state?.summary;
    if (!summary || !this.characterId) return false;
    if (this.settled) return true;
    try {
      this.runs.settle(this.characterId, {
        ...battleRewards(summary, this.story?.finished ? summary.stageId : undefined), storyChoice: this.rewardChoice,
      }, !this.story);
      this.settled = true;
      this.failedSettlement.set(false);
      this.error.set(undefined);
      this.summary.set(this.toSummaryView(summary));
      return true;
    } catch {
      this.failedSettlement.set(true);
      this.error.set('No se pudieron guardar los cambios.');
      return false;
    }
  }
}
