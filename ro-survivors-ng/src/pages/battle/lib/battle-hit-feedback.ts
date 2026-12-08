import { MonsterTier } from '@entities/monster';
import type { BattleEvent, BattleMonsterState, BattleState } from '../model/battle-state';

export type MonsterHit = Extract<BattleEvent, { type: 'damage' }>;

export const MAX_HIT_SPARK_GROUPS_PER_FRAME = 24;
const TARGET_MATCH_RADIUS = 24;
const MONSTER_FLASH_MS = 80;
const MONSTER_RECOIL_MS = 120;
const CRITICAL_NUMBER_MS = 120;

export interface HitSpark {
  readonly x: number;
  readonly y: number;
  readonly count: number;
  readonly durationMs: number;
  readonly color: number;
}

interface MonsterImpact {
  readonly flashUntilMs: number;
  readonly stopUntilMs: number;
  readonly recoilAtMs: number;
  readonly directionX: number;
  readonly directionY: number;
  readonly defeated: boolean;
}

export interface MonsterImpactPose {
  readonly flash: boolean;
  readonly stopped: boolean;
  readonly recoilPixels: number;
  readonly directionX: number;
  readonly directionY: number;
}

export function isDirectMonsterHit(event: BattleEvent): event is MonsterHit {
  return event.type === 'damage'
    && !event.isPlayerTarget
    && event.amount > 0
    && !event.status
    && !event.skillId.startsWith('status_');
}

export function monsterHitStopMs(amount: number, maxHp: number, critical: boolean, bossDefeated: boolean): number {
  if (bossDefeated) return 80;
  return critical || (maxHp > 0 && amount / maxHp >= 0.15) ? 50 : 0;
}

export function monsterRecoilPixels(elapsedMs: number): number {
  if (elapsedMs <= 0 || elapsedMs >= MONSTER_RECOIL_MS) return 0;
  if (elapsedMs < 24) return 6 * elapsedMs / 24;
  return 6 * (1 - (elapsedMs - 24) / (MONSTER_RECOIL_MS - 24)) ** 2;
}

export function criticalNumberScale(elapsedMs: number, reducedMotion: boolean): number {
  if (reducedMotion || elapsedMs >= CRITICAL_NUMBER_MS) return 1;
  const remaining = 1 - Math.max(0, elapsedMs) / CRITICAL_NUMBER_MS;
  return 1 + 0.4 * remaining ** 2;
}

function sparkColor(element: string | undefined): number {
  switch (element) {
    case 'fire': return 0xff462f;
    case 'ice':
    case 'water': return 0x65c8ff;
    case 'wind': return 0xffdc58;
    case 'earth': return 0xc88751;
    default: return 0xffffff;
  }
}

/** 高階暴擊以少量額外火花提示，沿用原本的色彩與群組上限。 */
export function hitSparkGroups(hits: readonly MonsterHit[], reducedMotion: boolean): readonly HitSpark[] {
  return hits.slice(0, MAX_HIT_SPARK_GROUPS_PER_FRAME).map((hit) => ({
    x: hit.x,
    y: hit.y,
    count: (hit.crit ? 10 + 2 * Math.min(2, Math.max(0, (hit.critTier ?? 1) - 1)) : 8) / (reducedMotion ? 2 : 1),
    durationMs: hit.crit ? 280 : 240,
    color: sparkColor(hit.element),
  }));
}

function cellKey(x: number, y: number): string {
  return `${x}:${y}`;
}

/** 傷害事件只有座標。以最近受傷目標配對，等距時保留不依賴目標的火花。 */
class ImpactTargets {
  private readonly cells = new Map<string, BattleMonsterState[]>();

  constructor(monsters: readonly BattleMonsterState[]) {
    for (const monster of monsters) {
      if (monster.hitFlashMs <= 0) continue;
      const key = cellKey(Math.floor(monster.x / TARGET_MATCH_RADIUS), Math.floor(monster.y / TARGET_MATCH_RADIUS));
      const cell = this.cells.get(key);
      if (cell) cell.push(monster);
      else this.cells.set(key, [monster]);
    }
  }

  at(x: number, y: number): BattleMonsterState | undefined {
    const cx = Math.floor(x / TARGET_MATCH_RADIUS);
    const cy = Math.floor(y / TARGET_MATCH_RADIUS);
    let candidate: BattleMonsterState | undefined;
    let closest = TARGET_MATCH_RADIUS ** 2;
    for (let gy = cy - 1; gy <= cy + 1; gy++) {
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        const cell = this.cells.get(cellKey(gx, gy));
        if (!cell) continue;
        for (const monster of cell) {
          const distance = (monster.x - x) ** 2 + (monster.y - y) ** 2;
          if (distance < closest) {
            closest = distance;
            candidate = monster;
          } else if (distance === closest) {
            candidate = undefined;
          }
        }
      }
    }
    return candidate;
  }
}

/** 記錄渲染時間。所有輸入狀態與事件均為唯讀。 */
export class BattleHitFeedback {
  private readonly monsters = new Map<number, MonsterImpact>();
  private previousMonsters: readonly BattleMonsterState[] = [];

  consume(
    state: Pick<BattleState, 'monsters' | 'player'>,
    events: readonly BattleEvent[],
    now: number,
    reducedMotion: boolean,
  ): readonly HitSpark[] {
    const previous = this.previousMonsters;
    this.previousMonsters = state.monsters;
    for (const [id, impact] of this.monsters) {
      if (now >= Math.max(impact.flashUntilMs, impact.stopUntilMs, impact.recoilAtMs + MONSTER_RECOIL_MS)) {
        this.monsters.delete(id);
      }
    }
    if (events.length === 0) return [];

    const hits = events.filter(isDirectMonsterHit);
    const strongestHits = new Map<string, MonsterHit>();
    for (const hit of hits) {
      const key = cellKey(hit.x, hit.y);
      const current = strongestHits.get(key);
      if (!current || (!current.crit && (hit.crit || hit.amount > current.amount))) strongestHits.set(key, hit);
    }
    const defeatedPositions = new Set<string>();
    let previousById: Map<number, BattleMonsterState> | undefined;
    for (const event of events) {
      if (event.type !== 'monster_die') continue;
      const key = cellKey(event.x, event.y);
      defeatedPositions.add(key);
      const boss = event.tier !== MonsterTier.Normal;
      const hit = strongestHits.get(key);
      if (!boss && hit && !previousById) previousById = new Map(previous.map((monster) => [monster.id, monster]));
      const maxHp = previousById?.get(event.monsterId)?.maxHp ?? 0;
      const duration = monsterHitStopMs(hit?.amount ?? 0, maxHp, hit?.crit ?? false, boss);
      if (duration === 0 || reducedMotion) {
        this.monsters.delete(event.monsterId);
        continue;
      }
      this.monsters.set(event.monsterId, {
        flashUntilMs: now + MONSTER_FLASH_MS,
        stopUntilMs: now + duration,
        recoilAtMs: Number.NEGATIVE_INFINITY,
        directionX: 0,
        directionY: 0,
        defeated: true,
      });
    }

    if (hits.length > 0) {
      const targets = new ImpactTargets(state.monsters);
      for (const hit of hits) {
        if (defeatedPositions.has(cellKey(hit.x, hit.y))) continue;
        const target = targets.at(hit.x, hit.y);
        if (!target) continue;
        const dx = hit.x - state.player.x;
        const dy = hit.y - state.player.y;
        const distance = Math.hypot(dx, dy);
        const currentStop = this.monsters.get(target.id)?.stopUntilMs ?? now;
        const stopUntilMs = reducedMotion
          ? now : Math.max(currentStop, now + monsterHitStopMs(hit.amount, target.maxHp, hit.crit, false));
        this.monsters.set(target.id, {
          flashUntilMs: now + MONSTER_FLASH_MS,
          stopUntilMs,
          recoilAtMs: stopUntilMs,
          directionX: distance > 0 ? dx / distance : -target.facingX,
          directionY: distance > 0 ? dy / distance : 0,
          defeated: false,
        });
      }
    }
    return hitSparkGroups(hits, reducedMotion);
  }

  pose(id: number, now: number, reducedMotion: boolean): MonsterImpactPose | undefined {
    const impact = this.monsters.get(id);
    if (!impact) return undefined;
    return {
      flash: now < impact.flashUntilMs,
      stopped: !reducedMotion && now < impact.stopUntilMs,
      recoilPixels: reducedMotion ? 0 : monsterRecoilPixels(now - impact.recoilAtMs),
      directionX: impact.directionX,
      directionY: impact.directionY,
    };
  }

  retainsDefeated(id: number, now: number, reducedMotion: boolean): boolean {
    const impact = this.monsters.get(id);
    return !!impact?.defeated && !reducedMotion && now < impact.stopUntilMs;
  }

  clear(): void {
    this.monsters.clear();
    this.previousMonsters = [];
  }
}
