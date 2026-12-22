import { castOrigin, customParams } from './parameters';
import type { BattleBossArea } from '../../events/combat';
import { FORMATION_STEP_MS } from '../../monsters/boss-formation';
import type { BossAtomHost, BossAtomTask } from '../boss-atom-queue';
import { fieldAngle, fieldCircle, fieldCone, fieldLine, fieldOffset } from '../geometry';
import { legacyFormation, type KoboldCue, type KoboldJob } from '../kobold-encounter-queue';
import type { BossAtomHandlers } from './handlers';

const turn = Math.PI * 2;

/** 場地掌握可用隊員。追擊與範圍預警只依賴施放當下的座標與亂數。 */
type FormationHost = Pick<BossAtomHost, 'now' | 'handle' | 'target' | 'source' | 'rng' | 'rememberRandom' | 'enqueue'
  | 'warnNow' | 'formKobolds' | 'poseKobolds' | 'koboldLeader' | 'koboldCounter'>;

/** 同時刻的區域以登記次序判定，真實傷害共用施放者的保護時間。 */
function warn(
  host: FormationHost, area: BattleBossArea, delayMs: number, windupMs: number, multiplier: number,
  fx: Extract<BossAtomTask, { type: 'warn' }>['fx'], koboldCue?: KoboldCue, trueDamage?: number,
): void {
  host.enqueue({ type: 'warn', handle: host.handle, at: host.now + delayMs, area, windupMs, multiplier,
    fx, pose: false, koboldCue, trueDamage });
}

/** 將需讀取當時目標或追蹤累計進度的工作排至指定時刻。 */
function schedule(host: FormationHost, delayMs: number, job: KoboldJob): void {
  host.enqueue({ type: 'kobold', handle: host.handle, at: host.now + delayMs, job });
}

export const formationHandlers = {
  /** 以施放者為中心，讓場地為存活的同隊成員安排衝鋒路線。 */
  FormSquad(_atom, host) {
    host.formKobolds(fieldAngle(host.source, host.target));
  },

  /** 聯合起手只更新可參與攻擊的隊員。 */
  PoseSquad(_atom, host) {
    host.poseKobolds();
  },

  /** 由場地決定跑者的出生位置與抵達條件。 */
  CallRunners(_atom, host) {
    host.koboldLeader('rally');
  },

  /** 鎖定玩家位置，交由場地管理決鬥邊界。 */
  StartDuel(_atom, host) {
    host.koboldLeader('duel');
  },

  /** 旗幟與首領鎖定時間由場地一起管理。 */
  RaiseBanner(_atom, host) {
    host.koboldLeader('banner');
  },

  /** 啟用受傷反擊，保留窗口開始時的生命值。 */
  CounterWindow(atom, host) {
    host.koboldCounter(atom.durationMs);
  },

  /** 從目前方向開始逐段追蹤。舊工作未指定段數時固定延伸九段。 */
  TrackingTrail(atom, host) {
    schedule(host, 0, { kind: 'axeTrack', fallback: host.target, from: castOrigin(host),
      heading: fieldAngle(host.source, host.target), index: 0, count: atom.count === 9 ? undefined : atom.count,
      segment: customParams(atom.segment, legacyFormation.segment) });
  },

  /** 每波先登記安全扇形再登記圓環。最後一波仍抽取下次轉向以維持亂數順序。 */
  SafeRingWaves(atom, host) {
    const from = castOrigin(host);
    let heading = host.rng() * turn;
    for (let i = 0; i < atom.count; i++) {
      const radius = atom.width + atom.spacing * (i + 1);
      const delay = i * atom.intervalMs;
      warn(host, fieldCone(from, heading, radius, atom.halfAngle), delay, atom.windupMs, 0, 'safe');
      warn(host, { kind: 'ring', ...from, radius, innerRadius: radius - atom.width },
        delay, atom.windupMs, atom.multiplier, 'quiet', { kind: 'seismic', heading, fallback: host.target, first: i === 0,
          halfAngle: atom.halfAngle === 0.55 ? undefined : atom.halfAngle });
      heading += (host.rng() < 0.5 ? -1 : 1) * (atom.minTurn + host.rng() * atom.turnSpread);
    }
  },

  /** 每次預警起手才鎖定位置。找不到目標時改用施放時的座標。 */
  AimedCones(atom, host) {
    const cone = customParams(atom.cone, legacyFormation.cone);
    for (let i = 0; i < atom.count; i++) {
      schedule(host, i * atom.intervalMs, { kind: 'leaderSlash', fallback: host.target, cone });
    }
  },

  /** 追擊開始前，讓預警保持在施放者的即時位置。 */
  PursuitSpin(atom, host) {
    const warningId = host.warnNow({ area: fieldCircle(castOrigin(host), atom.spin.radius), windupMs: atom.windupMs,
      multiplier: 0, fx: 'quiet', pose: false });
    schedule(host, atom.windupMs, { kind: 'spinStart', fallback: host.target,
      spin: customParams(atom.spin, legacyFormation.spin) });
    schedule(host, FORMATION_STEP_MS, { kind: 'moveWarning', warningId, endsAt: host.now + atom.windupMs });
  },

  /** 各線共用施放方向，僅第一線結算時播放音效與姿勢。 */
  LineFan(atom, host) {
    const from = castOrigin(host);
    // 鎖鏈共用隨機起始角，各自只在指定扇區內偏移，保留可閃避的空隙。
    const heading = atom.randomSector ? host.rng() * turn : fieldAngle(from, host.target);
    for (const [index, shift] of atom.offsets.entries()) {
      const angle = heading + shift + (atom.randomSector ? host.rng() * atom.randomSector : 0);
      const delay = (atom.delayMs ?? 0) + index * (atom.intervalMs ?? 0);
      warn(host, fieldLine(from, angle, atom.length, atom.width), delay, atom.windupMs, atom.multiplier,
        'quiet', { kind: 'tripleCut', first: index === 0 });
    }
  },

  /** 直線只負責預警。旋刃依相同的長度與半寬逐步判定首次命中。 */
  ThrowBlade(atom, host) {
    const from = castOrigin(host);
    host.enqueue({ type: 'warn', handle: host.handle, at: host.now,
      area: fieldLine(from, fieldAngle(from, host.target), atom.length, atom.width),
      windupMs: atom.windupMs, multiplier: 0, fx: 'quiet', pose: true,
      koboldCue: { kind: 'throwSword', fallback: host.target, flight: customParams(atom.flight, legacyFormation.flight) } });
  },

  /** 固定衝鋒終點。預警起點使用延遲結束時的施放者位置。 */
  ChargeToOffset(atom, host) {
    schedule(host, atom.delayMs, { kind: 'chargeWindup',
      to: fieldOffset(host.source, fieldAngle(host.source, host.target), atom.length),
      charge: customParams(atom.charge, legacyFormation.charge) });
  },

  /** 在預警開始時抽取旋刃方向，與其他延遲動作共用本次施放的亂數。 */
  ReturningBlades(atom, host) {
    host.rememberRandom();
    schedule(host, atom.delayMs, { kind: 'fanStart', fallback: host.target, count: atom.count === 8 ? undefined : atom.count,
      fan: customParams(atom.fan, legacyFormation.fan) });
  },

  /** 隨機選取等邊三角形的一邊保留缺口，最後才結算內切圓。 */
  TriangleGap(atom, host) {
    const base = host.rng() * turn;
    const length = 2 * Math.sqrt(3) * atom.radius;
    const gap = Math.floor(host.rng() * 3);
    for (let side = 0; side < 3; side++) {
      const facing = base + side * turn / 3;
      const direction = facing + Math.PI / 2;
      const edge = fieldOffset(host.target, facing, atom.radius);
      const sections = side === gap ? [[-length / 2, -atom.gap / 2], [atom.gap / 2, length / 2]] : [[-length / 2, length / 2]];
      for (const [index, [start, end]] of sections.entries()) {
        warn(host, fieldLine(fieldOffset(edge, direction, start!), direction, end! - start!, atom.width),
          0, atom.windupMs, atom.multiplier, 'koboldT3Line', { kind: 'comboLine', first: side === 0 && index === 0 },
          atom.trueDamage);
      }
    }
    warn(host, fieldCircle(host.target, atom.radius), 0, atom.centerMs, atom.multiplier, 'koboldT3',
      { kind: 'comboCenter' }, atom.trueDamage);
  },
} satisfies Partial<BossAtomHandlers<FormationHost>>;
