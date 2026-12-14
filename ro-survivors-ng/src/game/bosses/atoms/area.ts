import type { BattleBossArea } from '../../events/combat';
import type { BossAtomHost, BossAtomTask } from '../boss-atom-queue';
import { fieldOffset } from '../geometry';
import type { BossAtomHandlers } from './handlers';

const coneImpact = { water: 'tail', slash: 'plainSlash', dark: 'shadowCone', sound: 'sound', gold: 'gold', windCutter: 'windCutter', flyGust: 'flyGust' } as const;

/** 範圍招式只使用瞄準、姿勢、亂數及預警排程能力。 */
type AreaHost = Pick<BossAtomHost,
  'handle' | 'now' | 'source' | 'target' | 'lockedTarget' | 'face' | 'pose' | 'rng' | 'rememberRandom' | 'enqueue' | 'warnNow'>;

/** 即時預警在下一個動作前取得識別碼。一般預警保留佇列的同時刻順序。 */
function registerArea(
  host: AreaHost, immediate: boolean | undefined,
  warning: Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'handle' | 'at' | 'skillKey'>,
): void {
  if (immediate) host.warnNow(warning);
  else host.enqueue({ type: 'warn', at: host.now, handle: host.handle, ...warning });
}

export const areaAtoms = {
  /** 在施放時固定圓心。持續區域要等預警結算才建立。 */
  Circle(atom, context) {
    if (atom.vision) context.rememberRandom();
    const source = atom.atTarget ? context.target : context.source;
    registerArea(context, atom.immediate, { windupMs: atom.windupMs, multiplier: atom.multiplier,
      onHit: atom.onHit, zone: atom.zone,
      ...(atom.vision || atom.style === 'inkEyes' ? { vision: atom.vision ?? null } : {}),
      area: { kind: 'circle', x: source.x, y: source.y, radius: atom.radius }, fx: atom.style, pose: atom.pose ?? true,
      ...(atom.clearGuard && { clearGuard: atom.clearGuard }), ...(atom.shake && { impactShake: atom.shake }),
      ...(atom.effect && { pointEffect: { fx: atom.effect, points: [{ x: source.x, y: source.y }], radius: atom.radius } }) });
  },

  /** 首道扇形立即定向，後續扇形到起手時再瞄準。 */
  Cone(atom, context) {
    const { handle, now, source, target } = context;
    const angle = Math.atan2(target.y - source.y, target.x - source.x);
    const fx = coneImpact[atom.style ?? 'water'];
    const effect = atom.firstEffect;
    const reach = atom.radius * (effect?.reach ?? 0);
    // 首擊的演出半徑依扇形寬度縮放，不改變判定範圍。
    const pointEffect = effect && { fx: effect.fx, points: [fieldOffset(source, angle, reach)],
      radius: Math.max(atom.radius * effect.minScale, Math.min(atom.radius * effect.maxScale, reach * Math.sin(atom.halfAngle))) };
    // 即時預警、首擊演出和向外擊退的扇形先寫半徑，保持既有事件指紋。
    const { radius, halfAngle } = atom;
    const { x, y } = source;
    const pushFallback = atom.onHit?.kind === 'push' && atom.onHit.radial ? context.lockedTarget : undefined;
    const area: BattleBossArea = pointEffect || atom.immediate || pushFallback
      ? { kind: 'cone', x, y, angle, radius, halfAngle }
      : { kind: 'cone', x, y, angle, halfAngle, radius };
    context.face(target);
    registerArea(context, atom.immediate, { windupMs: atom.windupMs, multiplier: atom.multiplier,
      area, fx, pose: true, onHit: atom.onHit, pushFallback, ...(pointEffect && { pointEffect }) });
    for (let index = 1; index < (atom.count ?? 1); index++) {
      context.enqueue({ type: 'coneWindup', at: now + index * (atom.gapMs ?? 0), handle,
        fallback: target, radius: atom.radius, halfAngle: atom.halfAngle, windupMs: atom.windupMs,
        multiplier: atom.multiplier, fx, onHit: atom.onHit });
    }
  },

  /** 半徑由內向外排列。向內收縮時只反轉施放順序，保留每圈的邊界。 */
  RingWaves(atom, context) {
    const { handle, now, source } = context;
    for (let wave = 0; wave < atom.radii.length; wave++) {
      const index = atom.inward ? atom.radii.length - 1 - wave : wave;
      const radius = atom.radii[index]!;
      const innerRadius = atom.radii[index - 1] ?? atom.innerRadius ?? 0;
      // 重播依序列化結果比對事件。由外向內的預警先寫外徑，由內向外的預警先寫內徑。
      const area: BattleBossArea = atom.inward
        ? { kind: 'ring', x: source.x, y: source.y, radius, innerRadius }
        : { kind: 'ring', x: source.x, y: source.y, innerRadius, radius };
      context.enqueue({ type: 'warn', at: now + wave * atom.intervalMs, handle, area,
        windupMs: atom.windupMs, multiplier: atom.multiplier, fx: atom.style ?? 'ringWave',
        pose: atom.pose ?? true, onHit: atom.onHit, trueDamage: atom.trueDamage,
        ...(atom.effect && { pointEffect: { fx: atom.effect, points: [{ x: source.x, y: source.y }], radius } }) });
    }
  },

  /** 相鄰波次錯開半個扇區。每波只有第一道扇形播放主要效果。 */
  ConeWaves(atom, context) {
    const { handle, now, source, target } = context;
    const aim = Math.atan2(target.y - source.y, target.x - source.x);
    const spacing = 2 * Math.PI / atom.count;
    context.face(target);
    for (let wave = 0; wave < atom.waves; wave++) {
      const direction = aim + (wave % 2) * spacing / 2;
      for (let index = 0; index < atom.count; index++) {
        const area = { kind: 'cone', x: source.x, y: source.y, angle: direction + index * spacing,
          halfAngle: spacing / 4, radius: atom.radius } satisfies BattleBossArea;
        context.enqueue({ type: 'warn', at: now + wave * atom.windupMs, handle, area, windupMs: atom.windupMs,
          multiplier: atom.multiplier, fx: index === 0 ? 'surf' : 'surfSecondary', pose: index === 0 });
      }
    }
  },

  /** 依波次預先抽取偏移。第一波距離固定為零，仍須消耗角度亂數。 */
  FallingCircles(atom, context) {
    const { handle, now } = context;
    const target = atom.lockedFallback ? context.lockedTarget : context.target;
    if (atom.pose !== false) context.pose(now);
    const lead = atom.leadStyle ?? (atom.style === 'poisonFog' ? 'poisonFogLead' : atom.style);
    for (let wave = 0; wave < atom.count; wave++) {
      const angle = context.rng() * Math.PI * 2;
      const minimum = atom.minSpreadRatio ?? 0;
      const offset = wave === 0 ? 0 : atom.spread * (minimum + (1 - minimum) * context.rng());
      context.enqueue({ type: 'aim', handle, at: now + wave * atom.intervalMs, fallback: target,
        dx: Math.cos(angle) * offset, dy: Math.sin(angle) * offset, radius: atom.radius,
        windupMs: atom.windupMs, multiplier: atom.multiplier,
        fx: wave === 0 ? lead : atom.style, trueDamage: atom.trueDamage, onHit: atom.onHit, ...(atom.damageZone && { damageZone: atom.damageZone }) });
    }
  },

  /** 保留後續噴射的亂數狀態，各次起手沿用鎖定目標。 */
  BubbleSpray(atom, context) {
    const { handle, now } = context;
    context.rememberRandom();
    for (let index = 0; index < atom.count; index++) {
      context.enqueue({ type: 'bubbleWindup', at: now + index * atom.gapMs, handle,
        fallback: context.lockedTarget, radius: atom.radius, halfAngle: atom.halfAngle,
        windupMs: atom.windupMs, multiplier: atom.multiplier,
        spray: { durationMs: atom.durationMs, bubbles: atom.bubbles, last: index === atom.count - 1 } });
    }
  },
} satisfies Partial<BossAtomHandlers<AreaHost>>;
