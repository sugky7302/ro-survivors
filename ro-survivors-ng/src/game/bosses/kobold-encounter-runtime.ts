import type { BattleBossArea, BattleBossAreaFx } from '../events/combat';
import { FORMATION_STEP_MS as step } from '../monsters/boss-formation';
import type { BattleBossBlade } from './telegraph';
import type { BossAtomTask } from './boss-atom-queue';
import type { Impact, Point } from './cast';
import { fieldAngle, fieldCircle, fieldCone, fieldLine, fieldOffset, isInsideBossArea } from './geometry';
import { legacyFormation, type KoboldCue, type KoboldJob } from './kobold-encounter-queue';

const turn = Math.PI * 2;
const slice = { sound: 'hammerfall', volume: 0.3, limit: 3 } as const;

/** 犬妖動作讀取戰場及目前來源。原招式的傷害識別跟隨每個工作。 */
export interface KoboldRuntime {
  readonly at: number;
  readonly source: Point;
  /** 取得當前目標。若目標消失，工作應沿用施放時的備用座標。 */
  target(): Point | undefined;
  /** 當次施放仍有往返旋刃時，投擲物留在終點供後續演出銜接。 */
  hasPendingFan(): boolean;
  /** 借用當次施放的亂數流。若仍有同次施放的工作需要亂數，保留後續狀態。 */
  random(): (() => number) | undefined;
  /** 以瞄準點更新施放者朝向。 */
  face(point: Point): void;
  /** 以工作到期時刻重設起手動畫。 */
  pose(): void;
  /** 沿可行走路線移動，並同步更新接下來的攻擊起點。 */
  travel(point: Point): void;
  /** 自工作到期時刻開始衝鋒。 */
  dash(from: Point, to: Point, durationMs: number): void;
  /** 更新當次施放的旋刃。空陣列只清除同次施放擁有的圖形。 */
  blades(value: readonly BattleBossBlade[]): void;
  /** 同步移動已有預警與命中範圍。 */
  moveWarning(id: number, point: Point): void;
  /** 立即建立預警並傳回可用於後續追蹤的識別碼。 */
  warn(warning: Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'at' | 'handle' | 'skillKey'>): number;
  /** 以工作到期時刻為基準排程，並沿用本次施放的識別碼。 */
  enqueue(at: number, job: KoboldJob): void;
  /** 在指定落點播放命中特效及音效。 */
  effect(point: Point, radius: number, impact: Impact): void;
  /** 用命中區域建立地面演出。 */
  areaEffect(area: BattleBossArea, style: BattleBossAreaFx): void;
  /** 目標仍在區域內時，依施放者的攻擊力結算傷害。 */
  hit(area: BattleBossArea, multiplier: number): void;
  /** 只讓存活的隊員開始衝鋒。失敗時不得結算該隊員的傷害。 */
  startFormation(memberId: number, to: Point): boolean;
}

/** 將角差限制在正負半圈，以便保持每次追蹤的最大轉角。 */
export function wrapKoboldAngle(value: number): number {
  return Math.atan2(Math.sin(value), Math.cos(value));
}

/** 錘擊和裂地使用原有的塵土素材及半徑震動。 */
function dust(radius: number, first: boolean): Impact {
  return first ? { fx: 'str_dust', sound: 'hammerfall', volume: 0.4, limit: 3,
    shake: { durationMs: 200, magnitude: Math.min(7, 2 + radius / 40) } } : { fx: 'str_dust' };
}

/** 第三階招式共用巫術地面效果，第一個落點才播放音效與震動。 */
function shaman(host: KoboldRuntime, center: Point, radius: number, first: boolean): void {
  host.areaEffect(fieldCircle(center, radius), 'shaman');
  if (first) host.effect(center, radius, { sound: 'ef_soulstrike', volume: 0.4, limit: 3,
    shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) } });
}

/** 推進追蹤裂地及旋刃。命中過的往返刀刃以位元記錄。 */
export function advanceKoboldJob(job: KoboldJob, host: KoboldRuntime): void {
  const { at } = host;
  const origin = { x: host.source.x, y: host.source.y };
  switch (job.kind) {
    case 'axeTrack': {
      const { maxTurn, length, width, windupMs, multiplier, intervalMs } = job.segment ?? legacyFormation.segment;
      const target = host.target() ?? job.fallback;
      const delta = wrapKoboldAngle(fieldAngle(job.from, target) - job.heading);
      const heading = job.heading + Math.max(-maxTurn, Math.min(maxTurn, delta));
      const to = fieldOffset(job.from, heading, length);
      host.warn({ area: fieldLine(job.from, heading, length, width), windupMs, multiplier, fx: 'quiet',
        pose: false, koboldCue: { kind: 'axeDust', to, first: job.index === 0 } });
      if (job.index + 1 < (job.count ?? 9)) {
        host.enqueue(at + intervalMs, { ...job, heading, from: to, index: job.index + 1 });
      }
      break;
    }
    case 'leaderSlash': {
      const { radius, halfAngle, windupMs, multiplier } = job.cone ?? legacyFormation.cone;
      const target = host.target() ?? job.fallback;
      host.face(target);
      host.warn({ area: fieldCone(origin, fieldAngle(origin, target), radius, halfAngle), windupMs,
        multiplier, fx: 'koboldSlash', pose: true });
      break;
    }
    case 'moveWarning':
      host.moveWarning(job.warningId, origin);
      if (at < job.endsAt) host.enqueue(Math.min(at + step, job.endsAt), job);
      break;
    case 'spinStart': {
      const { radius, durationMs } = job.spin ?? legacyFormation.spin;
      const warningId = host.warn({ area: fieldCircle(origin, radius), windupMs: durationMs, multiplier: 0, fx: 'quiet', pose: false });
      host.enqueue(at + step, { kind: 'spinTick', warningId, fallback: job.fallback, elapsed: step, nextHit: 0, spin: job.spin });
      break;
    }
    case 'spinTick': {
      const { radius, speed, durationMs, intervalMs, multiplier } = job.spin ?? legacyFormation.spin;
      const target = host.target() ?? job.fallback;
      host.travel(fieldOffset(origin, fieldAngle(origin, target),
        Math.min(Math.hypot(target.x - origin.x, target.y - origin.y), speed * step / 1000)));
      const center = { x: host.source.x, y: host.source.y };
      host.moveWarning(job.warningId, center);
      const spin = job.elapsed * 0.022;
      host.blades(job.elapsed >= durationMs ? [] : [0, Math.PI].map((start) =>
        ({ ...fieldOffset(center, start + spin, radius * 0.7), angle: spin * 2.5, radius: 20 })));
      if (job.elapsed >= durationMs) break;
      const hit = job.elapsed >= job.nextHit;
      if (hit) {
        host.pose();
        host.hit(fieldCircle(center, radius), multiplier);
      }
      host.enqueue(at + step, { ...job, elapsed: job.elapsed + step, nextHit: job.nextHit + (hit ? intervalMs : 0) });
      break;
    }
    case 'throwTick': {
      const { durationMs, multiplier } = job.flight ?? legacyFormation.flight;
      const point = fieldOffset(job.from, job.heading, (job.length ?? 520) * job.elapsed / durationMs);
      const radius = job.radius ?? 28;
      const done = job.elapsed >= durationMs;
      host.blades(done && !host.hasPendingFan() ? [] : [{ ...point, radius, angle: job.elapsed * 0.03 }]);
      const area = fieldCircle(point, radius);
      const target = host.target() ?? job.fallback;
      const hit = !job.hit && isInsideBossArea(area, target.x, target.y);
      if (hit) host.hit(area, multiplier);
      if (!done) host.enqueue(at + step, { ...job, elapsed: job.elapsed + step, hit: job.hit || hit });
      break;
    }
    case 'chargeWindup': {
      const { width, windupMs, durationMs, multiplier } = job.charge ?? legacyFormation.charge;
      const heading = fieldAngle(origin, job.to);
      host.face(job.to);
      host.warn({ area: fieldLine(origin, heading, Math.hypot(job.to.x - origin.x, job.to.y - origin.y), width),
        windupMs, multiplier, fx: 'chargeLine', pose: true,
        koboldCue: { kind: 'swordCharge', to: job.to, durationMs: durationMs === 280 ? undefined : durationMs } });
      break;
    }
    case 'fanStart': {
      const rng = host.random();
      if (!rng) break;
      const { length, radius, windupMs } = job.fan ?? legacyFormation.fan;
      const count = job.count ?? 8;
      const base = rng() * Math.PI;
      host.blades([]);
      host.pose();
      host.effect(origin, radius * 2, { ...slice, volume: 0.35 });
      for (let index = 0; index < count; index++) {
        host.warn({ area: fieldLine(origin, base + index * turn / count, length, radius * 2),
          windupMs, multiplier: 0, fx: 'chargeLine', pose: false });
      }
      host.enqueue(at + windupMs + step, { kind: 'fanTick', fallback: job.fallback, from: origin, base, elapsed: step,
        outgoing: 0, incoming: 0, count: job.count, fan: job.fan });
      break;
    }
    case 'fanTick': {
      const { length, radius, flightMs, pauseMs, multiplier } = job.fan ?? legacyFormation.fan;
      const count = job.count ?? 8;
      const durationMs = 2 * flightMs + pauseMs;
      const travel = Math.min(1, job.elapsed / flightMs, (durationMs - job.elapsed) / flightMs);
      const actual = Array.from({ length: count }, (_, index) =>
        fieldOffset(job.from, job.base + index * turn / count, length * travel));
      const inbound = job.elapsed >= flightMs + pauseMs;
      let hits = inbound ? job.incoming : job.outgoing;
      const target = host.target() ?? job.fallback;
      for (const [index, point] of actual.entries()) {
        const area = fieldCircle(point, radius);
        const bit = 1 << index;
        if ((hits & bit) !== 0 || !isInsideBossArea(area, target.x, target.y)) continue;
        hits |= bit;
        host.hit(area, multiplier);
      }
      host.blades(job.elapsed >= durationMs ? [] : actual.map((point) =>
        ({ ...point, radius: radius * 6 / 7, angle: job.elapsed * 0.018 })));
      if (job.elapsed < durationMs) {
        host.enqueue(at + step, { ...job, elapsed: job.elapsed + step,
          incoming: inbound ? hits : job.incoming, outgoing: inbound ? job.outgoing : hits });
      }
      break;
    }
  }
}

/** 結算犬妖預警的附帶效果。回傳該次警示是否可以對玩家造成傷害。 */
export function executeKoboldCue(cue: KoboldCue, area: BattleBossArea, host: KoboldRuntime): boolean {
  switch (cue.kind) {
    case 'axeDust':
      if (area.kind === 'line') host.effect(cue.to, area.width * 0.8, dust(area.width * 0.8, cue.first));
      break;
    case 'formation':
      if (!host.startFormation(cue.memberId, cue.to)) return false;
      if (area.kind === 'line') {
        host.areaEffect(area, 'charge');
        if (cue.first) host.effect({ x: area.x, y: area.y }, area.width, { sound: 'hammerfall', volume: 0.3, limit: 3 });
      }
      break;
    case 'seismic': {
      const origin = { x: area.x, y: area.y };
      if (cue.first) host.effect(origin, 60, dust(60, true));
      host.areaEffect(area, 'seismic');
      return Math.abs(wrapKoboldAngle(fieldAngle(origin, host.target() ?? cue.fallback) - cue.heading)) > (cue.halfAngle ?? 0.55);
    }
    case 'tripleCut':
      if (area.kind === 'line') {
        const origin = { x: area.x, y: area.y };
        if (cue.first) {
          host.pose();
          host.effect(origin, area.width, slice);
        }
        host.areaEffect(fieldCone(origin, area.angle, area.radius * 0.55, 0.12), 'slash');
      }
      break;
    case 'throwSword':
      if (area.kind === 'line') {
        const from = { x: area.x, y: area.y };
        host.effect(from, area.width, slice);
        host.enqueue(host.at + step, { kind: 'throwTick', fallback: cue.fallback, from, heading: area.angle, elapsed: step,
          hit: false, length: area.radius === 520 ? undefined : area.radius, radius: area.width === 56 ? undefined : area.width / 2,
          flight: cue.flight });
      }
      break;
    case 'swordCharge':
      host.dash({ x: area.x, y: area.y }, cue.to, cue.durationMs ?? legacyFormation.charge.durationMs);
      break;
    case 'comboLine':
      if (cue.first && area.kind === 'line') {
        host.effect(area, area.width, { sound: 'ef_bash', volume: 0.4, limit: 3, shake: { durationMs: 150, magnitude: 3 } });
      }
      break;
    case 'comboCenter':
      shaman(host, { x: area.x, y: area.y }, area.radius, true);
      break;
    case 'chiefSweep':
      for (let index = 0; index < 3; index++) {
        const angle = cue.min + (index + 0.5) * (cue.max - cue.min) / 3;
        shaman(host, fieldOffset(area, angle, area.radius * 0.6), area.radius * 0.22, index === 0);
      }
      break;
  }
  return true;
}
