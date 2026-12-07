import { bossPath, type BossCast, type Impact, type Point } from './cast';

const TAU = Math.PI * 2;
const INK = { sound: 'ef_poisonattack', volume: 0.35, limit: 3 } satisfies Impact;

function offset(origin: Point, angle: number, distance: number): Point {
  return { x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance };
}

function bezier(from: Point, control: Point, to: Point, count: number): readonly Point[] {
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    const u = 1 - t;
    return {
      x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    };
  });
}

interface Stroke {
  readonly width: number;
  readonly sketchMs: number;
  readonly paintMs: number;
  readonly lingerMs: number;
  readonly damage?: number;
  readonly residueDamage?: number;
  readonly quiet?: boolean;
}

/** 原作 Nh。筆尖每筆最多命中一次，殘墨另每 500 ms 檢查一次。 */
function inkStroke(cast: BossCast, points: readonly Point[], stroke: Stroke): void {
  const { width, sketchMs, paintMs, lingerMs, damage = 0, residueDamage = 0, quiet } = stroke;
  const path = bossPath(points);
  const full = path.segments(width);
  const sketch = cast.trace('ink_sketch');
  const ink = cast.trace('ink_stroke');
  sketch(full);
  cast.at(sketchMs, () => {
    sketch([]);
    if (!quiet) cast.effect(points[0]!, width, INK);
    let previous = 0;
    let hit = false;
    cast.during(paintMs, (elapsed) => {
      const head = path.length * elapsed / paintMs;
      const player = cast.liveAim();
      if (!hit && damage > 0 && player
        && path.distanceTo(player, Math.max(0, previous - width / 2), head) < width / 2 + 10) {
        hit = true;
        cast.harmPlayer(damage);
      }
      ink(head === path.length ? full : path.segments(width, 0, head));
      previous = head;
    });
    if (residueDamage > 0) {
      for (let time = 20; time < lingerMs; time += 500) {
        cast.at(paintMs + time, () => {
          const player = cast.liveAim();
          if (player && path.distanceTo(player) < width / 2) cast.harmPlayer(residueDamage);
        });
      }
    }
    cast.at(paintMs + lingerMs, () => ink([]));
  });
}

export function venomStrokes(cast: BossCast): number {
  for (let i = 0; i < 3; i++) {
    cast.at(i * 700, () => {
      const aim = cast.aim();
      const angle = cast.rng() * TAU;
      const side = cast.rng() < 0.5 ? -1 : 1;
      const points = bezier(offset(aim, angle, 430), offset(aim, angle + Math.PI / 2, side * 230),
        offset(aim, angle, -430), 16);
      cast.attack();
      inkStroke(cast, points, { width: 85, sketchMs: 900, paintMs: 450, lingerMs: 6000, damage: 2, residueDamage: 0.25 });
    });
  }
  return 1000;
}

const CALLIGRAPHY = [
  [[-0.9, -0.5], [-0.9, 0.1]],
  [[-0.9, -0.5], [-0.3, -0.5], [-0.3, 0.1]],
  [[-0.9, 0.1], [-0.3, 0.1]],
  [[-0.6, -0.85], [-0.6, 0.7]],
  [[-0.95, 0.78], [-0.3, 0.55]],
  [[0.5, -0.98], [0.56, -0.78]],
  [[0.08, -0.4], [0.08, -0.62], [0.95, -0.62], [0.9, -0.42]],
  [[0.22, -0.12], [0.78, -0.3]],
  [[0.28, -0.36], [0.28, 0.72], [0.42, 0.86], [0.95, 0.86], [0.95, 0.62]],
] as const;

export function snakeCalligraphy(cast: BossCast): number {
  const aim = cast.aim();
  cast.face(aim);
  cast.attack();
  for (const [i, stroke] of CALLIGRAPHY.entries()) {
    const sketchMs = 1100 + i * 330;
    const points = stroke.map(([x, y]) => ({ x: aim.x + x * 300, y: aim.y + y * 300 }));
    inkStroke(cast, points, { width: 70, sketchMs, paintMs: 260, lingerMs: 900, damage: 2.2, quiet: i > 0 });
    cast.at(sketchMs, () => cast.attack());
  }
  return 4330;
}

export function serpentineBrush(cast: BossCast): number {
  const aim = cast.aim();
  const origin = cast.origin();
  const angle = Math.atan2(aim.y - origin.y, aim.x - origin.x);
  const phase = cast.rng() * TAU;
  const count = 3 + Math.floor(cast.rng() * 2);
  cast.face(aim);
  cast.attack();
  for (let i = 0; i < count; i++) {
    const lane = (i - (count - 1) / 2) * 230;
    const points = Array.from({ length: 11 }, (_, j) =>
      offset(offset(origin, angle, j * 100), angle + Math.PI / 2, lane + 70 * Math.sin(phase + j * 0.8)));
    inkStroke(cast, points, {
      width: 75, sketchMs: 900, paintMs: 700, lingerMs: 3000, damage: 2.2, residueDamage: 0.2, quiet: i > 0,
    });
  }
  return 1000;
}

function paintSnakes(
  cast: BossCast, count: number, style: {
    readonly id: string;
    readonly end: number;
    readonly start: number;
    readonly bend: number;
    readonly steps: number;
    readonly width: number;
    readonly sketchMs: number;
    readonly paintMs: number;
    readonly lingerMs: number;
  },
): void {
  const origin = cast.origin();
  const base = cast.rng() * TAU;
  cast.attack();
  for (let i = 0; i < count; i++) {
    const angle = base + i * TAU / count;
    const from = offset(origin, angle, style.start);
    const to = cast.jumpLanding(offset(origin, angle, style.end));
    const mid = offset({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, angle + 1.57, style.bend);
    inkStroke(cast, bezier(from, mid, to, style.steps), { ...style, quiet: i > 0 });
    cast.at(style.sketchMs + style.paintMs, () => cast.summonAt(style.id, to));
  }
}

export function livingPainting(cast: BossCast): number {
  paintSnakes(cast, 3, {
    id: 'ink_snake', start: 60, end: 220, bend: 50, steps: 10, width: 55, sketchMs: 500, paintMs: 450, lingerMs: 600,
  });
  return 1200;
}

export function masterpiece(cast: BossCast): number {
  paintSnakes(cast, 2, {
    id: 'ink_serpent', start: 70, end: 260, bend: 90, steps: 12, width: 110, sketchMs: 600, paintMs: 700, lingerMs: 800,
  });
  return 1500;
}

export function inkSeals(cast: BossCast): number {
  const aim = cast.aim();
  const base = cast.rng() * TAU;
  cast.attack();
  cast.announce('¡Borra los sellos!');
  cast.effect(aim, 70, { ...INK, volume: 0.4, limit: 2 });
  for (let i = 0; i < 4; i++) {
    const point = cast.jumpLanding(offset(aim, base + i * TAU / 4, 230));
    const marker = cast.trace('ink_seal');
    marker([{ kind: 'circle', ...point, radius: 70 }]);
    let erased = false;
    let progress = 0;
    cast.during(8000, (elapsed, dt) => {
      if (erased) return;
      if (elapsed >= 8000) {
        marker([]);
        cast.areaEffect({ kind: 'circle', ...point, radius: 126 }, 'ink_burst');
        cast.hit({ kind: 'circle', ...point, radius: 126 }, 1.8);
        cast.healFraction(0.025);
        return;
      }
      const player = cast.liveAim();
      const inside = player && Math.hypot(player.x - point.x, player.y - point.y) < 70;
      progress = inside ? progress + dt : Math.max(0, progress - dt / 2);
      if (progress >= 1500) {
        erased = true;
        marker([]);
        cast.areaEffect({ kind: 'circle', ...point, radius: 70 }, 'wash');
        cast.effect(point, 70, { sound: 'magnus', volume: 0.3, limit: 2 });
      } else {
        marker([{ kind: 'circle', ...point, radius: 70 * (1 - 0.65 * progress / 1500) }]);
      }
    });
  }
  return 800;
}

export function inkInEyes(cast: BossCast): number {
  const aim = cast.aim();
  cast.face(aim);
  cast.warn({ kind: 'circle', ...aim, radius: 150 }, 900, 0.8, { ...INK, volume: 0.3, areaFx: 'ink_burst' },
    undefined, undefined, () => {
      const player = cast.liveAim();
      if (!player || !cast.inkVision(10_000)) return;
      const wash = cast.jumpLanding(offset(player, cast.rng() * TAU, 280));
      const marker = cast.trace('ink_water');
      marker([{ kind: 'circle', ...wash, radius: 80 }]);
      cast.announce('¡Lávate la tinta en el agua!');
      let active = true;
      cast.during(10_000, (elapsed) => {
        if (!active) return;
        const target = cast.liveAim();
        const reached = target && Math.hypot(target.x - wash.x, target.y - wash.y) < 80;
        if (reached || !target || elapsed >= 10_000) {
          active = false;
          marker([]);
          cast.inkVision(0);
          if (reached) {
            cast.areaEffect({ kind: 'circle', ...wash, radius: 80 }, 'wash');
            cast.effect(wash, 80, { sound: 'water_spray', volume: 0.4, limit: 2 });
          }
        } else if (elapsed % 500 === 0) cast.harmPlayer(0.12);
      });
    });
  return 1100;
}

export function inkFrame(cast: BossCast): number {
  const origin = cast.origin();
  const trace = cast.trace('ink_frame');
  cast.attack();
  cast.announce('¡El lienzo se cierra!');
  cast.effect(origin, 760, { ...INK, volume: 0.45, limit: 2 });
  trace([{ kind: 'ring', ...origin, radius: 1600, innerRadius: 760 }]);
  cast.during(15_000, (elapsed) => {
    if (elapsed >= 15_000) {
      trace([]);
      return;
    }
    const radius = 760 - 380 * elapsed / 15_000;
    trace([{ kind: 'ring', ...origin, radius: 1600, innerRadius: radius }]);
    if (elapsed < 1000 || elapsed % 500 !== 0) return;
    const player = cast.liveAim();
    if (player && Math.hypot(player.x - origin.x, player.y - origin.y) > radius) cast.harmPlayer(0.35);
  });
  return 800;
}

export function lastStroke(cast: BossCast): number {
  const origin = cast.aim();
  const points = [origin];
  let angle = cast.rng() * TAU;
  for (let i = 1; i <= Math.ceil(165 * 7 / 50) + 1; i++) {
    const previous = points[i - 1]!;
    angle += (cast.rng() - 0.5) * 0.7;
    let point = offset(previous, angle, 50);
    if (!cast.isWalkable(point)) {
      angle += Math.PI / 2;
      point = offset(previous, angle, 50);
    }
    points.push(point);
  }
  const path = bossPath(points);
  const shade = cast.trace('ink_frame');
  shade([{ kind: 'ring', ...origin, radius: 1600, innerRadius: 0 }]);
  const preview = cast.trace('ink_sketch');
  const clean = cast.trace('ink_clean');
  preview(path.segments(150));
  cast.announce('¡Sigue el trazo limpio!');
  cast.effect(origin, 150, { ...INK, volume: 0.5, limit: 2 });
  cast.attack();
  cast.at(1300, () => {
    preview([]);
    const update = (elapsed: number) => {
      const head = Math.min(path.length, Math.max(1, elapsed / 7000 * path.length));
      const tail = Math.max(0, head - 420);
      clean(path.segments(150, tail, head));
      const player = cast.liveAim();
      if (elapsed % 500 === 0 && player && path.distanceTo(player, tail, head) > 75) cast.harmPlayer(0.5);
    };
    update(0);
    cast.during(7000, (elapsed) => {
      if (elapsed < 7000) update(elapsed);
      else {
        clean([]);
        shade([]);
      }
    });
  });
  return 8300;
}
