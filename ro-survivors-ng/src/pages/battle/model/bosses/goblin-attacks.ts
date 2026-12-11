import type { BattleBossArea } from '../battle-state';
import { firePatch, goldBurst, jumpTo, type BossCast, type Factory, type Point } from './cast';
import { isInsideBossArea } from './geometry';
import { THRONE_CENTER, THRONE_RADIUS, throneEdgeDistance } from './goblin-throne';

const TAU = 2 * Math.PI;
const TRUE_DAMAGE = { maxHpFraction: 0.3 };
const THUNDER = { fx: 'str_lightning', sound: 'ef_thunderstorm', volume: 0.3, limit: 4 } as const;
const HAMMER = { sound: 'hammerfall', volume: 0.3, limit: 3 } as const;
const BASH = { sound: 'ef_bash', volume: 0.4, limit: 3, shake: { durationMs: 150, magnitude: 3 } } as const;

/** 計算哥布林招式由起點指向目標的方向。 */
export function goblinDirection(from: Point, to: Point): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/** 將角差限制於正負半圈，供安全缺口判定。 */
export function wrapGoblinAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** 沿指向角度取得固定距離的落點。 */
export function offset(point: Point, angle: number, distance: number): Point {
  return { x: point.x + Math.cos(angle) * distance, y: point.y + Math.sin(angle) * distance };
}

/** 依投射物飛行進度取得目前位置。 */
export function interpolateGoblinPoint(from: Point, to: Point, progress: number): Point {
  return { x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress };
}

/** 建立招式共用的圓形區域。 */
export function circle(point: Point, radius: number): Extract<BattleBossArea, { kind: 'circle' }> {
  return { kind: 'circle', ...point, radius };
}

/** 建立招式共用的直線區域。 */
export function line(point: Point, angle: number, length: number, width: number): Extract<BattleBossArea, { kind: 'line' }> {
  return { kind: 'line', ...point, angle, radius: length, width };
}

/** 以線段兩端的原始距離及方向建立警示。 */
export function goblinSegment(from: Point, to: Point, width: number): ReturnType<typeof line> {
  return line(from, goblinDirection(from, to), Math.hypot(to.x - from.x, to.y - from.y), width);
}

/** 動態槍尖與包圍線段使用原作的端點距離。 */
export function touchesGoblinLine(area: ReturnType<typeof line>, point: Point): boolean {
  const dx = point.x - area.x;
  const dy = point.y - area.y;
  const projected = dx * Math.cos(area.angle) + dy * Math.sin(area.angle);
  const nearest = offset(area, area.angle, Math.min(area.radius, Math.max(0, projected)));
  return Math.hypot(point.x - nearest.x, point.y - nearest.y) < area.width / 2 + 10;
}

/** 播放哥布林的雷擊地面效果及音效。 */
export function goblinThunder(cast: Pick<BossCast, 'areaEffect' | 'effect'>, point: Point, radius: number, audible = true): void {
  cast.areaEffect(circle(point, radius), 'thunder');
  cast.effect(point, radius, audible ? THUNDER : { fx: THUNDER.fx });
}

/** 在落點播放盾兵煙霧、音效及震動。 */
export function goblinTridentImpact(cast: Pick<BossCast, 'areaEffect' | 'effect'>, point: Point, radius: number, durationMs = 220, magnitude = 5): void {
  cast.areaEffect(circle(point, radius), 'guards');
  cast.effect(point, radius, {
    fx: 'fx_smoke', ...HAMMER, volume: 0.4, shake: { durationMs, magnitude },
  });
}

/** 在第三階落點播放巫術效果，前導落點另有聲音。 */
export function goblinShamanImpact(cast: Pick<BossCast, 'areaEffect' | 'effect'>, point: Point, radius: number, audible: boolean): void {
  cast.areaEffect(circle(point, radius), 'shaman');
  if (audible) cast.effect(point, radius, {
    sound: 'ef_soulstrike', volume: 0.4, limit: 3,
    shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) },
  });
}

/** IF。蓄力後，槍身繞頭目轉一圈，整圈只命中一次。 */
export const spinningSpear: Factory = (cast) => {
  const origin = cast.origin();
  const start = goblinDirection(origin, cast.aim());
  const sign = cast.rng() < 0.5 ? -1 : 1;
  const trace = cast.trace('spear');
  const ring = { kind: 'ring', ...origin, radius: 250, innerRadius: 235 } as const;
  cast.attack();
  cast.warn(line(origin, start, 250, 40), 800, 0);
  trace([ring]);
  cast.at(800, () => {
    let hit = false;
    cast.during(1300, (elapsed) => {
      const angle = start + sign * TAU * elapsed / 1300;
      const spear = line(origin, angle, 250, 40);
      const player = cast.liveAim();
      trace(elapsed < 1300 ? [ring, spear] : []);
      if (hit || !player || !touchesGoblinLine(spear, player)) return;
      hit = true;
      cast.hit(circle(player, 1), 2.4);
      cast.effect(player, 34, { fx: 'str_windhit2', ...HAMMER, volume: 0.35, shake: { durationMs: 200, magnitude: 4 } });
    });
  });
  return 2400;
};

/** gF。直線命中才拉人，收鉤後在頭目腳下預警。 */
export const goblinHook: Factory = (cast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  const ray = line(origin, goblinDirection(origin, aim), 520, 46);
  cast.face(aim);
  cast.warn(ray, 750, 0.8, HAMMER, () => cast.attack(), undefined, () => {
    const trace = cast.trace('spear');
    cast.at(110, () => {
      const player = cast.liveAim();
      if (player) cast.effect(player, 30, { fx: 'str_dkhit', shake: { durationMs: 150, magnitude: 3 } });
    });
    cast.during(450, (elapsed, dt) => {
      const player = cast.liveAim();
      const boss = cast.origin();
      if (player) {
        const distance = Math.hypot(boss.x - player.x, boss.y - player.y);
        const travel = Math.min(distance - 60, distance * dt / (450 - elapsed + dt));
        if (travel > 0) cast.movePlayer(offset(player, goblinDirection(player, boss), travel));
      }
      trace(player && elapsed < 450 ? [goblinSegment(boss, player, 7)] : []);
      if (elapsed !== 450 || !player) return;
      cast.warn(circle(boss, 150), 750, 2.6, undefined, () => {
        cast.attack();
        goblinTridentImpact(cast, boss, 150);
      });
    });
  });
  return 2250;
};

export const captureNet: Factory = (cast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  const trace = cast.trace('net');
  const spin = (cast.rng() < 0.5 ? -1 : 1) * 7;
  const startingAngle = cast.rng() * TAU;
  cast.attack();
  cast.face(aim);
  cast.effect(origin, 95, { ...HAMMER, volume: 0.2 });
  cast.during(950, (elapsed) => {
    const ratio = elapsed / 950;
    cast.blades(elapsed < 950 ? [{
      ...interpolateGoblinPoint(origin, aim, ratio), angle: startingAngle + ratio * spin,
      elevation: 50 * (1 - ratio) + Math.sin(Math.PI * ratio) * 120, radius: 24 + ratio * 36,
    }] : []);
  });
  cast.warn(circle(aim, 95), 950, 0.6, undefined, () => {
    cast.attack();
    cast.effect(aim, 95, { fx: 'fx_smoke', shake: { durationMs: 100, magnitude: 2 } });
    trace([circle(aim, 95)]);
    cast.at(1300, () => trace([]));
    jumpTo(cast, aim, 115, 1550, 2.6, undefined, () => goblinTridentImpact(cast, aim, 115));
  }, undefined, () => cast.slowPlayer(0.85, 1300));
  return 2850;
};

export const spearThrow: Factory = (cast) => {
  const spears = new Map<number, Parameters<BossCast['blades']>[0][number]>();
  cast.attack();
  for (let index = 0; index < 3; index++) cast.at(index * 450, () => {
    const from = cast.origin();
    const aim = cast.aim();
    const angle = goblinDirection(from, aim);
    cast.face(aim);
    cast.attack();
    cast.effect(from, 75, { ...HAMMER, volume: 0.25 });
    cast.warn(circle(aim, 75), 750, 2, undefined, () => {
      cast.areaEffect(circle(aim, 60), 'guards');
      cast.effect(aim, 60, { ...HAMMER, fx: 'fx_smoke', shake: { durationMs: 120, magnitude: 3 } });
    });
    cast.during(2600, (elapsed) => {
      const ratio = Math.min(1, elapsed / 750);
      if (elapsed >= 2600) spears.delete(index);
      else spears.set(index, {
        ...interpolateGoblinPoint(from, aim, ratio), angle,
        elevation: 60 * (1 - ratio) + Math.sin(Math.PI * ratio) * 110, radius: 21,
      });
      cast.blades([...spears.values()]);
    });
  });
  return 1950;
};

export const lightningTrident: Factory = (cast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  const angle = goblinDirection(origin, aim);
  cast.face(aim);
  cast.warn(line(origin, angle, 500, 54), 850, 2.2, undefined, () => {
    cast.attack();
    let from = offset(origin, angle, 500);
    goblinThunder(cast, from, 40, false);
    cast.effect(from, 40, { ...THUNDER, volume: 0.35, limit: 3 });
    for (let index = 0; index < 3; index++) cast.at(index * 450, () => {
      const target = cast.aim();
      const length = Math.min(150, Math.hypot(target.x - from.x, target.y - from.y));
      from = offset(from, goblinDirection(from, target), length);
      const point = from;
      cast.warn(circle(point, 80), 600, 1.8, undefined, () => goblinThunder(cast, point, 80, index === 0));
    });
  });
  return 2650;
};

/** G2。三叉戟落地後，三條電臂旋轉 3.2 秒。 */
export const spinningTrident: Factory = (cast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  const landing = offset(aim, goblinDirection(origin, aim), -60);
  const sign = cast.rng() < 0.5 ? -1 : 1;
  const initial = cast.rng() * TAU;
  const trace = cast.trace('thunder');
  cast.face(landing);
  cast.attack();
  cast.effect(origin, 40, HAMMER);
  cast.during(520, (elapsed) => {
    const ratio = elapsed / 520;
    cast.blades([{ ...interpolateGoblinPoint(origin, landing, ratio), angle: sign * (1 - ratio) * 4.2, radius: 35,
      elevation: 70 * (1 - ratio) + Math.sin(Math.PI * ratio) * 90 }]);
  });
  cast.at(520, () => {
    goblinThunder(cast, landing, 50);
    cast.effect(landing, 80, { ...THUNDER, volume: 0.35, limit: 3, shake: { durationMs: 200, magnitude: 5 } });
    let nextHitAt = 1000;
    cast.during(4680, (elapsed) => {
      const spin = initial + sign * 1.15 * Math.max(0, Math.min(3.2, (elapsed - 1000) / 1000));
      const arms = Array.from({ length: 3 }, (_, index) => line(landing, spin + index * TAU / 3, 330, 48));
      trace(elapsed < 4680 ? arms : []);
      if (elapsed >= 4680) cast.blades([]);
      if (elapsed < nextHitAt || elapsed >= 4200) return;
      const player = cast.liveAim();
      if (!player || !arms.some((arm) => isInsideBossArea(arm, player.x, player.y))) return;
      nextHitAt = elapsed + 500;
      cast.hit(circle(player, 1), 1.6);
      goblinThunder(cast, player, 30, false);
    });
  });
  return 5120;
};

export const kingTreasure: Factory = (cast) => {
  const aim = cast.aim();
  const start = cast.rng() * TAU;
  const sign = cast.rng() < 0.5 ? -1 : 1;
  cast.attack();
  cast.effect(aim, 62, { sound: 'ef_coin', volume: 0.4, limit: 3 });
  for (let index = 0; index < 16; index++) {
    const ratio = index / 15;
    const point = offset(aim, start + sign * ratio * 1.75 * TAU, 30 + ratio * 230);
    cast.warn(circle(point, 62), 1000 + index * 130, 2.2, undefined, () => goldBurst(cast, point, 62, index % 3 === 0));
  }
  return 1400;
};

/** W2。留一個缺口，方形隊列向中心合圍。 */
export const royalSiege: Factory = (cast) => {
  const center = cast.aim();
  const gapSide = Math.floor(cast.rng() * 4);
  const gapCenter = 0.5 + (cast.rng() - 0.5) * 0.8;
  const trace = cast.trace('guards');
  let hit = false;
  cast.face(center);
  cast.attack();
  cast.effect(center, 260, { sound: 'mc_loud', volume: 0.35, limit: 2 });
  cast.during(3820, (elapsed) => {
    const ratio = Math.max(0, Math.min(1, (elapsed - 900) / 2500));
    const size = 260 + (50 - 260) * ratio;
    const corners = [
      { x: center.x - size, y: center.y - size }, { x: center.x + size, y: center.y - size },
      { x: center.x + size, y: center.y + size }, { x: center.x - size, y: center.y + size },
    ];
    const radius = 65 / (2 * size);
    const border = corners.flatMap((from, side) => {
      const to = corners[(side + 1) % 4];
      if (side !== gapSide) return [goblinSegment(from, to, 44)];
      const first = Math.max(0, gapCenter - radius);
      const second = Math.min(1, gapCenter + radius);
      return [
        first > 0.001 ? goblinSegment(from, interpolateGoblinPoint(from, to, first), 44) : undefined,
        second < 0.999 ? goblinSegment(interpolateGoblinPoint(from, to, second), to, 44) : undefined,
      ].filter((part): part is ReturnType<typeof line> => part !== undefined);
    });
    trace(elapsed < 3820 ? border : []);
    const aim = cast.liveAim();
    if (hit || elapsed < 900 || ratio >= 1 || !aim || !border.some((part) => touchesGoblinLine(part, aim))) return;
    hit = true;
    cast.hit(circle(aim, 1), 2.4);
    cast.effect(aim, 44, { fx: 'str_dkhit', shake: { durationMs: 150, magnitude: 3 } });
  });
  cast.at(3400, () => goblinTridentImpact(cast, center, 150, 200, 4));
  return 3700;
};

export const kingSweep: Factory = (cast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  const area = { kind: 'cone', ...origin, angle: goblinDirection(origin, aim), radius: 250, halfAngle: 0.6 } as const;
  cast.face(aim);
  cast.warn(area, 750, 1.5, { areaFx: 'slash' }, () => {
    cast.attack();
    cast.effect(origin, 30, { ...THUNDER, volume: 0.2, limit: 3 });
  }, undefined, () => goblinThunder(cast, cast.aim(), 30, false));
  return 1100;
};

export const kingLunges: Factory = (cast) => {
  for (let index = 0; index < 3; index++) cast.at(index * 1020, () => {
    const from = cast.origin();
    const aim = cast.aim();
    const angle = goblinDirection(from, aim);
    const ideal = offset(from, angle, 340);
    const limit = THRONE_RADIUS - 50;
    const x = Math.max(THRONE_CENTER.x - limit, Math.min(THRONE_CENTER.x + limit, ideal.x));
    const y = Math.max(THRONE_CENTER.y - limit, Math.min(THRONE_CENTER.y + limit, ideal.y));
    const distance = Math.max(60, Math.hypot(x - from.x, y - from.y));
    const area = line(from, angle, distance, 70);
    cast.face(aim);
    cast.attack();
    cast.warn(area, 650, 2.3, undefined, () => {
      cast.attack();
      cast.effect(from, 34, { ...THUNDER, limit: 3 });
      cast.areaEffect(area, 'thunder');
      cast.move(from, offset(from, angle, distance), 0, 220, 'dash');
    });
  });
  return 3160;
};

export const steamDrift: Factory = (cast) => {
  const aim = cast.aim();
  const origin = cast.origin();
  const base = goblinDirection(aim, origin);
  const sign = cast.rng() < 0.5 ? -1 : 1;
  const points = Array.from({ length: 15 }, (_, index) => offset(aim, base + sign * index * TAU / 14, 230));
  cast.move(origin, points[0], 0, 1100, 'dash');
  for (let index = 0; index < 14; index++) {
    const from = points[index];
    const to = points[index + 1];
    const showAt = index * 1100 / 14;
    const landAt = 1100 + (index + 1) * 110;
    cast.at(showAt, () => cast.warn(goblinSegment(from, to, 80), landAt - showAt, 2, undefined, () => {
      const fx = 'str_firehit' + (1 + Math.floor(cast.rng() * 3));
      cast.effect(to, 48, index === 0 ? { fx, sound: 'ef_firehit', volume: 0.35, limit: 4 } : { fx });
      firePatch(cast, to, 60, { durationMs: 3500, multiplier: 0.3 });
    }));
    cast.at(1100 + index * 110, () => {
      cast.attack();
      cast.face(to);
      cast.move(cast.origin(), to, 0, 110, 'dash');
    });
  }
  return 2940;
};

export const steamBoard: Factory = (cast) => {
  const aim = cast.aim();
  cast.attack();
  for (let wave = 0; wave < 4; wave++) cast.at(wave * 850, () => {
    for (let row = 0; row < 3; row++) for (let column = 0; column < 3; column++) {
      if ((row + column + wave) % 2) continue;
      const point = { x: aim.x + (column - 1) * 130, y: aim.y + (row - 1) * 130 };
      cast.warn(line({ x: point.x - 61, y: point.y }, 0, 122, 122), 1000, 2.1, undefined, () => {
        cast.areaEffect(circle(point, 58.5), 'wave');
        if (row + column === 0) cast.effect(point, 58.5, { sound: 'water_spray', volume: 0.4, limit: 2 });
      });
    }
  });
  return 3750;
};

export const goblinCharge: Factory = (cast) => {
  const aim = cast.aim();
  const angle = cast.rng() * TAU;
  const missing = Math.floor(cast.rng() * 5);
  cast.face(aim);
  cast.attack();
  for (let row = 0; row < 5; row++) {
    if (row === missing) continue;
    const from = offset(offset(aim, angle, -750), angle + Math.PI / 2, (row - 2) * 120);
    const area = line(from, angle, 1500, 120);
    cast.warn(area, 1300 + row * 120, TRUE_DAMAGE, { tint: 'tier3', areaFx: 'shaman_line' }, () => {
      cast.areaEffect(area, 'guards');
      if (row === 0) cast.effect(from, 120, BASH);
    });
  }
  return 2200;
};

/** 依鎖定位置排程連鎖落雷。各段共用首領的真實傷害冷卻。 */
export function chainLightning(count: number): Factory {
  return (cast) => {
    const aim = cast.aim();
    cast.face(aim);
    cast.attack();
    const points = [aim];
    for (let index = 1; index < count; index++) points.push(offset(points[index - 1], cast.rng() * TAU, 260));
    points.forEach((point, index) => cast.at(index * 350, () => {
      cast.warn(circle(point, 95), 1200, TRUE_DAMAGE, { tint: 'tier3' }, () => goblinShamanImpact(cast, point, 95, index === 0));
      if (index > 0) cast.warn(goblinSegment(points[index - 1], point, 54), 1200, TRUE_DAMAGE, { tint: 'tier3', areaFx: 'shaman_line' });
    }));
    return 1200 + count * 350 + 300;
  };
}

export const lightningChain = chainLightning(4);

export const royalGuard: Factory = (cast) => {
  const aim = cast.aim();
  const base = Math.PI / 4 + (cast.rng() - 0.5) * 0.5;
  cast.face(aim);
  cast.attack();
  for (let index = 0; index < 4; index++) {
    const angle = base + index % 2 * Math.PI / 2 + (index >= 2 ? Math.PI / 4 : 0);
    const back = throneEdgeDistance(aim, angle + Math.PI) + 192;
    const forward = throneEdgeDistance(aim, angle) + 192;
    const area = line(offset(aim, angle, -back), angle, back + forward, 110);
    cast.warn(area, index < 2 ? 1500 : 2200, TRUE_DAMAGE, { tint: 'tier3', areaFx: 'shaman_line' }, () => {
      cast.areaEffect(area, 'guards');
      if (index % 2 === 0) cast.effect(area, 110, BASH);
    });
  }
  return 2600;
};

export const electricMoat: Factory = (cast) => {
  const center = THRONE_CENTER;
  jumpTo(cast, center, 140, 1000, 2.4, undefined, () => goblinTridentImpact(cast, center, 140));
  for (let wave = 0; wave < 4; wave++) cast.at(1250 + wave * 1400, () => {
    cast.attack();
    const direction = wave % 2 ? 1 : -1;
    for (const [index, x] of [-1, 1].entries()) {
      const y = x * -direction;
      const origin = { x: center.x + (x < 0 ? -THRONE_RADIUS : 0), y: center.y + y * THRONE_RADIUS / 2 };
      const point = { x: center.x + x * THRONE_RADIUS / 2, y: origin.y };
      cast.warn(line(origin, 0, THRONE_RADIUS, THRONE_RADIUS), 1100, 2.4, undefined, () => {
        for (let effect = 0; effect < 3; effect++) {
          goblinThunder(cast, { x: point.x + (cast.rng() - 0.5) * 537.6, y: point.y + (cast.rng() - 0.5) * 537.6 },
            THRONE_RADIUS * 0.3, index === 0 && effect === 0);
        }
        if (index === 0) cast.effect(point, 90, { shake: { durationMs: 150, magnitude: 3 } });
      });
    }
  });
  cast.at(6700, () => {
    cast.attack();
    goblinThunder(cast, center, 70);
  });
  return 7050;
};

export const royalStorm: Factory = (cast) => {
  cast.face(cast.aim());
  cast.attack();
  cast.effect(cast.origin(), 75, { ...THUNDER, limit: 3 });
  for (let index = 0; index < 7; index++) cast.at(300 + index * 550, () => {
    const target = cast.aim();
    const point = { x: target.x + (cast.rng() - 0.5) * 30, y: target.y + (cast.rng() - 0.5) * 30 };
    cast.warn(circle(point, 75), 900, 2, undefined, () => {
      cast.attack();
      goblinThunder(cast, point, 75, index === 0);
    });
  });
  return 4800;
};

/** XF/WF。五道帶缺口的電圈由外向內推進。每道電圈最多命中一次。 */
export const kingFury: Factory = (cast) => {
  const center = THRONE_CENTER;
  const initial = cast.rng() * TAU;
  const sign = cast.rng() < 0.5 ? -1 : 1;
  const radius = THRONE_RADIUS * 1.45;
  const duration = (radius - 60) / 196 * 1000;
  jumpTo(cast, center, 140, 1000, 2.6, undefined, () => goblinTridentImpact(cast, center, 140));
  for (let wave = 0; wave < 5; wave++) cast.at(1700 + wave * 2800, () => {
    const gap = initial + sign * wave * 0.75;
    const trace = cast.trace('thunder');
    let hit = false;
    cast.attack();
    goblinThunder(cast, center, 50, wave === 0);
    if (wave === 0) cast.effect(center, 90, { shake: { durationMs: 200, magnitude: 4 } });
    cast.during(duration, (elapsed) => {
      const outer = radius - elapsed * 196 / 1000;
      trace(elapsed < duration ? [{
        kind: 'ring', ...center, radius: outer + 28, innerRadius: outer - 28, gapAngle: gap, gapWidth: 0.9,
      }] : []);
      const player = cast.liveAim();
      if (hit || !player || Math.abs(wrapGoblinAngle(goblinDirection(center, player) - gap)) <= 0.45) return;
      if (Math.abs(Math.hypot(player.x - center.x, player.y - center.y) - outer) >= 38) return;
      hit = true;
      cast.hit(circle(player, 1), 2.6);
      goblinThunder(cast, player, 34, false);
      cast.effect(player, 34, { shake: { durationMs: 150, magnitude: 3 } });
    });
  });
  return 1700 + 4 * 2800 + duration + 300;
};
