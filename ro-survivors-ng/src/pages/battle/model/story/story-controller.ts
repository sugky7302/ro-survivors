import { CELL_SIZE } from '@shared/lib/world-renderer';
import { buildStoryObjective } from './story-quest.rules';
import {
  CASTLE_OUTSIDE, distance, LOCK_CELLS, LOCK_CHARGE_MS, LOCK_RADIUS, SCENES, storyPoint, SUNKEN_CELLS,
  type Cell, type StoryId, type StoryPoint,
} from './story-data';

type Scene = keyof typeof SCENES;
type Phase = 'explore' | 'prison' | 'ghost' | 'stairs' | 'barrier' | 'locks' | 'cabin' | 'drake' | 'defend' | 'orc' | 'finished';
export type StoryCommand =
  | { readonly type: 'warp'; readonly point: StoryPoint }
  | { readonly type: 'boss'; readonly id: string; readonly point: StoryPoint }
  | { readonly type: 'high-orc-cue'; readonly phase: 'windup' | 'impact'; readonly point: StoryPoint }
  | { readonly type: 'complete' };
export interface StoryMap {
  readonly width: number;
  readonly height: number;
  readonly start: Cell;
  readonly warps?: readonly { readonly from: Cell; readonly to: Cell }[];
}

const CASTLE_DEFEND_MS = 90_000;
const HIGH_ORC_WINDUP_MS = 300;
const HIGH_ORC_RECOVERY_MS = 500;

/** 推進對話、地圖機關與頭目目標。戰鬥頁執行指令。 */
export class StoryController {
  private phase: Phase;
  private scene: Scene | null;
  private line = 0;
  private highOrcCueMs?: number;
  private lastWarp = Number.NEGATIVE_INFINITY;
  private readonly lockPoints: readonly StoryPoint[];
  private readonly activated = new Set<number>();
  private charging = -1;
  private chargeMs = 0;
  private remainingMs = CASTLE_DEFEND_MS;

  readonly width: number;
  readonly height: number;
  readonly spawn: StoryPoint;

  constructor(
    id: StoryId,
    private readonly map: StoryMap,
    private readonly walkable: (x: number, y: number) => boolean,
  ) {
    this.phase = id === 'sunken_story' ? 'explore' : 'defend';
    this.scene = id === 'sunken_story' ? 'shipIntro' : 'castleIntro';
    this.width = map.width * CELL_SIZE;
    this.height = map.height * CELL_SIZE;
    this.spawn = this.safePoint(storyPoint(id === 'sunken_story' ? SUNKEN_CELLS.island : CASTLE_OUTSIDE));
    this.lockPoints = id === 'sunken_story' ? LOCK_CELLS.map((cell) => this.safePoint(storyPoint(cell))) : [];
  }

  get dialogue(): readonly [string, string] | undefined {
    return this.scene && !this.playingHighOrcCue ? SCENES[this.scene][this.line] : undefined;
  }

  get playingHighOrcCue(): boolean {
    return this.highOrcCueMs !== undefined;
  }

  get finished(): boolean {
    return this.phase === 'finished' && !this.scene;
  }

  objective(player: StoryPoint) {
    const targets = this.targets();
    const nearest = [...targets].sort((a, b) => distance(player, a) - distance(player, b))[0];
    return {
      ...buildStoryObjective(this.phase, this.activated.size, this.remainingMs, this.chargeMs, LOCK_CHARGE_MS),
      target: nearest,
    };
  }

  targets(): readonly StoryPoint[] {
    switch (this.phase) {
      case 'explore':
      case 'stairs': return [storyPoint(SUNKEN_CELLS.stairs)];
      case 'prison': return [storyPoint(SUNKEN_CELLS.prison)];
      case 'barrier': return [storyPoint(SUNKEN_CELLS.barrier)];
      case 'locks': return this.lockPoints.filter((_, index) => !this.activated.has(index));
      case 'cabin': return [storyPoint(SUNKEN_CELLS.drake)];
      default: return [];
    }
  }

  warpTargets(): readonly StoryPoint[] {
    if (this.scene) return [];
    return this.map.warps?.flatMap(({ from }, i) => this.warpOpen(i) ? [storyPoint(from)] : []) ?? [];
  }

  advance(player: StoryPoint): StoryCommand | undefined {
    if (!this.scene || this.playingHighOrcCue) return;
    if (++this.line < SCENES[this.scene].length) {
      if (this.scene === 'castleBoss' && this.line === 1) {
        this.highOrcCueMs = 0;
        return {
          type: 'high-orc-cue', phase: 'windup',
          point: this.safePoint({ x: player.x - 1.2 * CELL_SIZE, y: player.y + 3.8 * CELL_SIZE }),
        };
      }
      // 婚禮揭露身分與打向國王都沿用既有的頭目演出指令。
      if (this.scene === 'castleIntro' && (this.line === 2 || this.line === 3)) return this.boss('orc_hero', player);
      return;
    }
    const scene = this.scene;
    this.scene = null;
    if (scene === 'shipIntro') return { type: 'warp', point: this.safePoint(storyPoint(SUNKEN_CELLS.entrance)) };
    if (scene === 'castleIntro') return { type: 'warp', point: this.safePoint(storyPoint(this.map.start)) };
    if (scene === 'ghost') return this.boss('ghostring', player);
    if (scene === 'drake') return this.boss('drake', player);
    if (scene === 'castleBoss') return this.boss('high_orc', player);
    if (this.finished) return { type: 'complete' };
    return undefined;
  }

  tick(player: StoryPoint, elapsedMs: number, dtMs: number): StoryCommand | undefined {
    if (this.highOrcCueMs !== undefined) {
      const previous = this.highOrcCueMs;
      const now = previous + dtMs;
      this.highOrcCueMs = now >= HIGH_ORC_WINDUP_MS + HIGH_ORC_RECOVERY_MS ? undefined : now;
      if (previous < HIGH_ORC_WINDUP_MS && now >= HIGH_ORC_WINDUP_MS) {
        return { type: 'high-orc-cue', phase: 'impact', point: { x: player.x, y: player.y - 30 } };
      }
      return;
    }
    if (this.scene) return;
    switch (this.phase) {
      case 'explore':
        if (distance(player, storyPoint(SUNKEN_CELLS.stairs)) <= 12 * 32) this.open('kidnap', 'prison');
        break;
      case 'prison':
        if (distance(player, storyPoint(SUNKEN_CELLS.prison)) <= 5 * 32) this.open('ghost', 'ghost');
        break;
      case 'barrier':
        if (distance(player, storyPoint(SUNKEN_CELLS.barrier)) <= 5 * 32) this.open('barrier', 'locks');
        break;
      case 'locks': this.charge(player, dtMs); break;
      case 'cabin':
        if (distance(player, storyPoint(SUNKEN_CELLS.drake)) <= 5 * 32) this.open('drake', 'drake');
        break;
      case 'defend':
        this.remainingMs = Math.max(0, CASTLE_DEFEND_MS - elapsedMs);
        if (this.remainingMs === 0) this.open('castleBoss', 'orc');
        break;
    }
    if (this.scene || elapsedMs - this.lastWarp < 650) return;
    const warp = this.map.warps?.find(({ from }, index) =>
      this.warpOpen(index) && distance(player, storyPoint(from)) < 1.55 * 32);
    if (!warp) return;
    this.lastWarp = elapsedMs;
    if (this.phase === 'stairs' && warp === this.map.warps?.[14]) this.phase = 'barrier';
    return { type: 'warp', point: this.safePoint(storyPoint(warp.to)) };
  }

  defeated(id: string): void {
    if (id === 'ghostring' && this.phase === 'ghost') this.open('rescue', 'stairs');
    if (id === 'drake' && this.phase === 'drake') this.open('shipEnd', 'finished');
    if (id === 'high_orc' && this.phase === 'orc') this.open('castleEnd', 'finished');
  }

  private warpOpen(index: number): boolean {
    if (this.phase === 'finished') return false;
    const belowDeck = this.phase === 'barrier' || this.phase === 'locks' ||
      this.phase === 'cabin' || this.phase === 'drake';
    if (index === 14) return this.phase === 'stairs' || belowDeck;
    if (index === 21) return belowDeck;
    if (index < 21) return true;
    if (index >= 30) return this.phase === 'cabin' || this.phase === 'drake';
    return this.phase === 'locks' || this.phase === 'cabin' || this.phase === 'drake';
  }

  private charge(player: StoryPoint, dtMs: number): void {
    const index = this.lockPoints.findIndex((point, i) => !this.activated.has(i) && distance(player, point) <= LOCK_RADIUS);
    if (index !== this.charging) this.chargeMs = 0;
    this.charging = index;
    if (index < 0) return;
    this.chargeMs += dtMs;
    if (this.chargeMs + 0.001 < LOCK_CHARGE_MS) return;
    this.activated.add(index);
    this.chargeMs = 0;
    if (this.activated.size === this.lockPoints.length) this.open('open', 'cabin');
  }

  private open(scene: Scene, phase: Phase): void {
    this.scene = scene;
    this.line = 0;
    this.phase = phase;
  }

  private boss(id: string, player: StoryPoint): StoryCommand {
    return { type: 'boss', id, point: this.safePoint({ x: player.x + 96, y: player.y - 48 }) };
  }

  private safePoint(point: StoryPoint): StoryPoint {
    if (this.walkable(point.x, point.y)) return point;
    for (let radius = 16; radius <= 256; radius += 16) {
      for (let direction = 0; direction < 8; direction++) {
        const angle = direction * Math.PI / 4;
        const x = point.x + radius * Math.cos(angle);
        const y = point.y + radius * Math.sin(angle);
        if (this.walkable(x, y)) return { x, y };
      }
    }
    return point;
  }
}
