import type { BattleBossArea, BattleBossAreaFx, BattleBossBlade } from '../battle-state';
import type { BossAtomTask } from './boss-atom-queue';
import type { Impact, Point } from './cast';
import { isInsideBossArea } from './geometry';
import { koboldAngle, koboldCircle, koboldCone, koboldLine, koboldOffset } from './kobold-encounter-atoms';
import type { KoboldCue, KoboldJob } from './kobold-encounter-queue';

const turn = Math.PI * 2;
const slice = { sound: 'hammerfall', volume: 0.3, limit: 3 } as const;

/** 犬妖動作讀取戰場及目前來源。原招式的傷害識別跟隨每個工作。 */
export interface KoboldRuntime {
  readonly at: number;
  readonly source: Point;
  target(): Point | undefined;
  random(): (() => number) | undefined;
  face(point: Point): void;
  pose(): void;
  travel(point: Point): void;
  dash(from: Point, to: Point, durationMs: number): void;
  blades(value: readonly BattleBossBlade[]): void;
  moveWarning(id: number, point: Point): void;
  warn(warning: Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'at' | 'handle' | 'skillKey'>): number;
  enqueue(at: number, job: KoboldJob): void;
  effect(point: Point, radius: number, impact: Impact): void;
  areaEffect(area: BattleBossArea, style: BattleBossAreaFx): void;
  hit(area: BattleBossArea, multiplier: number): void;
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
  host.areaEffect(koboldCircle(center, radius), 'shaman');
  if (first) host.effect(center, radius, { sound: 'ef_soulstrike', volume: 0.4, limit: 3,
    shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) } });
}

/** 推進追蹤裂地及旋刃。命中過的往返刀刃以位元記錄。 */
export function advanceKoboldJob(job: KoboldJob, host: KoboldRuntime): void {
  const { at } = host;
  const origin = { x: host.source.x, y: host.source.y };
  switch (job.kind) {
    case 'axeTrack': {
      const target = host.target() ?? job.fallback;
      const heading = job.heading + Math.max(-0.35, Math.min(0.35, wrapKoboldAngle(koboldAngle(job.from, target) - job.heading)));
      const to = koboldOffset(job.from, heading, 70);
      host.warn({ area: koboldLine(job.from, heading, 70, 64), windupMs: 450, multiplier: 1.9, fx: 'quiet',
        pose: false, koboldCue: { kind: 'axeDust', to, first: job.index === 0 } });
      if (job.index < 8) host.enqueue(at + 260, { ...job, heading, from: to, index: job.index + 1 });
      break;
    }
    case 'leaderSlash': {
      const target = host.target() ?? job.fallback;
      host.face(target);
      host.warn({ area: koboldCone(origin, koboldAngle(origin, target), 470, 0.32), windupMs: 750,
        multiplier: 2.2, fx: 'koboldSlash', pose: true });
      break;
    }
    case 'moveWarning':
      host.moveWarning(job.warningId, origin);
      if (at < job.endsAt) host.enqueue(Math.min(at + 20, job.endsAt), job);
      break;
    case 'spinStart': {
      const warningId = host.warn({ area: koboldCircle(origin, 120), windupMs: 3000, multiplier: 0, fx: 'quiet', pose: false });
      host.enqueue(at + 20, { kind: 'spinTick', warningId, fallback: job.fallback, elapsed: 20, nextHit: 0 });
      break;
    }
    case 'spinTick': {
      const target = host.target() ?? job.fallback;
      host.travel(koboldOffset(origin, koboldAngle(origin, target),
        Math.min(Math.hypot(target.x - origin.x, target.y - origin.y), 95 * 20 / 1000)));
      const center = { x: host.source.x, y: host.source.y };
      host.moveWarning(job.warningId, center);
      const spin = job.elapsed * 0.022;
      host.blades(job.elapsed >= 3000 ? [] : [0, Math.PI].map((start) =>
        ({ ...koboldOffset(center, start + spin, 84), angle: spin * 2.5, radius: 20 })));
      if (job.elapsed >= 3000) break;
      const hit = job.elapsed >= job.nextHit;
      if (hit) {
        host.pose();
        host.hit(koboldCircle(center, 120), 1.4);
      }
      host.enqueue(at + 20, { ...job, elapsed: job.elapsed + 20, nextHit: job.nextHit + (hit ? 500 : 0) });
      break;
    }
    case 'throwTick': {
      const point = koboldOffset(job.from, job.heading, 520 * job.elapsed / 480);
      host.blades([{ ...point, radius: 28, angle: job.elapsed * 0.03 }]);
      const area = koboldCircle(point, 28);
      const target = host.target() ?? job.fallback;
      const hit = !job.hit && isInsideBossArea(area, target.x, target.y);
      if (hit) host.hit(area, 2);
      if (job.elapsed < 480) host.enqueue(at + 20, { ...job, elapsed: job.elapsed + 20, hit: job.hit || hit });
      break;
    }
    case 'chargeWindup': {
      const heading = koboldAngle(origin, job.to);
      host.face(job.to);
      host.warn({ area: koboldLine(origin, heading, Math.hypot(job.to.x - origin.x, job.to.y - origin.y), 76),
        windupMs: 650, multiplier: 2, fx: 'chargeLine', pose: true, koboldCue: { kind: 'swordCharge', to: job.to } });
      break;
    }
    case 'fanStart': {
      const rng = host.random();
      if (!rng) break;
      const base = rng() * Math.PI;
      host.blades([]);
      host.pose();
      host.effect(origin, 56, { ...slice, volume: 0.35 });
      for (let index = 0; index < 8; index++) {
        host.warn({ area: koboldLine(origin, base + index * turn / 8, 300, 56),
          windupMs: 700, multiplier: 0, fx: 'chargeLine', pose: false });
      }
      host.enqueue(at + 720, { kind: 'fanTick', fallback: job.fallback, from: origin, base, elapsed: 20, outgoing: 0, incoming: 0 });
      break;
    }
    case 'fanTick': {
      const travel = Math.min(1, job.elapsed / 450, (1120 - job.elapsed) / 450);
      const actual = Array.from({ length: 8 }, (_, index) => koboldOffset(job.from, job.base + index * turn / 8, 300 * travel));
      const inbound = job.elapsed >= 670;
      let hits = inbound ? job.incoming : job.outgoing;
      const target = host.target() ?? job.fallback;
      for (const [index, point] of actual.entries()) {
        const area = koboldCircle(point, 28);
        const bit = 1 << index;
        if ((hits & bit) !== 0 || !isInsideBossArea(area, target.x, target.y)) continue;
        hits |= bit;
        host.hit(area, 2);
      }
      host.blades(job.elapsed >= 1120 ? [] : actual.map((point) => ({ ...point, radius: 24, angle: job.elapsed * 0.018 })));
      if (job.elapsed < 1120) {
        host.enqueue(at + 20, { ...job, elapsed: job.elapsed + 20,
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
      host.effect(cue.to, 64 * 0.8, dust(64 * 0.8, cue.first));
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
      return Math.abs(wrapKoboldAngle(koboldAngle(origin, host.target() ?? cue.fallback) - cue.heading)) > 0.55;
    }
    case 'tripleCut':
      if (area.kind === 'line') {
        const origin = { x: area.x, y: area.y };
        if (cue.first) {
          host.pose();
          host.effect(origin, 60, slice);
        }
        host.areaEffect(koboldCone(origin, area.angle, 520 * 0.55, 0.12), 'slash');
      }
      break;
    case 'throwSword':
      if (area.kind === 'line') {
        const from = { x: area.x, y: area.y };
        host.effect(from, 56, slice);
        host.enqueue(host.at + 20, { kind: 'throwTick', fallback: cue.fallback, from, heading: area.angle, elapsed: 20, hit: false });
      }
      break;
    case 'swordCharge':
      host.dash({ x: area.x, y: area.y }, cue.to, 280);
      break;
    case 'comboLine':
      if (cue.first) host.effect(area, 64, { sound: 'ef_bash', volume: 0.4, limit: 3, shake: { durationMs: 150, magnitude: 3 } });
      break;
    case 'comboCenter':
      shaman(host, { x: area.x, y: area.y }, 170, true);
      break;
    case 'chiefSweep':
      for (let index = 0; index < 3; index++) {
        shaman(host, koboldOffset(area, cue.min + (index + 0.5) * (cue.max - cue.min) / 3, 432), 158.4, index === 0);
      }
      break;
  }
  return true;
}
