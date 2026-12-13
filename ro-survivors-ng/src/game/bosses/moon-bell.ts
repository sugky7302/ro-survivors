import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';

import type { BattleEvent } from '../events/battle-event';
import type { BattleMapBounds } from '../runtime/battle-input';
import type { BattleMoonBell } from './telegraph';
import { connectedWalkablePoints, nearestWalkablePoint } from '@engine';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import type { Point } from './cast';

const RADIUS = 150;
const GUARDIAN_DELAY = 600;
const GUARDIAN_TIME = 20_000;
const TOLL_VISUAL = 900;
export const MOON_BELL_RECOVERY_MS = 1600;

interface MoonBellHost {
  readonly nowMs: number;
  readonly bounds: BattleMapBounds;
  target(): Point | undefined;
  hurt(damage: number, trueDamage?: boolean): void;
  emit(event: BattleEvent): void;
  spawnBellGuardian(point: Point): RuntimeMonster | undefined;
}

export interface MoonBell extends Point {
  readonly startsAt: number;
  readonly endsAt: number;
  sealed: boolean;
  tolled: boolean;
  lastTick: number;
  guardianPoint?: Point;
  guardian?: RuntimeMonster;
  guardianDefeated?: boolean;
}

export function startMoonBell(
  aim: Point, rng: () => number, durationMs: number, sealed: boolean, host: MoonBellHost,
): MoonBell {
  const { width, height, isWalkable } = host.bounds;
  const reachable = isWalkable && connectedWalkablePoints(isWalkable, width, height, aim.x, aim.y);
  let center = aim;
  for (let attempt = 0; attempt < 60; attempt++) {
    const angle = rng() * Math.PI * 2;
    const distance = 380 + rng() * 240;
    const x = aim.x + Math.cos(angle) * distance;
    const y = aim.y + Math.sin(angle) * distance;
    if (x < 24 || x > width - 24 || y < 24 || y > height - 24) continue;
    if (reachable && !reachable(x, y)) continue;
    if (isWalkable && !Array.from({ length: 8 }, (_, index) => index * Math.PI / 4).every((angle) =>
      isWalkable(x + Math.cos(angle) * RADIUS * 0.7, y + Math.sin(angle) * RADIUS * 0.7))) continue;
    center = { x, y };
    break;
  }

  const bell: MoonBell = {
    ...center, startsAt: host.nowMs, endsAt: host.nowMs + durationMs, sealed, tolled: false, lastTick: host.nowMs,
  };
  if (sealed) {
    const angle = rng() * Math.PI * 2;
    const x = Math.max(24, Math.min(width - 24, center.x + Math.cos(angle) * 220));
    const y = Math.max(24, Math.min(height - 24, center.y + Math.sin(angle) * 220));
    bell.guardianPoint = isWalkable ? nearestWalkablePoint(isWalkable, width, height, x, y) : { x, y };
  }
  host.emit({ type: 'sfx', sound: 'bell_ding', volume: 0.5, limit: 2 });
  host.emit(sealed ? {
    type: 'announce', key: 'battle.announcement.theBellIsSealedKillNameWithinNS',
    args: { name: "Cat O' Nine Tails", n: GUARDIAN_TIME / 1000 },
  } : { type: 'announce', key: 'battle.announcement.getUnderTheBell' });
  return bell;
}

export function advanceMoonBell(bell: MoonBell, monster: RuntimeMonster, host: MoonBellHost): boolean {
  const now = host.nowMs;
  if (bell.tolled) return now < bell.endsAt + TOLL_VISUAL;

  // 原作 hv。守衛先生成，封印期限由生成時刻起算。
  const spawnAt = bell.startsAt + GUARDIAN_DELAY;
  const unlockUntil = spawnAt + GUARDIAN_TIME;
  if (bell.guardianPoint && now >= spawnAt) {
    bell.guardian = host.spawnBellGuardian(bell.guardianPoint);
    bell.guardianPoint = undefined;
  }
  if (bell.sealed && (bell.guardian?.dead || bell.guardianDefeated) && now <= unlockUntil) {
    bell.sealed = false;
    bell.guardian = undefined;
    bell.guardianDefeated = undefined;
    host.emit({ type: 'announce', key: 'battle.announcement.theBellIsOpenGetUnderIt' });
    host.emit({ type: 'sfx', sound: 'bell_ding', volume: 0.6, limit: 2 });
  }
  if (bell.sealed && bell.lastTick <= unlockUntil && now > unlockUntil) {
    host.emit({ type: 'announce', key: 'battle.announcement.tooLateTheBellStaysSealed' });
  }
  const seconds = Math.max(0, Math.ceil((bell.endsAt - now) / 1000));
  if (seconds <= 3 && seconds < Math.ceil((bell.endsAt - bell.lastTick) / 1000)) {
    host.emit({ type: 'sfx', sound: 'bell_ding', volume: 0.35, limit: 3 });
  }
  bell.lastTick = now;
  if (now < bell.endsAt) return true;

  bell.tolled = true;
  host.emit({ type: 'sfx', sound: 'bell_toll', volume: 0.9, limit: 2 });
  host.emit({ type: 'shake', durationMs: 700, magnitude: 10 });
  const player = host.target();
  if (player && (bell.sealed || Math.hypot(player.x - bell.x, player.y - bell.y) >= RADIUS - 4)) {
    host.hurt(999, true);
  }
  if (!monster.dead) {
    monster.x = bell.x;
    monster.y = bell.y + 30;
    host.emit({ type: 'fx', x: monster.x, y: monster.y, fx: 'fx_smoke', strKey: 'fx_smoke', radius: 45 });
  }
  return true;
}

export function moonBellView(bell: MoonBell, now: number): BattleMoonBell {
  return {
    x: bell.x, y: bell.y, radius: RADIUS, sealed: bell.sealed, tolled: bell.tolled,
    totalMs: bell.endsAt - bell.startsAt, remainingMs: Math.max(0, bell.endsAt - now),
    opacity: bell.tolled ? Math.max(0, 1 - (now - bell.endsAt) / TOLL_VISUAL) : 1,
  };
}

/** 快照沿用頭目列表中的順序辨識同一隻封印守衛。 */
export function captureMoonBell(bell: MoonBell, indexOf: (monster: RuntimeMonster) => number) {
  const guardianIndex = bell.guardian && !bell.guardian.dead ? indexOf(bell.guardian) : -1;
  return {
    x: bell.x, y: bell.y, startsAt: bell.startsAt, endsAt: bell.endsAt, sealed: bell.sealed, tolled: bell.tolled,
    ...(bell.guardianPoint ? { guardianX: bell.guardianPoint.x, guardianY: bell.guardianPoint.y } : {}),
    ...(guardianIndex >= 0 ? { guardianIndex } : {}),
    ...(bell.guardian?.dead || bell.guardianDefeated ? { guardianDefeated: true } : {}),
  };
}

export function restoreMoonBell(
  data: RunSnapshotV1['bosses'][number]['moonBell'], now: number, bosses: readonly (RuntimeMonster | undefined)[],
): MoonBell | undefined {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return;
  const { x, y, startsAt, endsAt, sealed, tolled, guardianX, guardianY, guardianIndex, guardianDefeated } = data as Record<string, unknown>;
  if (typeof x !== 'number' || typeof y !== 'number' || typeof startsAt !== 'number' || typeof endsAt !== 'number'
    || ![x, y, startsAt, endsAt].every(Number.isFinite) || startsAt > now || endsAt <= startsAt
    || typeof sealed !== 'boolean' || typeof tolled !== 'boolean' || (tolled && now >= endsAt + TOLL_VISUAL)) return;

  const listed = typeof guardianIndex === 'number' && Number.isSafeInteger(guardianIndex)
    ? bosses[guardianIndex] : undefined;
  return {
    x, y, startsAt, endsAt, sealed, tolled, lastTick: now,
    guardianPoint: typeof guardianX === 'number' && Number.isFinite(guardianX)
      && typeof guardianY === 'number' && Number.isFinite(guardianY) ? { x: guardianX, y: guardianY } : undefined,
    guardian: listed?.defId === 'cat_o_nine_tail' ? listed : undefined,
    guardianDefeated: guardianDefeated === true,
  };
}
