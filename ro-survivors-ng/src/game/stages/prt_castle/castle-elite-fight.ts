import type { BattleBossAreaFx } from '../../events/combat';
import type { BattleEvent } from '../../events/battle-event';
import { createMulberry32 } from '@engine';
import type { StoryActorAction, StoryCamera, StoryFrame } from '../../presentation/story-frame';
import { CELL_SIZE, type StoryPoint } from '../../story/story-data';

/** 城堡劇情中協助玩家的精銳角色。 */
export const EliteRole = {
  Paladin: 'paladin',
  Professor: 'professor',
  HighPriest: 'high_priest',
  Sniper: 'sniper',
} as const;
/** 由 EliteRole 常數取得劇情角色識別碼。 */
export type EliteRole = (typeof EliteRole)[keyof typeof EliteRole];
const OrcKind = {
  HighOrc: 'high_orc',
  OrcWarrior: 'orc_warrior',
  OrcLady: 'orc_lady',
} as const;

/** 城堡過場所用的三種獸人素材角色。 */
type OrcKind = (typeof OrcKind)[keyof typeof OrcKind];
/** 限定演員使用本段已預熱的素材。 */
type ActorKind = EliteRole | OrcKind;
/** 保存精銳演員目前等待確認的台詞。 */
type Line = readonly [string, string];

/** 保存單一演員的站位、視線及動作起點。 */
interface ActorState {
  readonly id: string;
  readonly kind: ActorKind;
  readonly point: StoryPoint;
  lookAt: StoryPoint;
  action: StoryActorAction;
  since: number;
}

/** 將一組同時發生的演出動作排入過場時鐘。 */
interface Beat {
  readonly at: number;
  readonly run: () => void;
}

const ELITE_DIALOGUE = {
  sniper: ['battle.story.castleElite.nadia', 'battle.story.castleElite.nadiaLine'],
  priest: ['battle.story.castleElite.matthias', 'battle.story.castleElite.matthiasLine'],
  paladin: ['battle.story.castleElite.aldric', 'battle.story.castleElite.aldricLine'],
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

/** 依過場時鐘排程精銳合擊，對話等待期間保留最後一個鏡位。 */
export class CastleEliteFight {
  private elapsedMs = 0;
  private nextBeat = 0;
  private line: Line | undefined = ELITE_DIALOGUE.sniper;
  private camera: StoryCamera;
  private readonly actors: readonly ActorState[];
  private readonly beats: readonly Beat[];
  private readonly rng = createMulberry32(0x525902);

  /** 建立本場演員與演出排程，依提供的可走點查詢定位。 */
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

  /** 回傳阻擋過場時鐘的對話。 */
  get dialogue(): Line | undefined { return this.line; }

  /** 以目前的過場時間產生演員姿態和鏡頭。 */
  get frame(): StoryFrame {
    return {
      actors: this.actors.map((actor) => {
        const elapsed = this.elapsedMs - actor.since;
        const held = actor.action === 'die' || (actor.kind === OrcKind.HighOrc && actor.action === 'attack');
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

  /** 確認演員台詞，讓下一步繼續計時。 */
  advanceDialogue(): void {
    if (!this.line) return;
    this.line = undefined;
    this.tick(0);
  }

  /** 消費這一步到期的演出動作，結尾完成時交回戰鬥。 */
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

  /** 按同一時間排序並保留同時 cue 的原始先後。 */
  private createBeats(
    boss: ActorState, paladin: ActorState, professor: ActorState, priest: ActorState, sniper: ActorState,
    guards: readonly ActorState[],
  ): readonly Beat[] {
    const left = guards.filter(({ point }) => point.x < this.player.x);
    const right = guards.filter(({ point }) => point.x >= this.player.x);
    const leftCenter = this.centerOf(left);
    const rightCenter = this.centerOf(right);
    const beats: Beat[] = [];
    /** 相同時刻的動作依排入順序執行。 */
    const cue = (at: number, run: () => void) => beats.push({ at, run });
    /** 以固定間隔排入連擊，保留每擊的序號。 */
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

  /** 在過場座標建立尚未開始動作的演員。 */
  private createActor(id: string, kind: ActorKind, point: StoryPoint): ActorState {
    return { id, kind, point, action: 'idle', lookAt: this.player, since: 0 };
  }

  /** 從目前過場時間重設演員動作及方向。 */
  private act(actor: ActorState, action: StoryActorAction, target = actor.lookAt): void {
    actor.action = action;
    actor.since = this.elapsedMs;
    actor.lookAt = target;
  }

  /** 呈現命中與斬擊特效，供下一影格消費。 */
  private hit(target: ActorState): void {
    this.act(target, 'hurt');
    this.effect(target.point, 'slash', 26);
  }

  /** 以世界座標送出箭矢軌跡。 */
  private arrow(from: StoryPoint, toward: StoryPoint, durationMs: number): void {
    this.emit({ type: 'castle_arrow', ...from, targetX: toward.x, targetY: toward.y, durationMs });
  }

  /** 以世界座標送出 STR 特效。 */
  private str(point: StoryPoint, strKey: string, radius: number): void {
    this.emit({ type: 'castle_str', ...point, strKey, radius });
  }

  /** 交付以世界座標對齊的地面效果。 */
  private effect(point: StoryPoint, style: BattleBossAreaFx, radius: number): void {
    this.emit({ type: 'boss_area_fx', area: { kind: 'circle', ...point, radius }, style });
  }

  /** 將過場音效排入與畫面相同的事件序列。 */
  private sound(sound: string, volume: number, limit?: number): void {
    this.emit({ type: 'sfx', sound, volume, limit });
  }

  /** 從精銳戰中心換算場景格座標。 */
  private offset(x: number, y: number): StoryPoint {
    return { x: this.player.x + x * STORY_TILE, y: this.player.y + y * STORY_TILE };
  }

  /** 切到以玩家演出位置為基準的固定鏡位。 */
  private cut(shot: keyof typeof SHOTS): void {
    const [eyeX, eyeY, height, targetX, targetY, fov] = SHOTS[shot];
    this.camera = { eye: this.offset(eyeX, eyeY), target: this.offset(targetX, targetY), height: height * CELL_SIZE, fov: fov * 1.45 };
  }

  // main over @529185。沿對話演員肩後看向對象。
  /** 由演員站位與視線算出過肩鏡位。 */
  private over(actor: StoryPoint, toward: StoryPoint): StoryCamera {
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

  /** 取得一組護衛的中心，供演出瞄準。 */
  private centerOf(actors: readonly ActorState[]): StoryPoint {
    if (actors.length === 0) return this.player;
    return {
      x: actors.reduce((sum, actor) => sum + actor.point.x, 0) / actors.length,
      y: actors.reduce((sum, actor) => sum + actor.point.y, 0) / actors.length,
    };
  }
}
