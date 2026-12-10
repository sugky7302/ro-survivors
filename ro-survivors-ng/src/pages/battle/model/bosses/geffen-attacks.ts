import type { BattleBossArea } from '../battle-state';
import type { AreaImpact, BossCast, Factory, Point } from './cast';
import { isInsideBossArea } from './geometry';

const TAU = 2 * Math.PI;
const KOBOLD_TRIO = new Set(['kobold_axe', 'kobold_hammer', 'kobold_mace']);
const TRUE_DAMAGE = { maxHpFraction: 0.3 };
const VENOM = { sound: 'ef_poisonattack', volume: 0.35, limit: 3 } satisfies AreaImpact;
const POISON = { sound: 'ef_poisonattack', volume: 0.4, limit: 3 } satisfies AreaImpact;
const SLICE = { areaFx: 'slash', sound: 'hammerfall', volume: 0.3, limit: 3 } satisfies AreaImpact;

function angle(from: Point, to: Point): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

function wrap(value: number): number {
  return Math.atan2(Math.sin(value), Math.cos(value));
}

function offset(origin: Point, direction: number, distance: number): Point {
  return { x: origin.x + Math.cos(direction) * distance, y: origin.y + Math.sin(direction) * distance };
}

function circle(center: Point, radius: number): Extract<BattleBossArea, { kind: 'circle' }> {
  return { kind: 'circle', ...center, radius };
}

function line(origin: Point, direction: number, length: number, width: number): BattleBossArea {
  return { kind: 'line', ...origin, angle: direction, radius: length, width };
}

function cone(origin: Point, direction: number, radius: number, halfAngle: number): BattleBossArea {
  return { kind: 'cone', ...origin, angle: direction, radius, halfAngle };
}

function dust(radius: number, audible = true): AreaImpact {
  return audible ? {
    fx: 'str_dust', sound: 'hammerfall', volume: 0.4, limit: 3,
    shake: { durationMs: 200, magnitude: Math.min(7, 2 + radius / 40) },
  } : { fx: 'str_dust' };
}

function shaman(cast: BossCast, center: Point, radius: number, audible: boolean): void {
  cast.areaEffect(circle(center, radius), 'shaman');
  if (audible) cast.effect(center, radius, {
    sound: 'ef_soulstrike', volume: 0.4, limit: 3,
    shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) },
  });
}

function woundStages(cast: BossCast): number {
  return Math.max(0, Math.min(3, Math.floor((1 - cast.healthRatio()) * 4)));
}

/** kF。扇形由兩側依序往中間收攏，命中延長同一份中毒。 */
export const arcingBites: Factory = (cast) => {
  const facing = angle(cast.origin(), cast.aim());
  const count = 2 + woundStages(cast);
  const halfAngle = 0.55;
  const spread = halfAngle * 0.8 * Math.max(1, (count - 1) / 1.5);
  const sign = cast.rng() < 0.5 ? -1 : 1;
  cast.face(cast.aim());
  for (let index = 0; index < count; index++) {
    const step = index % 2 === 0 ? index / 2 : count - (index + 1) / 2;
    const direction = facing + sign * (step / (count - 1) - 0.5) * 2 * spread;
    cast.at(index * 400, () => {
      const origin = cast.origin();
      cast.warn(cone(origin, direction, 260, halfAngle), 750, 2.2, undefined, () => {
        cast.attack();
        const center = offset(origin, direction, 156);
        cast.areaEffect(circle(center, 104), 'venom');
        if (index === 0) cast.effect(center, 104, VENOM);
      }, undefined, () => cast.venom(0.15, 3000));
    });
  }
  return 750 + (count - 1) * 400 + 300;
};

/** xF。以瞄準點為中央橫排，同時預警，依序落地。 */
export const argiopeSpit: Factory = (cast) => {
  const aim = cast.aim();
  const direction = angle(cast.origin(), aim);
  const count = 3 + woundStages(cast);
  cast.face(aim);
  cast.attack();
  cast.effect(cast.origin(), 75, POISON);
  for (let index = 0; index < count; index++) {
    const area = circle(offset(aim, direction + Math.PI / 2, (index - (count - 1) / 2) * 95), 75);
    cast.warn(area, 1000 + index * 120, 2, undefined, () => {
      cast.areaEffect(area, 'venom');
      cast.persist(area, 5000, { style: 'poison', damage: { intervalMs: 500, multiplier: 0.25 } });
    });
  }
  return 1500;
};

export const argiopeWeb: Factory = (cast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  const direction = angle(origin, aim);
  const reach = Math.min(520, Math.hypot(aim.x - origin.x, aim.y - origin.y) + 40);
  const count = 3 + woundStages(cast);
  cast.face(aim);
  cast.attack();
  for (let index = 0; index < count; index++) {
    const area = circle(offset(origin, direction + (index - (count - 1) / 2) * 0.35, reach), 80);
    cast.warn(area, 1300, 0, undefined, () => cast.persist(area, 4000, { style: 'web', slow: 0.35 }));
  }
  return 1600;
};

/** MF。蛋囊各自有生命值，活過八秒才孵化。 */
export const argiopeEggs: Factory = (cast) => {
  const origin = cast.origin();
  const direction = cast.rng() * TAU;
  const count = 3 + woundStages(cast);
  cast.attack();
  for (let index = 0; index < count; index++) {
    const egg = cast.spawnMinion('argiope_egg', offset(origin, direction + index * TAU / count, 120));
    if (!egg) continue;
    egg.maxHp = egg.hp = Math.max(1, Math.round(cast.maxHp() * 0.012));
    const area = circle({ x: egg.x, y: egg.y }, 130);
    const warning = cast.warn(area, 8000, 0, { tint: 'poison' }, () => {
      if (egg.dead) return;
      cast.areaEffect(area, 'venom');
      cast.effect(area, area.radius, VENOM);
      cast.hit(area, 1.8);
      const facing = cast.rng() * TAU;
      cast.spawnMinion('argiope_spawn', offset(egg, facing, 50));
      cast.spawnMinion('argiope_spawn', offset(egg, facing + Math.PI, 50));
      cast.despawnMinion(egg);
    });
    cast.during(8000, () => { if (egg.dead) warning.cancel(); });
  }
  cast.announce('battle.announcement.eggSacsBreakThemBeforeTheyBurst');
  return 1000;
};

export const axeTrail: Factory = (cast) => {
  let position = cast.origin();
  let direction = angle(position, cast.aim());
  cast.face(cast.aim());
  cast.attack();
  for (let index = 0; index < 9; index++) {
    cast.at(index * 260, () => {
      direction += Math.max(-0.35, Math.min(0.35, wrap(angle(position, cast.aim()) - direction)));
      const start = position;
      position = offset(position, direction, 70);
      const impact = position;
      cast.warn(line(start, direction, 70, 64), 450, 1.9, undefined, () => {
        cast.effect(impact, 64 * 0.8, dust(64 * 0.8, index === 0));
      });
    });
  }
  return 9 * 260 + 450 + 200;
};

export const axeFormation: Factory = (cast) => {
  cast.formation(angle(cast.origin(), cast.aim()), 600, 90, 75, 950, 2);
  return 1570;
};

/** CF。每波是環形傷害，綠色扇形為安全缺口。 */
export const hammerWaves: Factory = (cast) => {
  const origin = cast.origin();
  let safeAngle = cast.rng() * TAU;
  cast.attack();
  for (let index = 0; index < 3; index++) {
    const radius = 70 + 105 * (index + 1);
    const direction = safeAngle;
    safeAngle += (cast.rng() < 0.5 ? -1 : 1) * (1.6 + cast.rng() * 1.4);
    cast.at(index * 600, () => {
      const wave = { kind: 'ring', ...origin, radius, innerRadius: radius - 70 } as const;
      cast.warn(cone(origin, direction, radius, 0.55), 900, 0, { tint: 'safe' });
      cast.warn(wave, 900, 2, undefined, () => {
        if (index === 0) cast.effect(origin, 60, dust(60));
        cast.areaEffect(wave, 'seismic');
      }, () => Math.abs(wrap(angle(origin, cast.aim()) - direction)) > 0.55);
    });
  }
  return 2400;
};

export const maceGuard: Factory = (cast) => {
  cast.attack();
  cast.reactiveGuard(3000, () => {
    const area = circle(cast.origin(), 200);
    cast.warn(area, 650, 2.6, dust(200), () => cast.attack());
  });
  return 3200;
};

export const leaderSlash: Factory = (cast) => {
  for (let index = 0; index < 3; index++) cast.at(index * 550, () => {
    const aim = cast.aim();
    const origin = cast.origin();
    cast.face(aim);
    cast.warn(cone(origin, angle(origin, aim), 470, 0.32), 750, 2.2,
      { ...SLICE, volume: 0.25 }, () => cast.attack());
  });
  return 2150;
};

export const leaderSpin: Factory = (cast) => {
  const warning = cast.warn(circle(cast.origin(), 120), 700, 0);
  cast.at(700, () => {
    const active = cast.warn(circle(cast.origin(), 120), 3000, 0);
    let nextHit = 0;
    cast.during(3000, (elapsed, dt) => {
      const origin = cast.origin();
      const aim = cast.aim();
      cast.travel(offset(origin, angle(origin, aim), Math.min(Math.hypot(aim.x - origin.x, aim.y - origin.y), 95 * dt / 1000)));
      const center = cast.origin();
      active.move(center);
      const spin = elapsed * 0.022;
      cast.blades(elapsed >= 3000 ? [] : [0, Math.PI].map((start) => (
        { ...offset(center, start + spin, 84), angle: spin * 2.5, radius: 20 }
      )));
      if (elapsed >= nextHit && elapsed < 3000) {
        nextHit += 500;
        cast.attack();
        cast.hit(circle(center, 120), 1.4);
      }
    });
  });
  cast.during(700, () => warning.move(cast.origin()));
  return 3900;
};

export const leaderTripleCut: Factory = (cast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  const direction = angle(origin, aim);
  cast.face(aim);
  for (const [index, shift] of [-0.38, 0, 0.38].entries()) {
    const directionWithShift = direction + shift;
    cast.warn(line(origin, directionWithShift, 520, 60), 850, 2.2, undefined, () => {
      if (index === 0) {
        cast.attack();
        cast.effect(origin, 60, SLICE);
      }
      cast.areaEffect(cone(origin, directionWithShift, 520 * 0.55, 0.12), 'slash');
    });
  }
  return 1250;
};

/** cF。先投劍，再衝到劍的位置，最後八把刀刃向外飛出並返回。 */
export const leaderSword: Factory = (cast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  const direction = angle(origin, aim);
  const end = offset(origin, direction, 520);
  cast.face(aim);
  cast.warn(line(origin, direction, 520, 56), 900, 0, undefined, () => {
    cast.attack();
    cast.effect(origin, 56, SLICE);
    let hit = false;
    cast.during(480, (elapsed) => {
      const point = offset(origin, direction, 520 * elapsed / 480);
      cast.blades([{ ...point, radius: 28, angle: elapsed * 0.03 }]);
      const area = circle(point, 28);
      const target = cast.aim();
      if (!hit && isInsideBossArea(area, target.x, target.y)) {
        hit = true;
        cast.hit(area, 2);
      }
    });
  });
  cast.at(1380, () => {
    const start = cast.origin();
    const aimAngle = angle(start, end);
    const area = line(start, aimAngle, Math.hypot(end.x - start.x, end.y - start.y), 76);
    cast.face(end);
    cast.warn(area, 650, 2, undefined, () => {
      cast.attack();
      cast.move(start, end, 0, 280, 'dash');
      cast.areaEffect(area, 'charge');
    });
  });
  cast.at(2310, () => {
    const center = cast.origin();
    const direction = cast.rng() * Math.PI;
    const blades = Array.from({ length: 8 }, (_, index) => direction + index * TAU / 8);
    cast.blades([]);
    cast.attack();
    cast.effect(center, 56, { ...SLICE, volume: 0.35 });
    const outbound = new Set<number>();
    const inbound = new Set<number>();
    for (const facing of blades) cast.warn(line(center, facing, 300, 56), 700, 0, { areaFx: 'charge' });
    cast.at(700, () => cast.during(1120, (elapsed) => {
      const travel = Math.min(1, elapsed / 450, (1120 - elapsed) / 450);
      const actual = blades.map((facing) => offset(center, facing, 300 * travel));
      const hits = elapsed >= 670 ? inbound : outbound;
      const aim = cast.aim();
      for (const [index, point] of actual.entries()) {
        const area = circle(point, 28);
        if (hits.has(index) || !isInsideBossArea(area, aim.x, aim.y)) continue;
        hits.add(index);
        cast.hit(area, 2);
      }
      cast.blades(elapsed >= 1120 ? [] : actual.map((point) => ({ ...point, radius: 24, angle: elapsed * 0.018 })));
    }));
  });
  return 4330;
};

export const leaderRally: Factory = (cast) => {
  cast.attack();
  cast.rally();
  return 1500;
};

export const leaderDuel: Factory = (cast) => {
  cast.duel();
  cast.attack();
  return 1200;
};

export const leaderBanner: Factory = (cast) => {
  cast.attack();
  return cast.banner();
};

/** oF。前 1900 ms 追蹤玩家，接著鎖定 700 ms。 */
export const dragonFlyDive: Factory = (cast) => {
  let point = cast.aim();
  let landed = false;
  cast.attack();
  cast.flight(2600, 0, 1);
  const warning = cast.warn(circle(point, 110), 2600, 2.6, { tint: 'shadow', progressMs: 700 }, () => {
    cast.flight(0, 0, 1);
    cast.effect(point, 110, dust(110));
    cast.effect(point, 110, { shake: { durationMs: 300, magnitude: 5 } });
  });
  cast.during(2600, (elapsed, dt) => {
    if (elapsed < 1900) {
      const aim = cast.aim();
      const fraction = Math.min(1, dt / 240);
      point = { x: point.x + (aim.x - point.x) * fraction, y: point.y + (aim.y - point.y) * fraction };
      warning.move(point);
    }
    const climb = Math.min(1, elapsed / 350);
    const descent = Math.max(0, Math.min(1, (elapsed - 2340) / 260));
    if (!landed && descent > 0) {
      landed = true;
      cast.surface(cast.jumpLanding(point));
    }
    if (elapsed < 2600) cast.flight(2600 - elapsed, 280 * climb * (1 - descent), 1 - 0.9 * climb * (1 - descent));
  });
  return 2900;
};

export const dragonFlyGust: Factory = (cast) => {
  const origin = cast.origin();
  const aim = cast.aim();
  cast.face(aim);
  cast.warn(cone(origin, angle(origin, aim), 320, 0.62), 750, 0.6,
    { areaFx: 'sound', sound: 'mc_loud', volume: 0.3, limit: 3 }, () => cast.attack(),
    undefined, () => cast.pushPlayer(angle(origin, cast.aim()), 300, 320));
  return 1050;
};

export const t3ArgiopeRain: Factory = (cast) => {
  cast.face(cast.aim());
  cast.attack();
  for (let index = 0; index < 5; index++) cast.at(index * 300, () => {
    const direction = cast.rng() * TAU;
    const reach = index === 0 ? 0 : 240 * (0.4 + 0.6 * cast.rng());
    const center = offset(cast.aim(), direction, reach);
    cast.warn(circle(center, 95), 1100, TRUE_DAMAGE, { tint: 'tier3' }, () => shaman(cast, center, 95, index === 0));
  });
  return 2600;
};

export const t3KoboldCombo: Factory = (cast) => {
  const center = cast.aim();
  const base = cast.rng() * TAU;
  const length = 2 * Math.sqrt(3) * 170;
  const gapSide = Math.floor(cast.rng() * 3);
  cast.poseGroup(KOBOLD_TRIO);
  for (let side = 0; side < 3; side++) {
    const facing = base + side * TAU / 3;
    const direction = facing + Math.PI / 2;
    const edge = offset(center, facing, 170);
    const sections = side === gapSide ? [[-length / 2, -75], [75, length / 2]] : [[-length / 2, length / 2]];
    for (const [index, [start, end]] of sections.entries()) {
      const area = line(offset(edge, direction, start), direction, end - start, 64);
      cast.warn(area, 1500, TRUE_DAMAGE, { tint: 'tier3', areaFx: 'shaman_line' }, () => {
        if (side === 0 && index === 0) cast.effect(area, 64, {
          sound: 'ef_bash', volume: 0.4, limit: 3, shake: { durationMs: 150, magnitude: 3 },
        });
      });
    }
  }
  cast.warn(circle(center, 170), 2400, TRUE_DAMAGE, { tint: 'tier3' }, () => shaman(cast, center, 170, true));
  return 2700;
};

export const t3LeaderSlash: Factory = (cast) => {
  const origin = cast.origin();
  const facing = angle(origin, cast.aim());
  const gap = 26 * Math.PI / 180;
  const safe = facing + (cast.rng() - 0.5) * (Math.PI - gap - 0.5);
  cast.face(cast.aim());
  cast.attack();
  for (const [min, max] of [[facing - Math.PI / 2, safe - gap / 2], [safe + gap / 2, facing + Math.PI / 2]]) {
    const half = (max - min) / 2;
    cast.warn(cone(origin, min + half, 720, half), 1500, TRUE_DAMAGE, { tint: 'tier3' }, () => {
      for (let index = 0; index < 3; index++) {
        shaman(cast, offset(origin, min + (index + 0.5) * (max - min) / 3, 432), 158.4, index === 0);
      }
    });
  }
  return 1900;
};
