import type { BattleBossArea } from '../events/combat';
import type { BossAtomHandlers } from './atoms/handlers';
import type { BossAtomHost, BossAtomTask } from './boss-atom-queue';
import type { Point } from './cast';

/** 劍技、分身與火焰招式共用的預警及定位能力。 */
type PhaseTwoHost = Pick<BossAtomHost,
  'now' | 'handle' | 'source' | 'target' | 'lockedTarget' | 'rng' | 'safe' | 'face' | 'pose' | 'rememberRandom' | 'enqueue'>;

/** 同時識別預警樣式及命中效果。 */
type WarningFx = Extract<BossAtomTask, { type: 'warn' }>['fx'];
const tau = Math.PI * 2;

/** 依角度及世界距離平移一個地面座標。 */
function offset(from: Point, angle: number, distance: number): Point {
  return { x: from.x + Math.cos(angle) * distance, y: from.y + Math.sin(angle) * distance };
}

/** 以舊招式的欄位順序建立直線預警。 */
function line(from: Point, angle: number, length: number, width: number): BattleBossArea {
  return { kind: 'line', ...from, angle, radius: length, width };
}

/** 同時刻的預警依登記順序結算，不能依形狀重新排序。 */
function warn(
  host: PhaseTwoHost, at: number, area: BattleBossArea, windupMs: number,
  multiplier: number, fx: WarningFx, pose = false,
): void {
  host.enqueue({ type: 'warn', at, handle: host.handle, area, windupMs, multiplier, fx, pose });
}

export const phaseTwoAtoms = {
  /** 決定首刀角度與旋轉方向後，依序登記五道斬擊。 */
  ThousandCuts(_atom, host) {
    const { now, target, rng } = host;
    const base = rng() * Math.PI;
    const side = rng() < 0.5 ? 1 : -1;
    host.face(target);
    for (let i = 0; i < 5; i++) {
      const angle = base + side * i * Math.PI / 5;
      warn(host, now + i * 120, line(offset(target, angle, -380), angle, 760, 60), 900 + i * 160, 1.6, 'ghostLine', true);
    }
  },

  /** 依序登記分身現身、攻擊與消失，落點須在可行走區域。 */
  WanderingShadows(_atom, host) {
    const { now, handle, target, rng } = host;
    const base = rng() * tau;
    host.enqueue({ type: 'shadowIntro', at: now, handle });
    for (let i = 0; i < 3; i++) {
      const place = host.safe(offset(target, base + i * tau / 3, 190));
      const angle = Math.atan2(target.y - place.y, target.x - place.x);
      warn(host, now + (300 + i * 175), { kind: 'cone', ...place, radius: 260, angle, halfAngle: 0.45 },
        900 + i * 325, 1.8, 'shadowCone');
      const strike = 1200 + i * 500;
      host.enqueue({ type: 'shadowSurface', at: now + (strike - 150), handle, to: place, aim: target });
      if (i < 2) host.enqueue({ type: 'shadowFade', at: now + strike, handle });
    }
  },

  /** 先登記劍氣外環，再標記同時到期的中心安全區。 */
  DrawSword(_atom, host) {
    const { now } = host;
    const from = { x: host.source.x, y: host.source.y };
    warn(host, now, { kind: 'ring', ...from, radius: 430, innerRadius: 110 }, 1500, 1.9, 'sword', true);
    warn(host, now, { kind: 'circle', ...from, radius: 110 }, 1500, 0, 'safe');
  },

  /** 以同一個起始角度排入兩波交叉斬擊。 */
  SpinningCross(_atom, host) {
    const { now, target, rng } = host;
    const base = rng() * Math.PI;
    host.face(target);
    for (let wave = 0; wave < 2; wave++) {
      for (let i = 0; i < 2; i++) {
        const angle = base + wave * Math.PI / 4 + i * Math.PI / 2;
        warn(host, now + wave * 750, line(offset(target, angle, -450), angle, 900, 70), 900, 1.8,
          i === 0 ? 'ghostLine' : 'quietSlash', true);
      }
    }
  },

  /** 兩波斜線共用一次隨機偏移，每波只播放一次主要效果。 */
  WanderingSpirit(_atom, host) {
    const { now, target, rng } = host;
    const gap = rng() * 230;
    host.pose(now);
    for (let wave = 0; wave < 2; wave++) {
      const angle = wave === 0 ? Math.PI / 4 : -Math.PI / 4;
      for (let i = -5; i <= 5; i++) {
        const point = offset(offset(target, angle + Math.PI / 2, gap + i * 230), angle, -950);
        warn(host, now + wave * 1300, line(point, angle, 1900, 70), 1100, 2,
          i === -5 ? 'ghostLine' : 'quietSlash', i === -5);
      }
    }
  },

  /** 保留亂數狀態並以鎖定位置作為各次閃現的備援目標。 */
  ShadowBlink(atom, host) {
    const { now, handle } = host;
    host.rememberRandom();
    for (let i = 0; i < atom.count; i++) {
      host.enqueue({ type: 'blinkStart', at: now + i * atom.gapMs, handle, fallback: host.lockedTarget,
        radius: atom.radius, multiplier: atom.multiplier, windupMs: atom.windupMs, last: i === atom.count - 1,
        ...(atom.fadeMs && { fadeMs: atom.fadeMs }), ...(atom.style && { fx: atom.style }) });
    }
  },

  /** 依序決定每一波落點與飛行軌跡，維持續玩時的亂數順序。 */
  EmberRain(atom, host) {
    const { now, handle, rng } = host;
    // 起手的抽樣會影響後續所有落點，即使未使用結果也必須保留。
    rng();
    host.pose(now);
    for (let i = 0; i < atom.count; i++) {
      const angle = rng() * tau;
      const distance = i === 0 ? 0 : rng() * atom.spread;
      const sign = rng() < 0.5 ? -1 : 1;
      const emberOffset = { x: sign * (90 + rng() * 60), y: -30 - rng() * 40 };
      const height = 280 + rng() * 80;
      host.enqueue({ type: 'emberAim', at: now + i * atom.intervalMs, handle, fallback: host.lockedTarget,
        dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance, radius: atom.radius,
        windupMs: atom.windupMs, multiplier: atom.multiplier, fireMs: atom.fireMs, first: i === 0,
        offset: emberOffset, height, emberRadius: atom.radius * 0.28 * atom.ballSize / 800 });
    }
  },

  /** 以施放時的方向建立首道火焰預警，後續波次各自起手。 */
  BlazeCone(atom, host) {
    const { now, handle, target } = host;
    const from = { x: host.source.x, y: host.source.y };
    const angle = Math.atan2(target.y - from.y, target.x - from.x);
    host.face(target);
    warn(host, now, { kind: 'cone', ...from, angle, halfAngle: atom.halfAngle, radius: atom.radius },
      atom.windupMs, atom.multiplier, 'blazeCone', true);
    for (let index = 1; index < (atom.count ?? 1); index++) {
      host.enqueue({ type: 'blazeWindup', at: now + index * (atom.gapMs ?? 0), handle,
        fallback: host.lockedTarget, radius: atom.radius, halfAngle: atom.halfAngle,
        windupMs: atom.windupMs, multiplier: atom.multiplier });
    }
  },

  /** 將月火預警固定在施放時的首領位置。 */
  FireMoon(atom, host) {
    const { now } = host;
    const from = { x: host.source.x, y: host.source.y };
    warn(host, now, { kind: 'circle', ...from, radius: atom.radius }, atom.windupMs, atom.multiplier, 'moonHit', true);
  },
} satisfies Partial<BossAtomHandlers<PhaseTwoHost>>;
