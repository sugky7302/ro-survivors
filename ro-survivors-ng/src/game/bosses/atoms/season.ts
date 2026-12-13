import { castOrigin, customParams } from './parameters';
import type { BattleBossArea } from '../../events/combat';
import { legacyFestival, type FestivalCue, type FestivalJob } from '../../modes/festival';
import { SHELTER_RADIUS } from '../../monsters/boss-season';
import type { BossAtomFx, BossAtomHost } from '../boss-atom-queue';
import { fieldAngle, fieldCircle, fieldLine, fieldOffset } from '../geometry';
import type { BossAtomHandlers } from './handlers';

const turn = Math.PI * 2;

/** 施放時只鎖定圖樣。追蹤落點與搭檔座標在每段工作開始時讀取。 */
type SeasonHost = Pick<BossAtomHost, 'now' | 'handle' | 'target' | 'source' | 'rng' | 'face' | 'safe' |
  'enqueue' | 'projectile' | 'baseRadius' | 'woodBurst' | 'rememberRandom' | 'holdPeer'>;

/** 每段預警保留原施放識別碼。命中時沿用相同的區域與效果。 */
function warn(
  host: SeasonHost, area: BattleBossArea, delayMs: number, windupMs: number, multiplier: number,
  fx: BossAtomFx, pose: boolean, cue?: FestivalCue,
): void {
  host.enqueue({ type: 'warn', at: host.now + delayMs, handle: host.handle, area, windupMs, multiplier, fx, pose, cue });
}

/** 依相對時間排入需要即時座標的工作。 */
function schedule(host: SeasonHost, delayMs: number, job: FestivalJob): void {
  host.enqueue({ type: 'festival', at: host.now + delayMs, handle: host.handle, job });
}

export const seasonHandlers = {
  /** 共用初始方向，逐段交替轉向。每段的預警在該段衝刺結束時結算。 */
  ZigzagDash(atom, host) {
    const { count, leadMs, stepMs, width, length } = atom;
    const heading = fieldAngle(host.source, host.target);
    const side = host.rng() < 0.5 ? -1 : 1;
    let from = castOrigin(host);
    for (let i = 0; i < count; i++) {
      const angle = heading + (i >= atom.turnAfter ? Math.PI : 0) + side * (i % 2 === 0 ? atom.angle : -atom.angle);
      const to = fieldOffset(from, angle, length);
      if (i === 0) host.face(to);
      const startMs = leadMs + i * stepMs;
      const revealMs = i * leadMs / count;
      warn(host, fieldLine(from, angle, length, width), revealMs, startMs + stepMs - revealMs,
        atom.multiplier, 'crackerLine', false,
        { kind: 'firecracker', point: to, radius: width * 0.7, index: i, audible: i === 0 });
      schedule(host, startMs, { kind: 'dash', to, durationMs: stepMs });
      from = to;
    }
  },

  /** 散射時在施放當下抽取偏移。第一發位於目標中心，但仍保留方向抽樣。 */
  TrackingRain(atom, host) {
    const fallback = host.target;
    const impact = customParams(atom.impact, legacyFestival[atom.style]);
    for (let i = 0; i < atom.count; i++) {
      const delay = i * atom.intervalMs;
      if (atom.style === 'wood' && atom.spread === 0) {
        schedule(host, delay, { kind: 'rootAim', fallback, first: i === 0, impact });
        continue;
      }
      const angle = host.rng() * turn;
      const distance = i === 0 ? 0 : host.rng() * atom.spread;
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance;
      if (atom.style === 'wood') schedule(host, delay, { kind: 'rootAim', fallback, dx, dy, first: i === 0, impact });
      else if (atom.style === 'firecracker') schedule(host, delay, { kind: 'crackerAim', fallback, dx, dy, index: i, impact });
      else schedule(host, delay, { kind: 'cakeAim', fallback, dx, dy, impact });
    }
  },

  /** 所有波次沿水平或垂直軸共用同一偏移，避免三角函式造成座標誤差。 */
  AxisGrid(atom, host) {
    const { target } = host;
    const shift = host.rng() * atom.spacing;
    for (const [wave, { axis, offset }] of atom.waves.entries()) {
      for (let i = 0; i < atom.lanes; i++) {
        const lateral = shift + (i - (atom.lanes - 1) / 2) * atom.spacing + offset;
        const from = axis === 'x' ? { x: target.x - atom.length / 2, y: target.y + lateral }
          : { x: target.x + lateral, y: target.y - atom.length / 2 };
        warn(host, fieldLine(from, axis === 'x' ? 0 : Math.PI / 2, atom.length, atom.width), wave * atom.intervalMs,
          atom.windupMs, atom.multiplier, i === 0 ? 'crackerGridLead' : 'crackerLine', i === 0);
      }
    }
  },

  /** 以目標方向為起點。各波可同時或逐條展開放射線。 */
  RadialLines(atom, host) {
    const origin = castOrigin(host);
    const heading = fieldAngle(origin, host.target);
    for (let wave = 0; wave < atom.waves; wave++) {
      for (let i = 0; i < atom.count; i++) {
        const angle = heading + wave * atom.phaseStep + i * turn / atom.count;
        warn(host, fieldLine(origin, angle, atom.length, atom.width), wave * atom.intervalMs + i * atom.laneGapMs,
          atom.windupMs, atom.multiplier, 'peachLine', i === 0);
      }
    }
  },

  /** 每次向外擴張一對相反方向的圓形預警。只有第一個落點播放音效。 */
  SpiralPairs(atom, host) {
    const base = host.rng() * turn;
    for (let i = 0; i < atom.count; i++) {
      const distance = atom.start + i * atom.stride;
      const first = fieldOffset(host.source, base + i * atom.angleStep, distance);
      const opposite = fieldOffset(host.source, base + Math.PI + i * atom.angleStep, distance);
      warn(host, fieldCircle(first, atom.radius), i * atom.intervalMs, atom.windupMs, atom.multiplier,
        i === 0 ? 'peach' : 'peachQuiet', false);
      warn(host, fieldCircle(opposite, atom.radius), i * atom.intervalMs, atom.windupMs, atom.multiplier, 'peachQuiet', false);
    }
  },

  /** 第一個躲避區靠近目標，其餘靠近施放者。先限制圓心，再套用地形修正。 */
  ShelteredCircle(atom, host) {
    const origin = castOrigin(host);
    const limit = atom.radius - SHELTER_RADIUS;
    const shelters = Array.from({ length: atom.count }, (_, i) => {
      const angle = host.rng() * turn;
      const distance = i === 0 ? atom.nearTarget + host.rng() * atom.targetSpread : atom.nearSource + host.rng() * atom.sourceSpread;
      const point = fieldOffset(i === 0 ? host.target : origin, angle, distance);
      const reach = Math.hypot(point.x - origin.x, point.y - origin.y);
      return host.safe(reach > limit ? fieldOffset(origin, fieldAngle(origin, point), limit) : point);
    });
    host.enqueue({ type: 'warn', at: host.now, handle: host.handle, area: fieldCircle(origin, atom.radius),
      windupMs: atom.windupMs, multiplier: atom.multiplier, fx: 'peachShade', pose: true, shelters });
    for (const point of shelters) warn(host, fieldCircle(point, SHELTER_RADIUS), 0, atom.windupMs, 0, 'safe', false);
  },

  /** 先鎖定中心，再依最小弦長安排周圍落點。每個投射物與預警共用落地時間。 */
  RingVolley(atom, host) {
    const { target, rng } = host;
    const { spacing, projectile } = atom;
    const origin = castOrigin(host);
    const count = atom.minCount + Math.floor(rng() * (atom.maxCount - atom.minCount + 1));
    const base = rng() * turn;
    const spread = Math.max(spacing, spacing / (2 * Math.sin(Math.PI / (count - 1))));
    for (let i = 0; i < count; i++) {
      const point = i === 0 ? target
        : host.safe(fieldOffset(target, base + (i - 1) * turn / (count - 1), spread + rng() * atom.jitter));
      const height = projectile.height + rng() * projectile.heightSpread;
      const spin = (rng() < 0.5 ? -1 : 1) * (projectile.spin + rng() * projectile.spinSpread);
      host.projectile(origin, point, projectile.radius, atom.windupMs, height, 'peach', spin);
      warn(host, fieldCircle(point, atom.radius), 0, atom.windupMs, atom.multiplier, i === 0 ? 'peach' : 'peachQuiet', false);
    }
  },

  /** 各波隨機留下一個安全扇區，其餘扇區依實際登記順序加長預警。 */
  SectorWaves(atom, host) {
    const origin = castOrigin(host);
    const heading = fieldAngle(origin, host.target);
    const halfAngle = Math.PI / atom.sectors;
    for (let wave = 0; wave < atom.waves; wave++) {
      const safe = Math.floor(host.rng() * atom.sectors);
      let index = 0;
      for (let sector = 0; sector < atom.sectors; sector++) {
        if (sector === safe) continue;
        const i = index++;
        const angle = heading + wave * halfAngle + sector * turn / atom.sectors;
        warn(host, { kind: 'cone', ...origin, angle, halfAngle, radius: atom.radius }, wave * atom.intervalMs + i * atom.laneGapMs,
          atom.windupMs + i * atom.windupStepMs, atom.multiplier, 'woodQuake', true,
          { kind: 'woodBurst', point: fieldOffset(origin, angle, atom.radius * 0.55),
            radius: atom.radius * 0.35, audible: i === 0, delayMs: 0 });
      }
    }
  },

  /** 回程從去程終點出發，隨機向左或向右偏轉。 */
  ReboundLine(atom, host) {
    const origin = castOrigin(host);
    const heading = fieldAngle(origin, host.target);
    const end = fieldOffset(origin, heading, atom.length);
    const returning = heading + Math.PI + (host.rng() < 0.5 ? -atom.returnAngle : atom.returnAngle);
    for (const [i, { from, angle }] of [{ from: origin, angle: heading }, { from: end, angle: returning }].entries()) {
      warn(host, fieldLine(from, angle, atom.length, atom.width), i * atom.intervalMs, atom.windupMs + i * atom.windupStepMs,
        atom.multiplier, 'woodLine', i === 0, { kind: 'woodBurst', point: fieldOffset(from, angle, atom.length),
          radius: atom.width * 0.7, audible: i === 0, delayMs: atom.burstDelayMs });
    }
  },

  /** 起手效果使用當前體型。各段圓環到期時重新取施放者位置。 */
  PulsingRing(atom, host) {
    host.woodBurst(castOrigin(host), host.baseRadius * atom.burstScale, true);
    const impact = customParams(atom.impact, legacyFestival.ring);
    for (let i = 0; i < atom.count; i++) {
      schedule(host, atom.delayMs + i * atom.intervalMs, { kind: 'thornRing', innerRadius: host.baseRadius * atom.innerScale, impact });
    }
  },

  /** 從目標外圍向內產生直線，左右交替偏移並延遲播放落點特效。 */
  OffsetLines(atom, host) {
    const phase = host.rng() * turn;
    for (let i = 0; i < atom.count; i++) {
      const angle = phase + i * turn / atom.count;
      const lateral = (i % 2 === 0 ? 1 : -1) * (atom.offset + host.rng() * atom.spread);
      const from = fieldOffset(fieldOffset(host.target, angle + Math.PI / 2, lateral), angle, atom.length * atom.reach);
      const toward = angle + Math.PI;
      warn(host, fieldLine(from, toward, atom.length, atom.width), i * atom.intervalMs, atom.windupMs + i * atom.windupStepMs,
        atom.multiplier, 'fallingWood', true, { kind: 'woodBurst', point: fieldOffset(from, toward, atom.length * 0.75),
          radius: atom.width, audible: i === 0, delayMs: atom.burstDelayMs });
    }
  },

  /** 中心圓與外環交替結算。第一段預警自帶音效及地面特效。 */
  AlternatingRings(atom, host) {
    const origin = castOrigin(host);
    for (let i = 0; i < atom.count; i++) {
      const center = i % 2 === 0;
      const area: BattleBossArea = center ? fieldCircle(origin, atom.innerRadius)
        : { kind: 'ring', ...origin, innerRadius: atom.innerRadius, radius: atom.radius };
      warn(host, area, i * atom.intervalMs, atom.windupMs, atom.multiplier, i === 0 ? 'mochiQuakeLead' : 'mochiQuake', true,
        i > 0 ? { kind: 'cake', point: origin, radius: center ? atom.innerRadius : atom.radius * 0.8 } : undefined);
    }
  },

  /** 保留亂數供各次瞄準使用。自訂次數需明確記錄最後一發。 */
  StickyVolley(atom, host) {
    host.rememberRandom();
    const shot = customParams(atom.shot, legacyFestival.sticky);
    for (let index = 0; index < atom.count; index++) {
      schedule(host, index * atom.intervalMs, { kind: 'stickyMochi', fallback: host.target, index, shot,
        last: atom.count === 5 ? undefined : index === atom.count - 1 });
    }
  },

  /** 同次傳遞共用搭檔，奇數索引從搭檔返回施放者。 */
  RelayVolley(atom, host) {
    host.holdPeer();
    const shot = customParams(atom.shot, legacyFestival.relay);
    for (let index = 0; index < atom.count; index++) {
      schedule(host, index * atom.intervalMs, { kind: 'mochiPass', fallback: host.target, index, shot,
        last: atom.count === 3 ? undefined : index === atom.count - 1 });
    }
  },
} satisfies Partial<BossAtomHandlers<SeasonHost>>;
