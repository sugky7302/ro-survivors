import { castOrigin, customParams } from './parameters';
import { fieldAngle, fieldCircle, fieldLine, fieldOffset } from '../geometry';
import type { BossAtomHost } from '../boss-atom-queue';
import { goblinSegment } from '../goblin-attacks';
import { legacySiege, type GoblinJob } from '../goblin-encounter-queue';
import { furyDurationMs } from '../goblin-encounter-runtime';
import { THRONE_CENTER, THRONE_RADIUS, throneEdgeDistance } from '../goblin_throne/encounter';
import type { BossAtomHandlers } from './handlers';

const turn = Math.PI * 2;
const hammer = { sound: 'hammerfall', volume: 0.3, limit: 3 } as const;

/** 依施放識別碼排入可還原的工作。延遲由本次施放時間起算。 */
function schedule(host: BossAtomHost, delayMs: number, job: GoblinJob): void {
  host.enqueue({ type: 'goblin', at: host.now + delayMs, handle: host.handle, job });
}

export const siegeHandlers = {
  /** 預警結束才開始旋轉。外緣顯示範圍，只有旋轉的線段判定命中。 */
  SpinningLine({ spin, windupMs }, host) {
    const from = castOrigin(host);
    const heading = fieldAngle(from, host.target);
    const sign = host.rng() < 0.5 ? -1 : 1;
    const traceId = host.nextTrace();
    host.enqueue({ type: 'warn', at: host.now, handle: host.handle, area: fieldLine(from, heading, spin.radius, spin.width),
      windupMs, multiplier: 0, fx: 'quiet', pose: false });
    host.trace(traceId, 'spear', [{ kind: 'ring', ...from, radius: spin.radius, innerRadius: spin.radius - spin.rim }]);
    schedule(host, windupMs + 20, { kind: 'spinSpear', from, heading, sign, traceId, elapsed: 20, hit: false,
      settings: customParams(spin, legacySiege.spin) });
  },

  /** 命中直線後才拉近目標，並在牽引完成後預警第二次攻擊。 */
  PullLine({ length, width, windupMs, multiplier, pull }, host) {
    const area = fieldLine(castOrigin(host), fieldAngle(host.source, host.target), length, width);
    host.enqueue({ type: 'warn', at: host.now, handle: host.handle, area, windupMs, multiplier,
      fx: 'goblinHammer', pose: true, goblinCue: { kind: 'hook', settings: customParams(pull, legacySiege.pull) } });
  },

  /** 網子飛行時固定落點。落地後必定跳躍，只有命中時附加緩速。 */
  ThrownSnare({ radius, spin, windupMs, multiplier, snare }, host) {
    const traceId = host.nextTrace();
    const rotation = (host.rng() < 0.5 ? -1 : 1) * spin;
    const angle = host.rng() * turn;
    const from = castOrigin(host);
    const elapsed = Math.min(20, windupMs);
    host.effect(from, radius, { ...hammer, volume: 0.2 });
    schedule(host, elapsed, { kind: 'netFlight', from, to: host.target, angle, spin: rotation, elapsed,
      flightMs: windupMs === 950 ? undefined : windupMs });
    host.enqueue({ type: 'warn', at: host.now, handle: host.handle, area: fieldCircle(host.target, radius),
      windupMs, multiplier, fx: 'quiet', pose: true,
      goblinCue: { kind: 'net', goal: host.target, traceId, settings: customParams(snare, legacySiege.snare) } });
  },

  /** 每次投擲時重新瞄準，並以索引保留相鄰投射物的落地位置。 */
  ThrowVolley({ count, intervalMs, impact }, host) {
    const settings = customParams(impact, legacySiege.throw);
    for (let index = 0; index < count; index++) {
      schedule(host, index * intervalMs, { kind: 'startSpears', fallback: host.target, index, settings });
    }
  },

  /** 直線結算後從末端開始追蹤，即使首段落空仍可接續。 */
  ChasingLine({ length, width, windupMs, multiplier, hops }, host) {
    const area = fieldLine(castOrigin(host), fieldAngle(host.source, host.target), length, width);
    host.enqueue({ type: 'warn', at: host.now, handle: host.handle, area, windupMs, multiplier, fx: 'quiet', pose: true,
      goblinCue: { kind: 'lightningTrident', fallback: host.target, settings: customParams(hops, legacySiege.hops) } });
  },

  /** 往投擲落點轉向。飛行和落地後的旋臂共用旋轉方向。 */
  OrbitingArms({ offset: distance, arms }, host) {
    const from = castOrigin(host);
    const landing = fieldOffset(host.target, fieldAngle(from, host.target), distance);
    const sign = host.rng() < 0.5 ? -1 : 1;
    const initial = host.rng() * turn;
    const traceId = host.nextTrace();
    host.face(landing);
    host.pose(host.now);
    host.effect(from, 40, hammer);
    schedule(host, 20, { kind: 'tridentFlight', from, to: landing, sign, elapsed: 20 });
    schedule(host, 520, { kind: 'startTrident', point: landing, sign, initial, traceId,
      settings: customParams(arms, legacySiege.arms) });
  },

  /** 同時顯示所有螺旋落點，沿著螺旋依序結算。 */
  SpiralBursts({ count, turns, start, spread, radius, windupMs, intervalMs, multiplier, soundEvery }, host) {
    const angle = host.rng() * turn;
    const sign = host.rng() < 0.5 ? -1 : 1;
    host.effect(host.target, radius, { sound: 'ef_coin', volume: 0.4, limit: 3 });
    for (let i = 0; i < count; i++) {
      const ratio = i / (count - 1);
      const point = fieldOffset(host.target, angle + sign * ratio * turns * turn, start + ratio * spread);
      host.enqueue({ type: 'warn', at: host.now, handle: host.handle, area: fieldCircle(point, radius),
        windupMs: windupMs + i * intervalMs, multiplier, fx: 'quiet', pose: false,
        goblinCue: { kind: 'treasure', point, first: i % soundEvery === 0 } });
    }
  },

  /** 選定缺口所在邊與邊上的相對位置。收縮終點與中央特效共用同一時刻。 */
  ClosingSquare({ gapSpread, burstRadius, border }, host) {
    const side = Math.floor(host.rng() * 4);
    const gap = 0.5 + (host.rng() - 0.5) * gapSpread;
    const traceId = host.nextTrace();
    host.effect(host.target, border.start, { sound: 'mc_loud', volume: 0.35, limit: 2 });
    schedule(host, 20, { kind: 'siege', center: host.target, side, gap, traceId, elapsed: 20, hit: false,
      settings: customParams(border, legacySiege.border) });
    schedule(host, border.windupMs + border.durationMs,
      { kind: 'tridentBurst', point: host.target, radius: burstRadius, durationMs: 200, magnitude: 4 });
  },

  /** 掃擊命中後才在玩家當前位置播放雷擊。 */
  ThunderCone({ radius, halfAngle, windupMs, multiplier }, host) {
    host.enqueue({ type: 'warn', at: host.now, handle: host.handle,
      area: { kind: 'cone', ...castOrigin(host), angle: fieldAngle(host.source, host.target), radius, halfAngle },
      windupMs, multiplier, fx: 'plainSlash', pose: true, goblinCue: { kind: 'sweep', fallback: host.target } });
  },

  /** 每波依最新位置重新瞄準，落點受王座邊界限制。 */
  PursuitDashes({ count, intervalMs, dash }, host) {
    const settings = customParams(dash, legacySiege.dash);
    for (let i = 0; i < count; i++) schedule(host, i * intervalMs, { kind: 'lunge', fallback: host.target, settings });
  },

  /** 由場地檢查王座中心的可通行落點與起跳時間。 */
  ThroneJump({ windupMs, radius, multiplier }, host) {
    host.goblinJump(THRONE_CENTER, windupMs, radius, multiplier);
  },

  /** 每波覆蓋王座的兩個對角象限。施放時先抽完所有落雷位置。 */
  AlternatingQuadrants({ count, delayMs, intervalMs, windupMs, spread, multiplier, finishMs }, host) {
    const center = THRONE_CENTER;
    for (let wave = 0; wave < count; wave++) {
      const delay = delayMs + wave * intervalMs;
      const direction = wave % 2 ? 1 : -1;
      schedule(host, delay, { kind: 'moatPose' });
      for (const x of [-1, 1]) {
        const y = x * -direction;
        const from = { x: center.x + (x < 0 ? -THRONE_RADIUS : 0), y: center.y + y * THRONE_RADIUS / 2 };
        const point = { x: center.x + x * THRONE_RADIUS / 2, y: from.y };
        const effects = Array.from({ length: 3 }, () => ({
          x: point.x + (host.rng() - 0.5) * spread, y: point.y + (host.rng() - 0.5) * spread,
        }));
        host.enqueue({ type: 'warn', at: host.now + delay, handle: host.handle,
          area: fieldLine(from, 0, THRONE_RADIUS, THRONE_RADIUS), windupMs, multiplier, fx: 'quiet', pose: false,
          goblinCue: { kind: 'moat', center: point, effects, first: x < 0 } });
      }
    }
    schedule(host, finishMs, { kind: 'moatEnd' });
  },

  /** 預抽每次落雷偏移量，波次到期後才取得最新目標。 */
  PursuitStorm({ count, delayMs, intervalMs, spread, impact }, host) {
    const settings = customParams(impact, legacySiege.storm);
    host.effect(castOrigin(host), impact.radius, { fx: 'str_lightning', sound: 'ef_thunderstorm', volume: 0.3, limit: 3 });
    for (let i = 0; i < count; i++) {
      schedule(host, delayMs + i * intervalMs, { kind: 'storm', fallback: host.target, settings,
        dx: (host.rng() - 0.5) * spread, dy: (host.rng() - 0.5) * spread, first: i === 0 });
    }
  },

  /** 各波缺口等角旋轉。直到最後一圈消失並結束收招才解除鎖定。 */
  InwardRings({ count, delayMs, intervalMs, angleStep, recoveryMs, ring }, host) {
    const initial = host.rng() * turn;
    const sign = host.rng() < 0.5 ? -1 : 1;
    const settings = customParams(ring, legacySiege.ring);
    for (let i = 0; i < count; i++) {
      schedule(host, delayMs + i * intervalMs, { kind: 'furyStart', heading: initial + sign * i * angleStep,
        first: i === 0, settings });
    }
    host.lockFor(delayMs + (count - 1) * intervalMs + furyDurationMs(ring.speed) + recoveryMs);
  },

  /** 隨機保留一條安全通道。被略過的通道仍占用原本的時間間隔。 */
  GuardLanes({ count, length, width, windupMs, intervalMs, trueDamage }, host) {
    const angle = host.rng() * turn;
    const missing = Math.floor(host.rng() * count);
    for (let row = 0; row < count; row++) {
      if (row === missing) continue;
      const from = fieldOffset(fieldOffset(host.target, angle, -length / 2), angle + Math.PI / 2, (row - (count - 1) / 2) * width);
      host.enqueue({ type: 'warn', at: host.now, handle: host.handle, area: fieldLine(from, angle, length, width),
        windupMs: windupMs + row * intervalMs, multiplier: 0, trueDamage, fx: 'koboldT3Line', pose: false,
        goblinCue: { kind: 'guards', center: from, radius: width, first: row === 0 } });
    }
  },

  /** 每波兩條互相垂直的直線延伸到王座邊界外，只有第一條播放音效。 */
  CrossGuards({ count, width, turn: rotation, spread, padding, windupMs, intervalMs, trueDamage }, host) {
    const base = Math.PI / 4 + (host.rng() - 0.5) * spread;
    for (let wave = 0; wave < count; wave++) {
      for (const axis of [0, 1]) {
        const angle = base + axis * Math.PI / 2 + wave * rotation;
        const back = throneEdgeDistance(host.target, angle + Math.PI) + padding;
        const forward = throneEdgeDistance(host.target, angle) + padding;
        const center = fieldOffset(host.target, angle, -back);
        host.enqueue({ type: 'warn', at: host.now, handle: host.handle, area: fieldLine(center, angle, back + forward, width),
          windupMs: windupMs + wave * intervalMs, multiplier: 0, trueDamage, fx: 'koboldT3Line', pose: false,
          goblinCue: { kind: 'guards', center, radius: width, first: axis === 0 } });
      }
    }
  },

  /** 依施放時的目標登記落雷圓區及相連直線。落雷不會重新瞄準。 */
  ShamanChain({ count }, host) {
    const { now, handle, target, rng } = host;
    host.face(target);
    host.pose(now);
    const points = [target];
    for (let i = 1; i < count; i++) points.push(fieldOffset(points[i - 1]!, rng() * turn, 260));
    for (const [i, point] of points.entries()) {
      const at = now + i * 350;
      host.enqueue({ type: 'warn', at, handle, area: fieldCircle(point, 95), windupMs: 1200,
        multiplier: 0, fx: 'koboldT3', pose: false,
        goblinCue: { kind: 'shaman', point, radius: 95, first: i === 0 }, trueDamage: 0.3 });
      if (i > 0) {
        host.enqueue({ type: 'warn', at, handle, area: goblinSegment(points[i - 1]!, point, 54), windupMs: 1200,
          multiplier: 0, fx: 'koboldT3Line', pose: false, trueDamage: 0.3 });
      }
    }
  },
} satisfies Partial<BossAtomHandlers>;
