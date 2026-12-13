import type { BattleBossArea, BattleBossAreaFx } from '../events/combat';
import type { BattleBossBlade, BattleBossTrace, BattleBossTraceArea } from './telegraph';
import type { BossAtomTask } from './boss-atom-queue';
import { goldBurst, type Impact, type Point } from './cast';
import { fieldAngle, fieldCircle, fieldLine, fieldOffset, isInsideBossArea } from './geometry';
import {
  goblinSegment, goblinShamanImpact, goblinThunder, goblinTridentImpact,
  interpolateGoblinPoint, touchesGoblinLine, wrapGoblinAngle,
} from './goblin-attacks';
import { legacySiege, type GoblinCue, type GoblinJob } from './goblin-encounter-queue';
import { THRONE_CENTER, THRONE_RADIUS, throneVolleyAreas } from './goblin_throne/encounter';

const furyRadius = THRONE_RADIUS * 1.45;

/** 由場地外緣縮至半徑 60 的時間。保留不足一幀的尾段，使收招時間與最後判定一致。 */
export function furyDurationMs(speed: number): number {
  return (furyRadius - 60) / speed * 1000;
}

const turn = Math.PI * 2;
const hammer = { sound: 'hammerfall', volume: 0.3, limit: 3 } as const;
const thunder = { fx: 'str_lightning', sound: 'ef_thunderstorm', volume: 0.3, limit: 4 } as const;
const bash = { sound: 'ef_bash', volume: 0.4, limit: 3, shake: { durationMs: 150, magnitude: 3 } } as const;

/** 哥布林階段工作接到正在更新的首領及玩家。時間屬於各自的預警。 */
export interface GoblinRuntime {
  readonly at: number;
  readonly source: Point;
  target(): Point | undefined;
  pose(): void;
  face(point: Point): void;
  dash(from: Point, to: Point, durationMs: number): void;
  jump(to: Point, windupMs: number, radius: number, multiplier: number): void;
  pull(point: Point): void;
  slow(factor: number, durationMs: number): void;
  warn(warning: Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'at' | 'handle' | 'skillKey'>): void;
  enqueue(at: number, job: GoblinJob): void;
  reschedule(at: number): void;
  hit(area: BattleBossArea, multiplier: number): void;
  areaEffect(area: BattleBossArea, style: BattleBossAreaFx): void;
  effect(point: Point, size: number, impact: Impact): void;
  nextTrace(): number;
  trace(id: number, style: BattleBossTrace['style'], areas: readonly BattleBossTraceArea[]): void;
  blades(blades: readonly BattleBossBlade[]): void;
  updateSpear(index: number, blade?: BattleBossBlade): void;
  refreshSpears(): void;
}

/** 將留有一側開口的方形護衛線依收縮進度重建。 */
function siegeBorder(
  center: Point, step: number, gapSide: number, gapCenter: number, borderRule: typeof legacySiege.border,
): ReturnType<typeof fieldLine>[] {
  const { start, end, gap, width } = borderRule;
  const size = start + (end - start) * step;
  const corners = [
    { x: center.x - size, y: center.y - size }, { x: center.x + size, y: center.y - size },
    { x: center.x + size, y: center.y + size }, { x: center.x - size, y: center.y + size },
  ];
  const radius = gap / (2 * size);
  const border = [];
  for (const [side, from] of corners.entries()) {
    const to = corners[(side + 1) % 4]!;
    if (side !== gapSide) {
      border.push(goblinSegment(from, to, width));
      continue;
    }
    const first = Math.max(0, gapCenter - radius);
    const second = Math.min(1, gapCenter + radius);
    if (first > 0.001) border.push(goblinSegment(from, interpolateGoblinPoint(from, to, first), width));
    if (second < 0.999) border.push(goblinSegment(interpolateGoblinPoint(from, to, second), to, width));
  }
  return border;
}

/** 推進王座與一般哥布林的預警、投擲動畫及一次命中規則。 */
export function advanceGoblinJob(job: GoblinJob, host: GoblinRuntime): void {
  const { at } = host;
  switch (job.kind) {
    case 'volley': {
      const aim = host.target() ?? job.fallback ?? host.source;
      for (const area of throneVolleyAreas(job.wave, aim)) {
        host.warn({ area, windupMs: job.wave.kind === 'salvo' ? 1500 : 1700,
          multiplier: 1.4, fx: 'throneArrows', pose: false });
      }
      break;
    }
    case 'spinSpear': {
      const { radius, rim, width, durationMs, multiplier } = job.settings ?? legacySiege.spin;
      const angle = job.heading + job.sign * turn * job.elapsed / durationMs;
      const spear = fieldLine(job.from, angle, radius, width);
      const ring = { kind: 'ring', ...job.from, radius, innerRadius: radius - rim } as const;
      const player = host.target();
      host.trace(job.traceId, 'spear', job.elapsed < durationMs ? [ring, spear] : []);
      const hit = !job.hit && !!player && touchesGoblinLine(spear, player);
      if (hit) {
        host.hit(fieldCircle(player, 1), multiplier);
        host.effect(player, 34, { fx: 'str_windhit2', ...hammer, volume: 0.35, shake: { durationMs: 200, magnitude: 4 } });
      }
      if (job.elapsed < durationMs) {
        job.elapsed += 20;
        job.hit ||= hit;
        host.reschedule(at + 20);
      }
      break;
    }
    case 'hookSpark': {
      const player = host.target();
      if (player) host.effect(player, 30, { fx: 'str_dkhit', shake: { durationMs: 150, magnitude: 3 } });
      break;
    }
    case 'hookPull': {
      const origin = { x: host.source.x, y: host.source.y };
      const { elapsed, dt, traceId } = job;
      const pull = job.settings ?? legacySiege.pull;
      const player = host.target();
      if (player) {
        const distance = Math.hypot(origin.x - player.x, origin.y - player.y);
        const travel = Math.min(distance - pull.distance, distance * dt / (pull.durationMs - elapsed + dt));
        if (travel > 0) host.pull(fieldOffset(player, fieldAngle(player, origin), travel));
      }
      host.trace(traceId, 'spear', player && elapsed < pull.durationMs ? [goblinSegment(origin, player, 7)] : []);
      if (elapsed < pull.durationMs) {
        const next = Math.min(20, pull.durationMs - elapsed);
        job.elapsed += next;
        job.dt = next;
        host.reschedule(at + next);
      } else if (player) host.warn({ area: fieldCircle(origin, pull.radius), windupMs: pull.windupMs, multiplier: pull.multiplier, fx: 'quiet',
        pose: true, goblinCue: { kind: 'trident', point: origin, radius: pull.radius } });
      break;
    }
    case 'clearTrace':
      host.trace(job.traceId, 'guards', []);
      break;
    case 'netFlight': {
      const durationMs = job.flightMs ?? 950;
      const ratio = job.elapsed / durationMs;
      host.blades(job.elapsed < durationMs ? [{ ...interpolateGoblinPoint(job.from, job.to, ratio), angle: job.angle + ratio * job.spin,
        elevation: 50 * (1 - ratio) + Math.sin(Math.PI * ratio) * 120, radius: 24 + ratio * 36 }] : []);
      if (job.elapsed < durationMs) {
        const next = Math.min(20, durationMs - job.elapsed);
        job.elapsed += next;
        host.reschedule(at + next);
      }
      break;
    }
    case 'startSpears': {
      const origin = { x: host.source.x, y: host.source.y };
      const aim = host.target() ?? job.fallback;
      const angle = fieldAngle(origin, aim);
      host.face(aim);
      host.pose();
      const { radius, windupMs, multiplier } = job.settings ?? legacySiege.throw;
      host.effect(origin, radius, { ...hammer, volume: 0.25 });
      host.warn({ area: fieldCircle(aim, radius), windupMs, multiplier, fx: 'quiet', pose: false,
        goblinCue: { kind: 'spear', goal: aim } });
      host.enqueue(at + 20, { kind: 'spearFlight', from: origin, to: aim, angle, index: job.index,
        flightMs: windupMs === legacySiege.throw.windupMs ? undefined : windupMs, elapsed: 20 });
      break;
    }
    case 'spearFlight': {
      if (job.elapsed >= 2600) {
        host.updateSpear(job.index);
        break;
      }
      const flightMs = job.flightMs ?? legacySiege.throw.windupMs;
      if (job.elapsed <= Math.ceil(flightMs / 20) * 20) {
        const ratio = Math.min(1, job.elapsed / flightMs);
        host.updateSpear(job.index, {
          ...interpolateGoblinPoint(job.from, job.to, ratio), angle: job.angle,
          elevation: 60 * (1 - ratio) + Math.sin(Math.PI * ratio) * 110, radius: 21,
        });
      } else {
        // 相鄰施放可能共用長矛圖層。依原順序顯示這組長矛，並重用落地造型。
        host.refreshSpears();
      }
      job.elapsed += 20;
      host.reschedule(at + 20);
      break;
    }
    case 'lightningHop': {
      const target = host.target() ?? job.fallback;
      const hops = job.settings ?? legacySiege.hops;
      const distance = Math.min(hops.step, Math.hypot(target.x - job.from.x, target.y - job.from.y));
      const point = fieldOffset(job.from, fieldAngle(job.from, target), distance);
      host.warn({ area: fieldCircle(point, hops.radius), windupMs: hops.windupMs, multiplier: hops.multiplier, fx: 'quiet', pose: false,
        goblinCue: { kind: 'thunder', point, radius: hops.radius, first: job.index === 0 } });
      if (job.index + 1 < hops.count) {
        job.index++;
        job.from = point;
        host.reschedule(at + hops.intervalMs);
      }
      break;
    }
    case 'tridentFlight': {
      const ratio = job.elapsed / 520;
      host.blades([{ ...interpolateGoblinPoint(job.from, job.to, ratio), angle: job.sign * (1 - ratio) * 4.2,
        radius: 35, elevation: 70 * (1 - ratio) + Math.sin(Math.PI * ratio) * 90 }]);
      if (job.elapsed < 520) {
        job.elapsed += 20;
        host.reschedule(at + 20);
      }
      break;
    }
    case 'startTrident':
      goblinThunder(host, job.point, 50);
      host.effect(job.point, 80, { ...thunder, volume: 0.35, limit: 3, shake: { durationMs: 200, magnitude: 5 } });
      host.enqueue(at + 20, { ...job, kind: 'tridentArms', elapsed: 20, nextHit: 1000 });
      break;
    case 'tridentArms': {
      const rule = job.settings ?? legacySiege.arms;
      const spin = job.initial + job.sign * rule.speed * Math.max(0, Math.min(3.2, (job.elapsed - 1000) / 1000));
      const arms = Array.from({ length: rule.count },
        (_, index) => fieldLine(job.point, spin + index * turn / rule.count, rule.length, rule.width));
      host.trace(job.traceId, 'thunder', job.elapsed < 4680 ? arms : []);
      if (job.elapsed >= 4680) {
        host.blades([]);
        break;
      }
      const player = job.elapsed >= job.nextHit && job.elapsed < 4200 ? host.target() : undefined;
      const hit = player && arms.some((arm) => isInsideBossArea(arm, player.x, player.y));
      if (hit) {
        host.hit(fieldCircle(player, 1), rule.multiplier);
        goblinThunder(host, player, 30, false);
      }
      if (hit) job.nextHit = job.elapsed + rule.intervalMs;
      job.elapsed += 20;
      host.reschedule(at + 20);
      break;
    }
    case 'siege': {
      const rule = job.settings ?? legacySiege.border;
      const end = rule.windupMs + rule.durationMs + 420;
      const ratio = Math.max(0, Math.min(1, (job.elapsed - rule.windupMs) / rule.durationMs));
      const border = siegeBorder(job.center, ratio, job.side, job.gap, rule);
      host.trace(job.traceId, 'guards', job.elapsed < end ? border : []);
      const target = host.target();
      const hit = !job.hit && job.elapsed >= rule.windupMs && ratio < 1 && !!target && border.some((part) => touchesGoblinLine(part, target));
      if (hit) {
        host.hit(fieldCircle(target, 1), rule.multiplier);
        host.effect(target, 44, { fx: 'str_dkhit', shake: { durationMs: 150, magnitude: 3 } });
      }
      if (job.elapsed < end) {
        job.elapsed += 20;
        job.hit ||= hit;
        host.reschedule(at + 20);
      }
      break;
    }
    case 'tridentBurst':
      goblinTridentImpact(host, job.point, job.radius, job.durationMs, job.magnitude);
      break;
    case 'lunge': {
      const origin = { x: host.source.x, y: host.source.y };
      const aim = host.target() ?? job.fallback;
      const heading = fieldAngle(origin, aim);
      const dash = job.settings ?? legacySiege.dash;
      const ideal = fieldOffset(origin, heading, dash.length);
      const limit = THRONE_RADIUS - 50;
      const x = Math.max(THRONE_CENTER.x - limit, Math.min(THRONE_CENTER.x + limit, ideal.x));
      const y = Math.max(THRONE_CENTER.y - limit, Math.min(THRONE_CENTER.y + limit, ideal.y));
      const distance = Math.max(60, Math.hypot(x - origin.x, y - origin.y));
      host.face(aim);
      host.pose();
      host.warn({ area: fieldLine(origin, heading, distance, dash.width), windupMs: dash.windupMs, multiplier: dash.multiplier, fx: 'quiet', pose: true,
        goblinCue: { kind: 'lunge', to: fieldOffset(origin, heading, distance) } });
      break;
    }
    case 'moatPose':
      host.pose();
      break;
    case 'moatEnd':
      host.pose();
      goblinThunder(host, THRONE_CENTER, 70);
      break;
    case 'storm': {
      const aim = host.target() ?? job.fallback;
      const point = { x: aim.x + job.dx, y: aim.y + job.dy };
      const { radius, windupMs, multiplier } = job.settings ?? legacySiege.storm;
      host.warn({ area: fieldCircle(point, radius), windupMs, multiplier, fx: 'quiet', pose: true,
        goblinCue: { kind: 'thunder', point, radius, first: job.first } });
      break;
    }
    case 'furyStart': {
      const traceId = host.nextTrace();
      host.pose();
      goblinThunder(host, THRONE_CENTER, 50, job.first);
      if (job.first) host.effect(THRONE_CENTER, 90, { shake: { durationMs: 200, magnitude: 4 } });
      host.enqueue(at + 20, { kind: 'furyRing', heading: job.heading, settings: job.settings, traceId, elapsed: 20, hit: false });
      break;
    }
    case 'furyRing': {
      const center = THRONE_CENTER;
      const { gap, speed, multiplier } = job.settings ?? legacySiege.ring;
      const durationMs = furyDurationMs(speed);
      const outer = furyRadius - job.elapsed * speed / 1000;
      host.trace(job.traceId, 'thunder', job.elapsed < durationMs
        ? [{ kind: 'ring', ...center, radius: outer + 28, innerRadius: outer - 28, gapAngle: job.heading, gapWidth: gap }]
        : []);
      const player = host.target();
      const hit = !job.hit && !!player && Math.abs(wrapGoblinAngle(fieldAngle(center, player) - job.heading)) > gap / 2 &&
        Math.abs(Math.hypot(player.x - center.x, player.y - center.y) - outer) < 38;
      if (hit) {
        host.hit(fieldCircle(player, 1), multiplier);
        goblinThunder(host, player, 34, false);
        host.effect(player, 34, { shake: { durationMs: 150, magnitude: 3 } });
      }
      if (job.elapsed < durationMs) {
        const next = Math.min(20, durationMs - job.elapsed);
        job.elapsed += next;
        job.hit ||= hit;
        host.reschedule(at + next);
      }
      break;
    }
  }
}

/** 播放哥布林招式的命中特效。鉤索及減速等依命中結果另行處理。 */
export function goblinBeforeHit(cue: GoblinCue, area: BattleBossArea, host: GoblinRuntime): void {
  const origin = { x: area.x, y: area.y };
  switch (cue.kind) {
    case 'net': {
      const snare = cue.settings ?? legacySiege.snare;
      host.effect(cue.goal, area.radius, { fx: 'fx_smoke', shake: { durationMs: 100, magnitude: 2 } });
      host.trace(cue.traceId, 'net', [fieldCircle(cue.goal, area.radius)]);
      host.enqueue(host.at + snare.durationMs, { kind: 'clearTrace', traceId: cue.traceId });
      host.jump(cue.goal, snare.windupMs, snare.radius, snare.multiplier);
      break;
    }
    case 'spear':
      host.areaEffect(fieldCircle(cue.goal, 60), 'guards');
      host.effect(cue.goal, 60, { ...hammer, fx: 'fx_smoke', shake: { durationMs: 120, magnitude: 3 } });
      break;
    case 'lightningTrident':
      if (area.kind === 'line') {
        const from = fieldOffset(origin, area.angle, area.radius);
        goblinThunder(host, from, 40, false);
        host.effect(from, 40, { ...thunder, volume: 0.35, limit: 3 });
        host.enqueue(host.at, { kind: 'lightningHop', settings: cue.settings, fallback: cue.fallback, from, index: 0 });
      }
      break;
    case 'thunder':
      goblinThunder(host, cue.point, cue.radius, cue.first);
      break;
    case 'treasure':
      goldBurst(host, cue.point, area.radius, cue.first);
      break;
    case 'sweep':
      host.effect(origin, 30, { ...thunder, volume: 0.2, limit: 3 });
      break;
    case 'lunge':
      host.effect(origin, 34, { ...thunder, limit: 3 });
      host.areaEffect(area, 'thunder');
      host.dash(origin, cue.to, 220);
      break;
    case 'trident':
      goblinTridentImpact(host, cue.point, cue.radius);
      break;
    case 'moat':
      for (const [index, point] of cue.effects.entries()) goblinThunder(host, point, THRONE_RADIUS * 0.3, cue.first && index === 0);
      if (cue.first) host.effect(cue.center, 90, { shake: { durationMs: 150, magnitude: 3 } });
      break;
    case 'guards':
      host.areaEffect(area, 'guards');
      if (cue.first) host.effect(cue.center, cue.radius, bash);
      break;
    case 'shaman':
      goblinShamanImpact(host, cue.point, cue.radius, cue.first);
      break;
    case 'hook':
      break;
  }
}

/** 命中後才拉動或緩速玩家。掃擊的次要水花使用實際命中位置。 */
export function goblinAfterHit(cue: GoblinCue, host: GoblinRuntime): void {
  switch (cue.kind) {
    case 'hook': {
      const traceId = host.nextTrace();
      host.enqueue(host.at + 110, { kind: 'hookSpark' });
      host.enqueue(host.at + 20, { kind: 'hookPull', traceId, settings: cue.settings, elapsed: 20, dt: 20 });
      break;
    }
    case 'net': {
      const { slow, durationMs } = cue.settings ?? legacySiege.snare;
      host.slow(slow, durationMs);
      break;
    }
    case 'sweep': {
      const aim = host.target() ?? cue.fallback;
      goblinThunder(host, aim, 30, false);
      break;
    }
  }
}
