import { planMonsterSplit } from '@entities/monster';
import type { BattleBossArea, BattleEvent, BattleMapBounds, BattleMonsterState } from '../battle-state';
import { createMulberry32 } from '../deterministic-rng';
import { nearestWalkablePoint } from '../nearest-walkable';
import type { RuntimeMonster } from '../wave-spawner';
import { BOSS_CAST_SOUNDS, bossAttackDefinitions, type BossAttack, type BossCast, type Impact, type Point } from './catalog';
import { isInsideBossArea } from './geometry';

interface BossAttackHost {
  readonly nowMs: number;
  readonly bounds: BattleMapBounds;
  readonly gcdMultiplier: number;
  readonly cadence: number;
  readonly allowSummons: boolean;
  target(): Point | undefined;
  hurt(damage: number): void;
  emit(event: BattleEvent): void;
  spawn(defId: string, x: number, y: number): boolean;
}

type Warning = BattleBossArea & {
  readonly id: number;
  readonly endsAt: number;
  readonly totalMs: number;
  readonly fx: string;
};
type BossView = Pick<BattleMonsterState, 'bossTelegraphs' | 'bossElevation' | 'bossAttackAnimMs'>;
type ScheduledAction = { readonly at: number; readonly run: () => void };
type Motion = {
  readonly from: Point;
  readonly to: Point;
  readonly start: number;
  readonly end: number;
  readonly kind: 'jump' | 'dash';
};

interface Brain {
  readonly attacks: readonly BossAttack[];
  readonly readyAt: number[];
  readonly pending: ScheduledAction[];
  readonly warnings: Warning[];
  globalReadyAt: number;
  lockedUntil: number;
  animStart: number;
  motion?: Motion;
  elevation: number;
}

function clampToMap(bounds: BattleMapBounds, point: Point): Point {
  return {
    x: Math.max(24, Math.min(bounds.width - 24, point.x)),
    y: Math.max(24, Math.min(bounds.height - 24, point.y)),
  };
}

function controlled(monster: RuntimeMonster): boolean {
  const { stunMs, freezeMs, petrifyMs } = monster.statuses;
  return stunMs > 0 || freezeMs > 0 || petrifyMs > 0;
}

function advanceMotion(monster: RuntimeMonster, brain: Brain, bounds: BattleMapBounds, now: number): void {
  const motion = brain.motion;
  if (!motion || now < motion.start) return;
  const progress = Math.min(1, (now - motion.start) / (motion.end - motion.start));
  const next = clampToMap(bounds, {
    x: motion.from.x + (motion.to.x - motion.from.x) * progress,
    y: motion.from.y + (motion.to.y - motion.from.y) * progress,
  });
  if (motion.kind === 'jump' || !bounds.isWalkable || bounds.isWalkable(next.x, next.y)) {
    monster.x = next.x;
    monster.y = next.y;
  } else if (bounds.isWalkable(next.x, monster.y)) {
    monster.x = next.x;
  } else if (bounds.isWalkable(monster.x, next.y)) {
    monster.y = next.y;
  }
  brain.elevation = motion.kind === 'jump' && progress < 1 ? Math.sin(Math.PI * progress) * 110 : 0;
  if (progress === 1) brain.motion = undefined;
}

/** 原作 $p：每隻頭目維護獨立的冷卻、施放鎖及尚未結算的招式。 */
export class BossAttackController {
  private brains = new WeakMap<RuntimeMonster, Brain>();
  private rng = createMulberry32(0);
  private nextWarning = 1;

  reset(seed: number): void {
    this.brains = new WeakMap();
    this.rng = createMulberry32(seed ^ 0xb055a77a);
    this.nextWarning = 1;
  }

  cancel(monster: RuntimeMonster): void {
    this.brains.delete(monster);
  }

  view(monster: RuntimeMonster, now: number): BossView | undefined {
    const brain = this.brains.get(monster);
    if (monster.dead || !brain) return undefined;
    const animMs = now - brain.animStart;
    return {
      bossTelegraphs: brain.warnings.map(({ endsAt, ...warning }) => ({
        ...warning,
        remainingMs: Math.max(0, endsAt - now),
      })),
      bossElevation: brain.elevation,
      bossAttackAnimMs: animMs < 500 ? animMs : undefined,
    };
  }

  /** 回傳是否暫停通用移動與攻擊。 */
  update(monster: RuntimeMonster, host: BossAttackHost): boolean {
    if (monster.dead) {
      this.cancel(monster);
      return false;
    }
    if (monster.tier === 'normal') return false;
    const now = host.nowMs;
    let brain = this.brains.get(monster);
    if (!brain) {
      const attacks = bossAttackDefinitions(monster.defId).filter((attack) => host.allowSummons || !attack.summon);
      if (!attacks.length) return false;
      const born = Math.min(now, monster.bornAtSec * 1000);
      brain = {
        attacks,
        readyAt: attacks.map(() => born + this.rng() * 3000),
        pending: [],
        warnings: [],
        globalReadyAt: born + 2500,
        lockedUntil: 0,
        animStart: -Infinity,
        elevation: 0,
      };
      this.brains.set(monster, brain);
    }

    this.advance(monster, brain, host);
    if (monster.dead) return false;
    if (now < brain.lockedUntil) return true;
    const target = host.target();
    if (!target || controlled(monster) || monster.telegraph || now < brain.globalReadyAt) return false;
    const distance = Math.hypot(target.x - monster.x, target.y - monster.y);
    const ready = brain.attacks.flatMap((attack, i) => (
      now >= brain.readyAt[i]! && distance <= attack.range ? [i] : []
    ));
    if (!ready.length) return false;
    const index = ready[Math.floor(this.rng() * ready.length)]!;
    const attack = brain.attacks[index]!;
    brain.readyAt[index] = now + attack.cooldownMs / host.cadence;
    brain.globalReadyAt = now + (monster.tier === 'mvp' ? 2200 : 3000)
      * host.gcdMultiplier * monster.bossBrainHaste / host.cadence;
    host.emit({ type: 'boss_cast', monsterId: monster.id, nameKey: attack.nameKey });
    const sound = BOSS_CAST_SOUNDS.get(monster.defId);
    if (sound) host.emit({ type: 'sfx', sound, volume: 0.45, limit: 2 });
    const lockMs = this.cast(monster, brain, host, attack, target);
    brain.lockedUntil = now + lockMs;
    this.advance(monster, brain, host);
    return lockMs > 0;
  }

  private advance(monster: RuntimeMonster, brain: Brain, host: BossAttackHost): void {
    while (!monster.dead && brain.pending[0] && brain.pending[0].at <= host.nowMs) {
      const action = brain.pending.shift()!;
      advanceMotion(monster, brain, host.bounds, action.at);
      action.run();
    }
    if (!monster.dead) advanceMotion(monster, brain, host.bounds, host.nowMs);
  }

  private cast(monster: RuntimeMonster, brain: Brain, host: BossAttackHost, attack: BossAttack, target: Point): number {
    const rng = createMulberry32(Math.floor(this.rng() * 0x80000000));
    let at = host.nowMs;
    // 延遲動作需要這一幀的玩家座標。位置、存活狀態與輸出由 host 查詢。
    const effect = (point: Point, radius: number, impact: Impact) => {
      if (impact.fx) {
        host.emit({ type: 'fx', ...point, radius, fx: impact.fx, strKey: impact.fx, durationMs: 400 });
      }
      if (impact.sound) {
        host.emit({ type: 'sfx', sound: impact.sound, volume: impact.volume, limit: impact.limit });
      }
      if (impact.shake) host.emit({ type: 'shake', ...impact.shake });
    };
    const schedule = (delayMs: number, run: () => void) => {
      const time = at + delayMs;
      brain.pending.push({
        at: time,
        run: () => {
          at = time;
          run();
        },
      });
      brain.pending.sort((first, second) => first.at - second.at);
    };
    const cast: BossCast = {
      rng,
      origin: () => ({ x: monster.x, y: monster.y }),
      aim: () => host.target() ?? target,
      face: (point) => {
        if (point.x !== monster.x) monster.facingX = point.x > monster.x ? 1 : -1;
      },
      attack: () => { brain.animStart = at; },
      at: schedule,
      warn: (area, windupMs, multiplier, impact, onImpact) => {
        const id = this.nextWarning++;
        brain.warnings.push({ ...area, id, endsAt: at + windupMs, totalMs: windupMs, fx: impact?.fx ?? '' });
        schedule(windupMs, () => {
          const index = brain.warnings.findIndex((warning) => warning.id === id);
          brain.warnings.splice(index, 1);
          if (onImpact) onImpact();
          const player = host.target();
          if (impact?.areaFx) host.emit({ type: 'boss_area_fx', area, style: impact.areaFx });
          if (impact) effect(area, area.radius, impact);
          if (player && isInsideBossArea(area, player.x, player.y)) host.hurt(monster.damage * multiplier);
        });
      },
      move: (from, to, delayMs, durationMs, kind) => {
        brain.motion = { from, to, start: at + delayMs, end: at + delayMs + durationMs, kind };
      },
      effect,
      bubble: (from, to, radius, durationMs) => {
        host.emit({ type: 'boss_bubble', ...from, targetX: to.x, targetY: to.y, radius, durationMs });
      },
      summon: (spec) => {
        const spawns = planMonsterSplit({
          spec,
          originX: monster.x,
          originY: monster.y,
          // createRuntimeMonster 已依戰鬥時間加成 HP。
          waveTimeSec: 0,
          mobHpMult: 1,
          rng,
          clampWalkable: (x, y) => {
            const next = clampToMap(host.bounds, { x, y });
            const { isWalkable, width, height } = host.bounds;
            const point = isWalkable ? nearestWalkablePoint(isWalkable, width, height, next.x, next.y) : next;
            return [point.x, point.y];
          },
        });
        for (const spawn of spawns) {
          if (host.spawn(spawn.defId, spawn.x, spawn.y)) {
            host.emit({ type: 'fx', x: spawn.x, y: spawn.y, radius: 22, fx: 'fx_smoke', strKey: 'fx_smoke' });
          }
        }
      },
    };
    return attack.run(cast);
  }
}
