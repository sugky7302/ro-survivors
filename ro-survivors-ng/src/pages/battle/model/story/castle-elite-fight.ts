import { CELL_SIZE } from '@shared/lib/world-renderer';
import type { BattleBossAreaFx, BattleEvent } from '../battle-state';
import { createMulberry32 } from '../deterministic-rng';
import type { StoryPoint } from './story-data';

/** 城堡劇情中協助玩家的精銳角色。 */
export const EliteRole = {
  Paladin: 'paladin',
  Professor: 'professor',
  HighPriest: 'high_priest',
  Sniper: 'sniper',
} as const;
/** 由 EliteRole 常數取得劇情角色識別碼。 */
export type EliteRole = (typeof EliteRole)[keyof typeof EliteRole];
type OrcKind = 'high_orc' | 'orc_warrior' | 'orc_lady';
type ActorKind = EliteRole | OrcKind;
type ActorAction = 'idle' | 'attack' | 'cast' | 'hurt' | 'die';
type Line = readonly [string, string];

export interface CastleActor extends StoryPoint {
  readonly id: string;
  readonly kind: ActorKind;
  readonly facingX: number;
  readonly facingY: number;
  readonly action: ActorAction;
  readonly actionMs: number;
}

export interface CastleCamera {
  readonly eye: StoryPoint;
  readonly target: StoryPoint;
  readonly height: number;
  readonly fov: number;
}

export interface CastleSceneFrame {
  readonly actors: readonly CastleActor[];
  readonly camera?: CastleCamera;
  readonly player?: StoryPoint;
}

interface ActorState {
  readonly id: string;
  readonly kind: ActorKind;
  readonly point: StoryPoint;
  lookAt: StoryPoint;
  action: ActorAction;
  since: number;
}

interface Beat {
  readonly at: number;
  readonly run: () => void;
}

const ELITE_DIALOGUE = {
  sniper: ['Nadia', 'Seis orcos y uno grande. Me quedo con los de la izquierda.'],
  priest: ['Padre Matthias', 'Aguanta. Odín todavía no ha terminado contigo.'],
  paladin: ['Sir Aldric', '¡Ahora, todos a la vez!'],
} as const satisfies Record<string, Line>;

// main I8.eliteFight @522759。從 Sniper 對話結束起算，對話等待不計入。
const HANDOFF_MS = 9960;
const RIGHT_STRIKE_MS = 1930;
const METEOR_MS = 7660;
const DUEL_SHAKE_MS = 6960;
const SIGNUM_MS = 9560;
const STORY_TILE = CELL_SIZE / 2;
const SHOTS = {
  left: [-16, 18, 7, -4, 5, 40],
  right: [16, 18, 7, 4, 5, 40],
  duel: [-12, 7, 4.4, -2, 6, 36],
  finale: [16, 26, 10, -1, 6, 40],
} as const;

export class CastleEliteFight {
  private elapsedMs = 0;
  private nextBeat = 0;
  private line: Line | undefined = ELITE_DIALOGUE.sniper;
  private camera: CastleCamera;
  private readonly actors: readonly ActorState[];
  private readonly beats: readonly Beat[];
  private readonly rng = createMulberry32(0x525902);

  constructor(
    private readonly player: StoryPoint,
    place: (point: StoryPoint) => StoryPoint,
    private readonly emit: (event: BattleEvent) => void,
  ) {
    const highOrc = this.createActor('high_orc', 'high_orc', place(this.offset(-1.2, 3.8)));
    const paladin = this.createActor('paladin', EliteRole.Paladin, place(this.offset(-3.6, 5.6)));
    const professor = this.createActor('professor', EliteRole.Professor, place(this.offset(-5.5, 6.5)));
    const priest = this.createActor('high_priest', EliteRole.HighPriest, place(this.offset(2.5, 1.5)));
    const sniper = this.createActor('sniper', EliteRole.Sniper, place(this.offset(6, 7)));
    const guards = Array.from({ length: 6 }, (_, index) => {
      const angle = Math.PI * (1.15 + 0.7 * index / 5);
      const kind = index % 2 === 0 ? 'orc_warrior' : 'orc_lady';
      return this.createActor('guard-' + index, kind, place(this.offset(5.5 * Math.cos(angle), -4.5 * Math.sin(angle))));
    });

    this.actors = [highOrc, paladin, professor, priest, sniper, ...guards];
    for (const actor of [paladin, professor, priest, sniper]) actor.lookAt = highOrc.point;
    for (const guard of guards) guard.lookAt = professor.point;
    this.camera = this.over(sniper.point, guards[0]?.point ?? highOrc.point);
    this.beats = this.createBeats(highOrc, paladin, professor, priest, sniper, guards);
  }

  get dialogue(): Line | undefined { return this.line; }

  get frame(): CastleSceneFrame {
    return {
      actors: this.actors.map((actor) => {
        const elapsed = this.elapsedMs - actor.since;
        const held = actor.action === 'die' || (actor.kind === 'high_orc' && actor.action === 'attack');
        const action = held || elapsed < 300 ? actor.action : 'idle';
        return {
          id: actor.id, kind: actor.kind, ...actor.point, action, actionMs: elapsed,
          facingX: actor.lookAt.x - actor.point.x, facingY: actor.lookAt.y - actor.point.y,
        };
      }),
      camera: this.camera,
      player: this.player,
    };
  }

  advanceDialogue(): void {
    if (!this.line) return;
    this.line = undefined;
    this.tick(0);
  }

  tick(dtMs: number): boolean {
    if (this.line) return false;
    const end = Math.min(HANDOFF_MS, this.elapsedMs + dtMs);
    while (this.nextBeat < this.beats.length) {
      const beat = this.beats[this.nextBeat]!;
      if (beat.at > end) break;
      this.nextBeat += 1;
      this.elapsedMs = beat.at;
      beat.run();
      if (this.line) return false;
    }
    this.elapsedMs = end;
    return end === HANDOFF_MS;
  }

  private createBeats(
    boss: ActorState, paladin: ActorState, professor: ActorState, priest: ActorState, sniper: ActorState,
    guards: readonly ActorState[],
  ): readonly Beat[] {
    const left = guards.filter(({ point }) => point.x < this.player.x);
    const right = guards.filter(({ point }) => point.x >= this.player.x);
    const leftCenter = this.centerOf(left);
    const rightCenter = this.centerOf(right);
    const beats: Beat[] = [];
    const cue = (at: number, run: () => void) => beats.push({ at, run });
    const repeat = (at: number, count: number, step: number, run: (index: number) => void) => {
      for (let i = 0; i < count; i++) cue(at + step * i, () => run(i));
    };

    cue(0, () => this.cut('left'));
    repeat(0, 3, 160, () => {
      this.act(sniper, 'cast', leftCenter);
      this.sound('hit_arrow', 0.6, 3);
      for (const target of left) {
        this.effect(target.point, 'arrows', 24);
        this.hit(target);
      }
    });
    cue(480, () => {
      this.act(sniper, 'attack', leftCenter);
      this.sound('hit_arrow', 0.8, 2);
      this.arrow(sniper.point, {
        x: sniper.point.x + (leftCenter.x - sniper.point.x) * 2.2,
        y: sniper.point.y + (leftCenter.y - sniper.point.y) * 2.2,
      }, 450);
    });
    cue(730, () => {
      for (const target of left) {
        this.effect(target.point, 'slash', 22);
        this.act(target, 'die');
      }
    });
    cue(1230, () => {
      this.camera = this.over(professor.point, right[0]?.point ?? boss.point);
      this.act(professor, 'cast', right[0]?.point ?? rightCenter);
      this.effect(professor.point, 'sound', 42);
      this.sound('ef_beginspell', 0.6);
    });
    cue(RIGHT_STRIKE_MS, () => {
      this.cut('right');
      this.sound('magician_thunderstorm', 0.8);
    });
    repeat(RIGHT_STRIKE_MS, 14, 160, (index) => {
      const angle = this.rng() * 2 * Math.PI;
      const distance = this.rng() * 3.5 * STORY_TILE;
      const point = { x: rightCenter.x + Math.cos(angle) * distance, y: rightCenter.y + Math.sin(angle) * distance };
      this.sound('ef_lightbolt', 0.25, 2);
      this.str(point, 'str_lightning', 45);
      if (index % 3 === 0) for (const target of right) this.act(target, 'hurt');
    });
    cue(4170, () => { for (const target of right) this.act(target, 'die'); });
    cue(4570, () => {
      this.camera = this.over(priest.point, this.player);
      this.act(priest, 'cast', this.player);
      this.sound('heal', 0.6);
      this.effect(this.player, 'rose', 60);
    });
    cue(5070, () => {
      this.sound('ef_angelus', 0.5);
      this.str(this.player, 'str_angelus', 52);
      this.line = ELITE_DIALOGUE.priest;
    });
    cue(5070, () => {
      this.cut('duel');
      this.act(paladin, 'cast', boss.point);
      this.act(boss, 'idle', paladin.point);
      this.sound('ef_endure', 0.5);
      this.str(paladin.point, 'str_guardstance', 48);
    });
    cue(5670, () => {
      this.act(paladin, 'cast', boss.point);
      this.sound('ef_shieldpress', 0.6);
      this.emit({
        type: 'boss_area_fx', style: 'guards',
        area: {
          kind: 'cone', ...paladin.point, radius: 3 * STORY_TILE,
          angle: Math.atan2(boss.point.y - paladin.point.y, boss.point.x - paladin.point.x), halfAngle: 0.25,
        },
      });
      this.effect(boss.point, 'guards', 54);
      this.hit(boss);
    });
    repeat(6170, 2, 120, () => {
      this.act(paladin, 'attack', boss.point);
      this.sound('hit_sword', 0.7, 2);
      this.str(boss.point, 'str_cross', 36);
      this.hit(boss);
    });
    cue(6710, () => this.act(boss, 'attack', paladin.point));
    cue(DUEL_SHAKE_MS, () => {
      this.act(paladin, 'hurt');
      this.sound('ef_shieldpress', 0.7);
      this.effect({ x: paladin.point.x, y: paladin.point.y - 30 }, 'guards', 48);
      this.emit({ type: 'shake', durationMs: 250, magnitude: 4 });
    });
    cue(7360, () => {
      this.act(boss, 'idle');
      this.camera = this.over(paladin.point, boss.point);
      this.line = ELITE_DIALOGUE.paladin;
    });
    cue(7360, () => {
      this.cut('finale');
      this.act(sniper, 'attack', boss.point);
      professor.lookAt = priest.lookAt = boss.point;
      this.sound('hit_arrow', 0.8, 2);
      this.arrow(sniper.point, boss.point, 300);
    });
    cue(METEOR_MS, () => {
      this.hit(boss);
      this.act(professor, 'cast', boss.point);
      this.sound('meteor', 0.7);
    });
    repeat(METEOR_MS, 5, 200, (index) => {
      const point = {
        x: boss.point.x + (this.rng() - 0.5) * 2.5 * STORY_TILE,
        y: boss.point.y + (this.rng() - 0.5) * 2.5 * STORY_TILE,
      };
      this.str(point, 'str_meteor' + (1 + Math.floor(this.rng() * 4)), 75);
      if (index % 2 === 0) this.act(boss, 'hurt');
    });
    cue(8660, () => {
      this.act(priest, 'cast', boss.point);
      this.sound('magnus', 0.7);
    });
    repeat(8660, 3, 300, () => {
      this.str(boss.point, 'str_cross', 58);
      this.act(boss, 'hurt');
    });
    cue(SIGNUM_MS, () => {
      this.act(paladin, 'cast', boss.point);
      this.sound('ef_signum', 0.8);
      this.emit({
        type: 'boss_area_fx', style: 'gold',
        area: { kind: 'ring', ...paladin.point, radius: 4 * STORY_TILE, innerRadius: 3.65 * STORY_TILE },
      });
      this.str(paladin.point, 'str_cross', 4 * STORY_TILE);
      this.emit({ type: 'shake', durationMs: 500, magnitude: 8 });
    });
    return beats;
  }

  private createActor(id: string, kind: ActorKind, point: StoryPoint): ActorState {
    return { id, kind, point, action: 'idle', lookAt: this.player, since: 0 };
  }

  private act(actor: ActorState, action: ActorAction, target = actor.lookAt): void {
    actor.action = action;
    actor.since = this.elapsedMs;
    actor.lookAt = target;
  }

  private hit(target: ActorState): void {
    this.act(target, 'hurt');
    this.effect(target.point, 'slash', 26);
  }

  private arrow(from: StoryPoint, toward: StoryPoint, durationMs: number): void {
    this.emit({ type: 'castle_arrow', ...from, targetX: toward.x, targetY: toward.y, durationMs });
  }

  private str(point: StoryPoint, strKey: string, radius: number): void {
    this.emit({ type: 'castle_str', ...point, strKey, radius });
  }

  private effect(point: StoryPoint, style: BattleBossAreaFx, radius: number): void {
    this.emit({ type: 'boss_area_fx', area: { kind: 'circle', ...point, radius }, style });
  }

  private sound(sound: string, volume: number, limit?: number): void {
    this.emit({ type: 'sfx', sound, volume, limit });
  }

  private offset(x: number, y: number): StoryPoint {
    return { x: this.player.x + x * STORY_TILE, y: this.player.y + y * STORY_TILE };
  }

  private cut(shot: keyof typeof SHOTS): void {
    const [eyeX, eyeY, height, targetX, targetY, fov] = SHOTS[shot];
    this.camera = { eye: this.offset(eyeX, eyeY), target: this.offset(targetX, targetY), height: height * CELL_SIZE, fov: fov * 1.45 };
  }

  // main over @529185。沿對話演員肩後看向對象。
  private over(actor: StoryPoint, toward: StoryPoint): CastleCamera {
    const dx = actor.x - toward.x;
    const dy = actor.y - toward.y;
    const length = Math.hypot(dx, dy) || 1;
    return {
      eye: {
        x: actor.x + (dx * 7.5 - dy * 2.2) * STORY_TILE / length,
        y: actor.y + (dy * 7.5 + dx * 2.2) * STORY_TILE / length,
      },
      target: { x: (actor.x + toward.x) / 2, y: (actor.y + toward.y) / 2 },
      height: 4.6 * CELL_SIZE,
      fov: 40 * 1.45,
    };
  }

  private centerOf(actors: readonly ActorState[]): StoryPoint {
    if (actors.length === 0) return this.player;
    return {
      x: actors.reduce((sum, actor) => sum + actor.point.x, 0) / actors.length,
      y: actors.reduce((sum, actor) => sum + actor.point.y, 0) / actors.length,
    };
  }
}
