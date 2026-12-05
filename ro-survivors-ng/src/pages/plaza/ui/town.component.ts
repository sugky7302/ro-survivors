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
import { CAMERA_LIMITS } from '@shared/lib/world-renderer';
import { OverlayService } from '@shared/ui/overlay';
import { CharacterRepository, type CharacterV1 } from '@entities/character';
import { normalizeAccountStash, type AccountStash } from '@entities/account-stash';
import { parseCosmeticCollection, type CosmeticCollection } from '@entities/cosmetics';
import { PLAZA_MAP_ID, PLAZA_NPCS, PLAZA_START, plazaNpc } from '../model/npc-registry';
import { plazaRoToWorld, TownEngine } from '../model/town-engine';
import { PlazaScene, directionFromMove } from '../lib/plaza-scene';
import { PlazaHudComponent } from './plaza-hud.component';
import { BlacksmithDialogComponent } from '@widgets/blacksmith';
import { JewelerDialogComponent } from '@widgets/jeweler';
import { FestivalDialogComponent } from '@widgets/festival';
import { WikiDialogComponent } from '@widgets/wiki';
import { StageSelectDialogComponent } from '@widgets/stage-select';
import { TowerkeeperComponent } from '@widgets/towerkeeper';
import { DifficultyDialogComponent } from '@features/difficulty';
import { CharacterPanelComponent } from '@widgets/character-panel';
import { OptionsComponent } from '@widgets/options';

const PLAYER_SPEED = 320;

/** 普隆德拉廣場頁面（路由 'town'）。 */
@Component({
  selector: 'app-town',
  imports: [
    PlazaHudComponent,
    BlacksmithDialogComponent,
    JewelerDialogComponent,
    FestivalDialogComponent,
    WikiDialogComponent,
    StageSelectDialogComponent,
    TowerkeeperComponent,
    DifficultyDialogComponent,
    CharacterPanelComponent,
    OptionsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="town-root">
      <canvas #battleCanvas class="town-canvas"></canvas>
      <plaza-hud
        [nearNpcId]="nearNpcId()"
        [minimap]="minimapUrl()"
        [promptLabel]="promptLabel()"
        (interact)="interactNpc($event)"
        (characterPanel)="openCharacterPanel()"
        (switchCharacter)="goCharacters()"
        (options)="openOptions()"
      />
      @if (error()) {
        <div class="town-error">{{ error() }}</div>
      }
    </div>

    <ng-template #blacksmithTpl><ro-blacksmith-dialog [character]="$any(activeCharacter())" [stash]="$any(stash())" /></ng-template>
    <ng-template #jewelerTpl><ro-jeweler-dialog [character]="$any(activeCharacter())" [stash]="$any(stash())" /></ng-template>
    <ng-template #festivalTpl><ro-festival-dialog [stash]="$any(stash())" [cosmetics]="$any(cosmetics())" /></ng-template>
    <ng-template #wikiTpl><ro-wiki-dialog /></ng-template>
    <ng-template #stageSelectTpl><ro-stage-select-dialog [character]="$any(activeCharacter())" /></ng-template>
    <ng-template #towerkeeperTpl><towerkeeper [progress]="towerProgress()" [kafra]="0" /></ng-template>
    <ng-template #difficultyTpl><ro-difficulty-dialog /></ng-template>
    <ng-template #characterPanelTpl><ro-character-panel [character]="$any(activeCharacter())" [stash]="$any(stash())" /></ng-template>
    <ng-template #optionsTpl><app-options /></ng-template>
  `,
  styles: [
    `
      :host { display: block; width: 100%; height: 100%; }
      .town-root { position: relative; width: 100%; height: 100%; overflow: hidden; background: #68794f; }
      .town-canvas { width: 100%; height: 100%; display: block; }
      .town-error { position: absolute; inset: 0; display: grid; place-items: center; color: #fff; background: rgba(0, 0, 0, 0.55); }
    `,
  ],
})
export class TownComponent implements AfterViewInit, OnDestroy {
  @ViewChild('battleCanvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  protected readonly nearNpcId = signal<string | undefined>(undefined);
  protected readonly minimapUrl = signal<string | undefined>(undefined);
  protected readonly promptLabel = signal('Hablar');
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly towerProgress = signal({ reached: 1, best: 0, earned: 0, spent: 0, ups: {}, skills: [] });
  protected readonly activeCharacter = signal<CharacterV1 | undefined>(undefined);
  protected readonly stash = signal<AccountStash>(normalizeAccountStash());
  protected readonly cosmetics = signal<CosmeticCollection>(parseCosmeticCollection(undefined));

  private readonly zone = inject(NgZone);
  private readonly router = inject(Router);
  private readonly overlay = inject(OverlayService);
  private readonly characters = inject(CharacterRepository);

  private scene: PlazaScene | null = null;
  private engine: TownEngine | null = null;
  private input: InputRouter | null = null;
  private loop: GameLoop | null = null;
  private manifest: AssetManifest | null = null;
  private player = { x: 0, y: 0 };
  private camera = { angle: 0, zoom: 1 };
  private lastTime = 0;
  private moving = false;
  private facing = 4;

  async ngAfterViewInit(): Promise<void> {
    const character = this.resolveCharacter();
    this.activeCharacter.set(character);
    if (!character) {
      void this.router.navigate(['/characters']);
      return;
    }

    let manifest: AssetManifest;
    try {
      manifest = await fetchAssetManifest();
    } catch {
      this.error.set('素材索引載入失敗。');
      return;
    }
    this.manifest = manifest;
    const canvas = this.canvasRef.nativeElement;
    const worldWidth = 4096;
    const worldHeight = 4096;
    const start = plazaRoToWorld(PLAZA_START.roX, PLAZA_START.roZ);
    this.player = { x: start.x, y: start.y };

    const playerLook = {
      bodyKey: character.job,
      gender: character.look.gender,
      hair: character.look.hair,
      hairColor: character.look.hairColor,
    };
    this.scene = new PlazaScene(canvas, manifest, PLAZA_NPCS, playerLook);
    this.scene.resize(canvas.clientWidth || 1280, canvas.clientHeight || 800);
    this.engine = new TownEngine(worldWidth, worldHeight, PLAZA_NPCS, (x, y) =>
      this.scene?.terrainWalkable(x, y) ?? true,
    );
    this.input = new InputRouter(window, { gamepadEnabled: true });
    this.input.attach();

    void this.scene.ready
      .then(() => {
        const minimap = this.scene?.minimap;
        if (minimap) this.minimapUrl.set(minimap.toDataURL());
        return this.snapWalkGrid();
      })
      .catch(() => {
        this.error.set('廣場地圖載入失敗。');
      });

    this.zone.runOutsideAngular(() => {
      this.loop = new GameLoop({
        fixedStepMs: 1000 / 30,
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

  protected interactNpc(npcId: string): void {
    switch (npcId) {
      case 'smith': this.openDialog('Herrero Hollgrehenn', 'blacksmithTpl'); break;
      case 'jeweler': this.openDialog('Joyero', 'jewelerTpl'); break;
      case 'festival': this.openDialog('Anfitriona del Festival', 'festivalTpl'); break;
      case 'librarian': this.openDialog('Wiki', 'wikiTpl'); break;
      case 'captain': this.openDialog('Capitán de expediciones', 'stageSelectTpl'); break;
      case 'tower': this.openDialog('Guardián de la Torre', 'towerkeeperTpl'); break;
      // TODO(t26)：shop（npc_vendor）、petkeeper、stylist、chronicle 的 widget 尚未接線。
      default: break;
    }
  }

  protected openCharacterPanel(): void {
    this.openDialog('Personaje', 'characterPanelTpl');
  }

  protected openOptions(): void {
    this.openDialog('Opciones', 'optionsTpl');
  }

  protected goCharacters(): void {
    void this.router.navigate(['/characters']);
  }

  private resolveCharacter(): CharacterV1 | undefined {
    const id = this.router.url.includes('characterId=')
      ? new URLSearchParams(this.router.url.split('?')[1]).get('characterId')
      : this.characters.activeId();
    if (!id) return undefined;
    return this.characters.read().find((c) => c.id === id);
  }

  private openDialog(title: string, templateName: string): void {
    // 以 TemplateRef 開啟對應 widget；此處用名稱索引，實際模板由 Angular 注入。
    void templateName;
    void this.overlay.openDialog({ title, message: '', actions: [{ id: 'close', label: 'Cerrar' }] });
  }

  private async snapWalkGrid(): Promise<void> {
    if (!this.engine) return;
    const response = await fetch('assets/maps/prontera_plaza/walk.bin');
    if (!response.ok) return;
    const mask = new Uint8Array(await response.arrayBuffer());
    const grid = { width: 128, height: 128, cellSize: 32, mask };
    this.engine.snapToWalkable(grid);
    const snapped = this.engine.snapPoint(grid, this.player.x, this.player.y);
    this.player = snapped;
  }

  private step(): void {
    const engine = this.engine;
    const scene = this.scene;
    const input = this.input;
    if (!engine || !scene || !input) return;

    const now = performance.now();
    const dtSec = this.lastTime ? Math.min(0.1, (now - this.lastTime) / 1000) : 0.016;
    this.lastTime = now;

    const intent = input.readIntent();
    this.moving = intent.move.x !== 0 || intent.move.y !== 0;
    if (this.moving) this.facing = directionFromMove(intent.move.x, intent.move.y);
    this.player = engine.step(this.player, intent.move, PLAYER_SPEED, dtSec);
    this.camera = {
      angle: this.camera.angle + intent.camera.rotate,
      zoom: Math.min(CAMERA_LIMITS.maxZoom, Math.max(CAMERA_LIMITS.minZoom, this.camera.zoom + intent.camera.zoom)),
    };

    const near = engine.nearNpc(this.player);
    const nearId = near?.id;
    if (nearId !== this.nearNpcId()) {
      this.nearNpcId.set(nearId);
      this.promptLabel.set(nearId ? (plazaNpc(nearId)?.actionLabel ?? 'Hablar') : 'Hablar');
    }
    if (intent.confirm && nearId) {
      this.interactNpc(nearId);
    }
  }

  private render(): void {
    const scene = this.scene;
    if (!scene) return;
    scene.render(this.player, { angle: this.camera.angle, zoom: this.camera.zoom, targetX: this.player.x, targetY: this.player.y }, this.playerPose());
  }

  private playerPose(): { moving: boolean; direction: number } {
    return { moving: this.moving, direction: this.facing };
  }
}
