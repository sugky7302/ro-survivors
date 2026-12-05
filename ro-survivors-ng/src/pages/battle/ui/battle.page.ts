import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { GameLoop } from '@shared/lib/game-loop';
import { InputRouter } from '@shared/lib/input';
import { fetchAssetManifest } from '@shared/lib/assets';
import type { AssetManifest } from '@shared/lib/assets';
import { CharacterRepository, normalizeCharacter, type CharacterV1 } from '@entities/character';
import { normalizeAccountStash, type AccountStash } from '@entities/account-stash';
import { DEFAULT_DIFFICULTY, type DifficultyConfig } from '@entities/difficulty';
import {
  createBattleSimulator,
  type BattleInput,
  type BattleSimulator,
  type BattleState,
} from '../model/index';
import { BattleScene } from '../lib/battle-scene';
import { LevelUpPickerComponent } from '@widgets/level-up-picker';
import type { BattlePickerState } from '../model/index';

const STEP_MS = 1000 / 30;

/** 戰鬥頁面（路由 'battle'，由 t24 登記）。 */
@Component({
  selector: 'app-battle',
  imports: [LevelUpPickerComponent],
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
      @if (error()) {
        <div class="battle-error">{{ error() }}</div>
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
      .picker-overlay { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, 0.45); }
    `,
  ],
})
export class BattlePage implements AfterViewInit, OnDestroy {
  @ViewChild('battleCanvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  protected readonly hud = signal({ hp: 0, maxHp: 1, level: 1, elapsedSec: 0, kills: 0, combo: 0 });
  protected readonly picker = signal<BattlePickerState | null>(null);
  protected readonly error = signal<string | undefined>(undefined);

  private readonly zone = inject(NgZone);
  private readonly router = inject(Router);
  private readonly characters = inject(CharacterRepository);

  private simulator: BattleSimulator | null = null;
  private state: BattleState | null = null;
  private scene: BattleScene | null = null;
  private input: InputRouter | null = null;
  private loop: GameLoop | null = null;
  private lastHudAt = 0;

  async ngAfterViewInit(): Promise<void> {
    const character = this.resolveCharacter();
    if (!character) {
      void this.router.navigate(['/characters']);
      return;
    }
    const stageId = this.resolveStageId();
    let manifest: AssetManifest;
    try {
      manifest = await fetchAssetManifest();
    } catch {
      this.error.set('素材索引載入失敗。');
      return;
    }

    const stash: AccountStash = normalizeAccountStash();
    const difficulty: DifficultyConfig = { ...DEFAULT_DIFFICULTY };

    this.simulator = createBattleSimulator();
    this.state = this.simulator.init({ character: normalizeCharacter(character), stash, stageId, difficulty });
    this.scene = new BattleScene(this.canvasRef.nativeElement, manifest, this.state.wave.mapId);
    this.scene.resize(this.canvasRef.nativeElement.clientWidth || 1280, this.canvasRef.nativeElement.clientHeight || 800);
    void this.scene.ready.then(() => {
      void this.scene?.loadPlayerPaperdoll(
        character.job,
        character.look.gender,
        character.look.hair,
        character.look.hairColor,
        { weapon: undefined, shield: undefined, headgear: [], cart: undefined },
      );
    });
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
    this.loop?.stop();
    this.input?.detach();
    this.scene?.dispose();
  }

  private resolveCharacter(): CharacterV1 | undefined {
    const id = this.router.url.includes('characterId=')
      ? new URLSearchParams(this.router.url.split('?')[1]).get('characterId')
      : this.characters.activeId();
    if (!id) return undefined;
    return this.characters.read().find((c) => c.id === id);
  }

  private resolveStageId(): string {
    const match = this.router.url.match(/stageId=([^&]+)/);
    return match?.[1] ?? 'prontera';
  }

  private step(): void {
    const simulator = this.simulator;
    const input = this.input;
    if (!simulator || !input || !this.state) return;
    const intent = input.readIntent();
    const battleInput: BattleInput = { moveX: intent.move.x, moveY: intent.move.y };
    this.state = simulator.step(STEP_MS, battleInput);
    this.picker.set(this.state.pendingPicker);
    if (this.state.phase === 'victory' || this.state.phase === 'defeat') {
      this.settle(this.state);
    }
  }

  private render(): void {
    const scene = this.scene;
    const simulator = this.simulator;
    const state = this.state;
    if (!scene || !simulator || !state) return;
    scene.render(state, simulator.drainEvents());
    this.throttleHud(state);
  }

  private throttleHud(state: BattleState): void {
    const now = performance.now();
    if (now - this.lastHudAt < 100) return;
    this.lastHudAt = now;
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

  private settle(state: BattleState): void {
    this.loop?.stop();
    // TODO：結算寫回角色（經驗、Kafra、掉落）後回 /town。
    // 目前直接回城鎮；寫回需接 @entities/character 的 settleCharacterRun。
    void this.router.navigate(['/town']);
    void state;
  }
}
