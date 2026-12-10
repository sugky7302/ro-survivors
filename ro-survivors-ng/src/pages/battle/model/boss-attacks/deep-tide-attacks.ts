import specs from '../../data/deep-tide-attacks.data.json';
import type { BattleBossArea } from '../battle-state';
import type { AreaImpact, BossAttack, BossCast, Point } from './cast';

/** 資料定義施放條件，工廠依場上座標建立該次招式。 */
type TideSpec = (typeof specs)['charge'];

const WATER = { areaFx: 'wave', fx: 'str_waterhit', sound: 'water_spray', volume: 0.35, limit: 3 } satisfies AreaImpact;
const SURGE = { areaFx: 'wave_inner', sound: 'waves', volume: 0.4, limit: 2 } satisfies AreaImpact;
const LORD_WAVE = { areaFx: 'deep_tide_wave', tint: 'deepTide' } satisfies AreaImpact;
const LORD_SURGE = { ...SURGE, ...LORD_WAVE } satisfies AreaImpact;
const PILLAR_WAVE = { ...LORD_WAVE, sound: WATER.sound, volume: WATER.volume, limit: WATER.limit } satisfies AreaImpact;

/** 新舊排程共用深潮的地面特效、音效與預警著色。 */
export const deepTideImpacts = {
  tideWater: WATER, tideSweep: { ...WATER, areaFx: 'wave_cone' }, tideSurge: SURGE,
  tideLordWave: LORD_WAVE, tideLordSurge: LORD_SURGE, tidePillar: PILLAR_WAVE,
} as const satisfies Record<string, AreaImpact>;

/** 取得施放當下的位置及朝向，供預警與命中共用。 */
function aim(cast: BossCast): { origin: Point; angle: number } {
  const origin = cast.origin();
  const target = cast.aim();
  cast.face(target);
  return { origin, angle: Math.atan2(target.y - origin.y, target.x - origin.x) };
}

/** 以正向距離和橫向距離計算潮波及潮柱的位置。 */
export function offsetTidePoint(origin: Point, angle: number, forward: number, across = 0): Point {
  return {
    x: origin.x + Math.cos(angle) * forward - Math.sin(angle) * across,
    y: origin.y + Math.sin(angle) * forward + Math.cos(angle) * across,
  };
}

/** 窄槍線停在牆前。若為菁英魚人，預警結束後沿相同線路衝鋒。 */
function lance(cast: BossCast, spec: TideSpec, charge = false): number {
  const { origin, angle } = aim(cast);
  const reach = cast.groundChargeDistance?.(origin, angle, spec.range) ?? spec.range;
  if (reach < 40) return 250;
  cast.warn({ kind: 'line', ...origin, angle, width: charge ? 76 : 56, radius: reach },
    spec.windupMs, spec.damage, WATER, () => {
      cast.attack();
      if (charge) cast.move(origin, offsetTidePoint(origin, angle, reach), 0, 260, 'dash');
    });
  return spec.windupMs + 300;
}

/** 在正面扇形落下第二式回斬。 */
function sweep(cast: BossCast, spec: TideSpec): number {
  const { origin, angle } = aim(cast);
  cast.warn({ kind: 'cone', ...origin, angle, radius: spec.range, halfAngle: 0.66 },
    spec.windupMs, spec.damage, deepTideImpacts.tideSweep, () => cast.attack());
  return spec.windupMs + 280;
}

/** 在施放時鎖定兩環共用的安全缺口，兩次命中間隔 550 毫秒。 */
function rings(cast: BossCast, spec: TideSpec, isSpirit = false): number {
  const { origin, angle } = aim(cast);
  const gap = { angle: angle + 0.75, width: 0.9 };
  const impact = isSpirit ? SURGE : LORD_SURGE;
  const firstRadius = 150;
  const delay = 550;
  cast.warn({ kind: 'ring', ...origin, radius: firstRadius, innerRadius: isSpirit ? 64 : 0, gap },
    spec.windupMs, spec.damage, impact, () => cast.attack());
  cast.at(delay, () => {
    cast.warn({ kind: 'ring', ...origin, radius: 314, innerRadius: firstRadius, gap },
      spec.windupMs, spec.damage, impact);
  });
  return spec.windupMs + delay + 300;
}

/** 四列中固定留一個可走的安全列。每次施放最多命中一次。 */
function lanes(cast: BossCast, spec: TideSpec): number {
  const { origin, angle } = aim(cast);
  const safeLane = Math.floor(cast.rng() * 4);
  let hit = false;
  for (let lane = 0; lane < 4; lane++) {
    if (lane === safeLane) continue;
    const point = offsetTidePoint(origin, angle, -140, (lane - 1.5) * 112);
    cast.warn({ kind: 'line', ...point, angle, width: 90, radius: 770 }, spec.windupMs, spec.damage,
      lane === (safeLane === 0 ? 1 : 0) ? LORD_SURGE : LORD_WAVE,
      () => cast.attack(), () => !hit, () => { hit = true; });
  }
  return spec.windupMs + 350;
}

/** 每根潮柱封住一條退路。擊破時取消對應預警，存活的潮柱在結算後退場。 */
function pillars(cast: BossCast, spec: TideSpec): number {
  const { origin, angle } = aim(cast);
  const center = cast.aim();
  for (const side of [-1, 1]) {
    const point = cast.jumpLanding(offsetTidePoint(center, angle, 80, side * 138));
    const pillar = cast.spawnMinion('tide_pillar', point);
    if (!pillar) continue;
    const across = offsetTidePoint(origin, angle, 45, side * 127);
    const area: BattleBossArea = { kind: 'line', ...across, angle, width: 206, radius: 760 };
    const warning = cast.warn(area, spec.windupMs, spec.damage, PILLAR_WAVE,
      () => cast.attack(), () => !pillar.dead);
    cast.during(spec.windupMs, () => {
      if (pillar.dead) warning.cancel();
    });
    cast.at(spec.windupMs + 20, () => cast.despawnMinion(pillar));
  }
  return spec.windupMs + 300;
}

/** 將 JSON 的冷卻秒數轉成頭目控制器使用的毫秒。 */
function attack(spec: TideSpec, run: (cast: BossCast, spec: TideSpec) => number): BossAttack {
  return { nameKey: spec.nameKey, range: spec.range, cooldownMs: spec.cooldownSec * 1000,
    fieldStageId: 'deep_tide_rift', run: (cast) => run(cast, spec) };
}

/** 深潮裂口的菁英與頭目使用新招式。其他關卡和無盡之塔不載入這些招式。 */
export const deepTideBosses: readonly (readonly [string, BossAttack[]])[] = [
  ['tide_merman', [attack(specs.charge, (cast, spec) => lance(cast, spec, true))]],
  ['tide_sentry', [attack(specs.lance, lance), attack(specs.sweep, sweep)]],
  ['tide_spirit', [attack(specs.rings, (cast, spec) => rings(cast, spec, true))]],
  ['deep_tide_lord', [attack(specs.lanes, lanes), attack(specs.doubleRing, rings), attack(specs.pillars, pillars)]],
];
