import { MonsterTier } from '../../monsters/monster.constants';
import type { BattleBossArea, BattleBossAreaFx } from '../../events/combat';
import type { BattleEvent } from '../../events/battle-event';
import type { BossAtomTask } from '../../bosses/boss-atom-queue';
import type { AreaImpact, Impact, Point } from '../../bosses/cast';
import { STICKY_DURATION_MS, STICKY_INTERVAL_MS } from '../../monsters/boss-season';
import { legacyFestival, type FestivalCue, type FestivalJob } from './festival-encounter-queue';
import { fieldCircle, fieldOffset, isInsideBossArea } from '../../bosses/geometry';

const FESTIVAL_BRAIN_HASTE = 0.55;

/** 保存傳球搭檔的最後座標。續玩仍可結算找不到實體的搭檔。 */
export interface FestivalPeer {
  readonly id: number;
  readonly point: Point;
  unit?: Point;
}

/** 搭檔只需可追蹤位置、群組與存活狀態。 */
interface FestivalPeerCandidate extends Point {
  readonly id: number;
  readonly tier: MonsterTier;
  readonly dead: boolean;
  readonly def: { readonly group?: string };
}

/** 從同一步的戰場順序選取首位同組且存活的搭檔。 */
export function findFestivalPeer(
  monster: FestivalPeerCandidate, enemies: readonly FestivalPeerCandidate[] | undefined,
): FestivalPeer | undefined {
  const group = monster.def.group;
  if (!group) return undefined;
  const unit = enemies?.find((ally) =>
    ally !== monster && !ally.dead && ally.tier !== MonsterTier.Normal && ally.def.group === group);
  return unit && { id: unit.id, point: { x: unit.x, y: unit.y }, unit };
}

/** 復原後先嘗試重新連接搭檔。最後一段傳球結算後釋放其參照。 */
export function resolveFestivalPeerPoint(
  peers: Map<number, FestivalPeer> | undefined, handle: number, last: boolean,
  findUnit: (id: number) => Point | undefined,
): Point | undefined {
  const peer = peers?.get(handle);
  if (!peer) return undefined;
  peer.unit ??= findUnit(peer.id);
  if (last) peers?.delete(handle);
  const point = peer.unit ?? peer.point;
  return { x: point.x, y: point.y };
}

/** 保存活躍搭檔的目前座標。v1 欄位不保存實體參照。 */
export function captureFestivalPeers(peers: ReadonlyMap<number, FestivalPeer> | undefined):
  [number, Pick<FestivalPeer, 'id' | 'point'>][] | undefined {
  if (!peers?.size) return undefined;
  return [...peers].map(([handle, peer]) => {
    const point = peer.unit ?? peer.point;
    return [handle, { id: peer.id, point: { x: point.x, y: point.y } }];
  });
}

/** 將節慶飛行的起點、終點及時序交給共用渲染器。 */
export function festivalProjectileEvent(
  monsterId: number, from: Point, to: Point, radius: number, durationMs: number, height: number,
  style: 'mochi' | 'peach', spin: number,
): BattleEvent {
  return { type: 'boss_festival_projectile', monsterId, ...from, targetX: to.x, targetY: to.y,
    radius, durationMs, height, style, spin };
}

/** 在一般同組狂暴旗標更新前調整節慶首領的施法速度。只回報首次加速。 */
export function enrageFestivalBossBrain(sibling: { readonly enraged: boolean; bossBrainHaste: number }, group: string): boolean {
  if (group !== 'festival' || (sibling.enraged && sibling.bossBrainHaste <= FESTIVAL_BRAIN_HASTE)) return false;
  sibling.bossBrainHaste = Math.min(sibling.bossBrainHaste, FESTIVAL_BRAIN_HASTE);
  return true;
}

const flour = { areaFx: 'flour', sound: 'hammerfall', volume: 0.25, limit: 3 } as const;
const mochiShake = { durationMs: 200, magnitude: 4 } as const;
const wood = { areaFx: 'wood', sound: 'hammerfall', volume: 0.35, limit: 3 } as const;

/** 節慶首領預警與命中沿用同一套聲光參數。 */
export const festivalImpacts = {
  inkEyes: { areaFx: 'ink_burst', sound: 'ef_poisonattack', volume: 0.3, limit: 3 },
  crackerLine: { areaFx: 'blaze_line' },
  crackerGridLead: { areaFx: 'blaze_line', sound: 'ef_firehit', volume: 0.5, limit: 3, shake: mochiShake },
  peach: { areaFx: 'peach', sound: 'water_spray', volume: 0.3, limit: 3 },
  peachQuiet: { areaFx: 'peach' },
  peachLine: { areaFx: 'peach_line' },
  peachShade: { sound: 'hammerfall', volume: 0.5, limit: 2, shake: { durationMs: 300, magnitude: 5 } },
  wood,
  woodQuiet: { areaFx: 'wood' },
  woodQuake: { shake: mochiShake },
  woodLine: { ...wood, areaFx: 'wood_line' },
  fallingWood: { areaFx: 'wood_line', shake: { durationMs: 300, magnitude: 6 } },
  mochiQuake: { shake: mochiShake },
  mochiQuakeLead: { ...flour, shake: mochiShake },
  flour,
  flourQuiet: { areaFx: 'flour' },
  cakeRain: { sound: 'hammerfall', volume: 0.25, limit: 3 },
} as const;

const fire = { sound: 'ef_firehit', volume: 0.35, limit: 4 } as const;
const turn = 2 * Math.PI;

/** 節慶排程結算時可查詢的場地、搭檔與首領動作。 */
export interface FestivalRuntime {
  readonly at: number;
  readonly source: Point;
  /** 讀取工作結算時仍有效的目標。 */
  target(): Point | undefined;
  /** 將落點限制在場地可走區。 */
  safe(point: Point): Point;
  /** 以施放時保存的 RNG 繼續擲骰。最後一筆工作結算後釋放。 */
  random(last: boolean): (() => number) | undefined;
  /** 回傳當前搭檔或最近可用的座標。最後一段結算後釋放參照。 */
  peer(last: boolean): Point | undefined;
  /** 以工作時鐘登記可續玩的首領移動。 */
  dash(point: Point, durationMs: number): void;
  /** 登記渲染用的飛行軌跡與壽命。 */
  projectile(from: Point, to: Point, radius: number, durationMs: number, height: number, style: 'mochi' | 'peach', spin: number): void;
  /** 把區域預警與後續命中接回原施放柄。 */
  warn(warning: Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'at' | 'handle' | 'skillKey'>): void;
  /** 排入後續的節慶工作，並保留同一時刻的定序。 */
  enqueue(at: number, job: FestivalJob): void;
  /** 保留已命中的黏麻糬範圍，讓續玩接回剩餘時間。 */
  persistMochi(area: Extract<BattleBossArea, { kind: 'circle' }>, durationMs: number): void;
  /** 在原命中時機施加短暫減速。 */
  slow(factor: number, durationMs: number): void;
  /** 在同一場地繪製節慶區域。 */
  areaEffect(area: BattleBossArea, style: BattleBossAreaFx): void;
  /** 以實際落點播放命中音效或特效。 */
  effect(point: Point, radius: number, impact: Impact): void;
}

/** 樹木命中依落點的實際半徑計算震動。 */
export function festivalWoodImpact(radius: number): AreaImpact {
  return { areaFx: 'wood', sound: 'hammerfall', volume: 0.35, limit: 3,
    shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 45) } };
}

/** 在木屑的實際落點播放地面特效。前導落點同時播放音效。 */
export function festivalWoodBurst(
  host: Pick<FestivalRuntime, 'areaEffect' | 'effect'>, point: Point, radius: number, audible: boolean,
): void {
  host.areaEffect(fieldCircle(point, radius), 'wood');
  if (audible) host.effect(point, radius, festivalWoodImpact(radius));
}

/** 在工作到期時重新鎖定目標或搭檔。以工作建立當下的時間登記預警。 */
export function advanceFestivalJob(job: FestivalJob, host: FestivalRuntime): void {
  switch (job.kind) {
    case 'dash':
      host.dash(job.to, job.durationMs);
      break;
    case 'crackerAim':
    case 'cakeAim': {
      const target = host.target() ?? job.fallback;
      const point = { x: target.x + job.dx, y: target.y + job.dy };
      const firecracker = job.kind === 'crackerAim';
      const { radius, windupMs, multiplier } = job.impact ?? (firecracker ? legacyFestival.firecracker : legacyFestival.flour);
      host.warn({ area: fieldCircle(point, radius), windupMs, multiplier,
        fx: firecracker ? 'quiet' : 'cakeRain', pose: false,
        cue: firecracker ? { kind: 'firecracker', point, radius, index: job.index, audible: true } : { kind: 'cake', point, radius } });
      break;
    }
    case 'rootAim': {
      const { radius, windupMs, multiplier } = job.impact ?? legacyFestival.wood;
      const target = host.target() ?? job.fallback;
      const point = job.dx || job.dy ? { x: target.x + (job.dx ?? 0), y: target.y + (job.dy ?? 0) } : target;
      host.warn({ area: fieldCircle(point, radius), windupMs, multiplier, fx: job.first ? 'wood' : 'woodQuiet', pose: false });
      break;
    }
    case 'thornRing': {
      const point = { x: host.source.x, y: host.source.y };
      const { radius, windupMs, multiplier } = job.impact ?? legacyFestival.ring;
      host.warn({ area: { kind: 'ring', ...point, radius, innerRadius: job.innerRadius },
        windupMs, multiplier, fx: 'woodQuiet', pose: false,
        cue: { kind: 'woodBurst', point, radius: radius * 0.6, audible: false, delayMs: 0 } });
      break;
    }
    case 'stickyMochi': {
      const shot = job.shot ?? legacyFestival.sticky;
      const rng = host.random(job.last ?? (job.index === 4));
      if (!rng) break;
      const target = host.target() ?? job.fallback;
      const angle = rng() * turn;
      const point = host.safe(job.index === 0 ? target : fieldOffset(target, angle, shot.minDistance + rng() * shot.spread));
      const start = { x: host.source.x, y: host.source.y };
      host.projectile(start, point, shot.projectileRadius, shot.windupMs, shot.height, 'mochi', shot.spin);
      host.warn({ area: fieldCircle(point, shot.radius), windupMs: shot.windupMs, multiplier: shot.multiplier,
        fx: job.index === 0 ? 'flour' : 'flourQuiet', pose: false, cue: { kind: 'stickyMochi' } });
      break;
    }
    case 'mochiPass': {
      const origin = { x: host.source.x, y: host.source.y };
      const shot = job.shot ?? legacyFestival.relay;
      const partner = host.peer(job.last ?? (job.index === 2)) ?? { x: origin.x + (job.fallback.x - origin.x) * shot.fallbackScale,
        y: origin.y + (job.fallback.y - origin.y) * shot.fallbackScale };
      const [from, to] = job.index % 2 === 0 ? [origin, partner] : [partner, origin];
      const length = Math.max(shot.minLength, Math.hypot(to.x - from.x, to.y - from.y));
      host.projectile(from, to, shot.projectileRadius, shot.windupMs, shot.height, 'mochi', shot.spin);
      host.warn({ area: { kind: 'line', ...from, angle: Math.atan2(to.y - from.y, to.x - from.x), radius: length, width: shot.width },
        windupMs: shot.windupMs, multiplier: shot.multiplier, fx: 'quiet', pose: false,
        cue: { kind: 'mochiPass', from, to, first: job.index === 0, width: job.shot?.width } });
      break;
    }
    case 'woodBurst':
      festivalWoodBurst(host, job.point, job.radius, job.audible);
      break;
    case 'stickyTick': {
      const target = host.target();
      if (target && isInsideBossArea(fieldCircle(job.point, job.radius), target.x, target.y)) host.slow(0.45, 400);
      break;
    }
  }
}

/** 依原有順序先播放命中效果，再讓預警的傷害結算。 */
export function executeFestivalCue(cue: FestivalCue, area: BattleBossArea, host: FestivalRuntime): void {
  switch (cue.kind) {
    case 'firecracker': {
      const fx = `str_firehit${1 + cue.index % 3}`;
      host.effect(area.kind === 'circle' ? area : cue.point, cue.radius, cue.audible ? { ...fire, fx } : { fx });
      break;
    }
    case 'cake':
      host.areaEffect(fieldCircle(cue.point, cue.radius), 'flour');
      break;
    case 'woodBurst':
      if (cue.delayMs > 0) host.enqueue(host.at + cue.delayMs,
        { kind: 'woodBurst', point: cue.point, radius: cue.radius, audible: cue.audible });
      else festivalWoodBurst(host, cue.point, cue.radius, cue.audible);
      break;
    case 'mochiPass': {
      const width = cue.width ?? legacyFestival.relay.width;
      host.areaEffect(fieldCircle(cue.to, width), 'flour');
      host.areaEffect(fieldCircle({ x: (cue.from.x + cue.to.x) / 2, y: (cue.from.y + cue.to.y) / 2 }, width * 0.8), 'flour');
      if (cue.first) host.effect(cue.to, width, flour);
      break;
    }
    case 'stickyMochi':
      if (area.kind !== 'circle') return;
      host.persistMochi(area, STICKY_DURATION_MS);
      for (let delayMs = 0; delayMs < STICKY_DURATION_MS; delayMs += STICKY_INTERVAL_MS) {
        host.enqueue(host.at + delayMs, { kind: 'stickyTick', point: { x: area.x, y: area.y }, radius: area.radius });
      }
      break;
  }
}
