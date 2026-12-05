import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  NgZone,
  OnDestroy,
  Output,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { GameLoop } from '@shared/lib/game-loop';
import { InputRouter } from '@shared/lib/input';
import { fetchAssetManifest } from '@shared/lib/assets';
import type { AssetManifest } from '@shared/lib/assets';
import { CAMERA_LIMITS } from '@shared/lib/world-renderer';
import { PLAZA_MAP_ID, PLAZA_NPCS, PLAZA_START, plazaNpc } from '../model/npc-registry';
import { plazaRoToWorld, TownEngine } from '../model/town-engine';
import { PlazaScene, directionFromMove } from '../lib/plaza-scene';
import { PlazaHudComponent } from './plaza-hud.component';

const PLAYER_SPEED = 320;

/** 普隆德拉廣場頁面（路由 'town'）。 */
@Component({
  selector: 'app-town',
  imports: [PlazaHudComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="town-root">
      <canvas #battleCanvas class="town-canvas"></canvas>
      <plaza-hud
        [nearNpcId]="nearNpcId()"
        [minimap]="minimapUrl()"
        [promptLabel]="promptLabel()"
        (interact)="interactNpc($event)"
        (characterPanel)="openCharacterPanel.emit()"
        (switchCharacter)="switchCharacter.emit()"
        (options)="openOptions.emit()"
      />
      @if (error()) {
        <div class="town-error">{{ error() }}</div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        height: 100%;
      }
      .town-root {
        position: relative;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #68794f;
      }
      .town-canvas {
        width: 100%;
        height: 100%;
        display: block;
      }
      .town-error {
        position: absolute;
        inset: 0;
        display: grid;
        place-items: center;
        color: #fff;
        background: rgba(0, 0, 0, 0.55);
      }
    `,
  ],
})
export class TownComponent implements AfterViewInit, OnDestroy {
  @ViewChild('battleCanvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input() characterLook: { bodyKey: string; gender: 'm' | 'f' } = { bodyKey: 'swordsman', gender: 'm' };

  @Output() npcInteract = new EventEmitter<string>();
  @Output() openCharacterPanel = new EventEmitter<void>();
  @Output() switchCharacter = new EventEmitter<void>();
  @Output() openOptions = new EventEmitter<void>();

  protected readonly nearNpcId = signal<string | undefined>(undefined);
  protected readonly minimapUrl = signal<string | undefined>(undefined);
  protected readonly promptLabel = signal('對話');
  protected readonly error = signal<string | undefined>(undefined);

  private readonly zone = inject(NgZone);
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

    this.scene = new PlazaScene(canvas, manifest, PLAZA_NPCS, this.characterLook);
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

  protected interactNpc(npcId: string): void {
    this.npcInteract.emit(npcId);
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
      zoom: Math.min(
        CAMERA_LIMITS.maxZoom,
        Math.max(CAMERA_LIMITS.minZoom, this.camera.zoom + intent.camera.zoom),
      ),
    };

    const near = engine.nearNpc(this.player);
    const nearId = near?.id;
    if (nearId !== this.nearNpcId()) {
      this.nearNpcId.set(nearId);
      this.promptLabel.set(nearId ? (plazaNpc(nearId)?.actionLabel ?? '對話') : '對話');
    }
    if (intent.confirm && nearId) {
      this.npcInteract.emit(nearId);
    }
  }

  private render(): void {
    const scene = this.scene;
    if (!scene) return;
    scene.render(this.player, {
      angle: this.camera.angle,
      zoom: this.camera.zoom,
      targetX: this.player.x,
      targetY: this.player.y,
    }, this.playerPose());
  }

  private playerPose(): { moving: boolean; direction: number } {
    return { moving: this.moving, direction: this.facing };
  }
}
