import type { BattleEvent } from '@game/presentation';

/** 影像合成時使用的顏色與基礎大小。 */
interface CriticalNumberStyle {
  readonly color: string;
  readonly scale: number;
}

/** 取樣後的浮字動畫值，可跨浮字重用。 */
export interface DamageNumberPose {
  lift: number;
  drift: number;
  scale: number;
  opacity: number;
}

const CRITICAL_STYLE: CriticalNumberStyle = { color: '#ffe066', scale: 1.35 };

/** 各階暴擊共用黃字黑框與回彈後的比例。 */
export function criticalNumberStyle(_tier: number): CriticalNumberStyle {
  return CRITICAL_STYLE;
}

export const NumberKind = {
  Normal: 'normal', Critical: 'critical', Burst: 'burst', Hit: 'hit', Total: 'total',
} as const;

/** 區分浮字圖層，暴擊數字與底圖共用動態及退場時間。 */
export type NumberKind = (typeof NumberKind)[keyof typeof NumberKind];

/** 暴擊弧線沿用原作：先小幅上揚再落下，同時往旁邊飄並線性淡出。單位為螢幕像素。 */
const CRITICAL_ARC = { rise: 140, fall: 290 } as const;
const CRITICAL_MOTION = { life: 1500, fade: 0, vx: 120, vy: 0, gravity: 0 } as const;

export const HIT_SCALE = 1.25;

export const NUMBER_MOTION = {
  normal:   { life: 750,  fade: 0.60, layer: 1, vx: 40, vy: 180, gravity: 550 },
  hit:      { life: 650,  fade: 0.55, layer: 2, vx: 15, vy: 120, gravity: 450 },
  burst:    { ...CRITICAL_MOTION, layer: 3 },
  critical: { ...CRITICAL_MOTION, layer: 4 },
  total:    { life: 1100, fade: 0.70, layer: 4, vx: 0,  vy: 75,  gravity: 0 },
} as const;

/** 將 Ease-Out Back 在極值處分段正規化，讓過衝時間與指定峰值互不牽制。 */
function popScale(t: number, start: number, peak: number, end: number, overshoot: number): number {
  const x = Math.min(1, t) - 1;
  const turn = -2 * overshoot / (3 * (overshoot + 1));
  const extra = overshoot * turn * turn / 3;
  const back = x * x * ((overshoot + 1) * x + overshoot);
  return x < turn ? start + (peak - start) * (1 + back) / (1 + extra) : end + (peak - end) * back / extra;
}

/** 按局部時間取樣。位移單位為螢幕像素，向上為正。可重用輸出以免逐幀配置。 */
export function damageNumberPose(
  kind: NumberKind, ageMs: number, velocity: number, straight: boolean, reducedMotion: boolean,
  out: DamageNumberPose = { lift: 0, drift: 0, scale: 1, opacity: 1 },
): DamageNumberPose {
  const { life, fade, vy, gravity } = NUMBER_MOTION[kind];
  const ms = Math.max(0, Math.min(ageMs, life));
  const t = ms / 1000;
  const p = ms / life;
  out.opacity = ageMs < 0 ? 0 : Math.min(1, (1 - p) / (1 - fade));
  out.drift = straight || reducedMotion || kind === NumberKind.Total ? 0 : velocity * t;
  out.lift = reducedMotion ? 0 : straight ? 60 * t : vy * t - gravity * t * t / 2;
  if (kind === NumberKind.Total) {
    // 積分速度 20 + 55(1-p)²，末速保持每秒 20 像素。
    out.lift = reducedMotion ? 0 : t * (20 + 55 * (1 - p + p * p / 3));
    out.scale = reducedMotion ? 1.25 : popScale(ms / 120, 0.5, 1.5, 1.25, 1.7);
  } else if (kind === NumberKind.Critical || kind === NumberKind.Burst) {
    if (!straight && !reducedMotion) {
      out.lift = CRITICAL_ARC.rise * Math.sin(1.5 * Math.PI * p) - CRITICAL_ARC.fall * p;
    }
    const shrink = 0.7 * p;
    out.scale = reducedMotion ? CRITICAL_STYLE.scale : popScale(ms / 120, 0.4, 1.75, CRITICAL_STYLE.scale, 2.2) - shrink;
  } else {
    const hit = kind === NumberKind.Hit;
    const peak = hit ? 0.95 * HIT_SCALE : 1.05 * 1.15;
    const start = 0.6 * HIT_SCALE;
    const end = 0.5 * HIT_SCALE;
    const rise = hit ? 60 : 80;
    out.scale = reducedMotion ? HIT_SCALE : ms < rise ? peak - (peak - start) * (1 - ms / rise) ** 2
      : peak - (peak - end) * (ms - rise) / (life - rise);
  }
  return out;
}

/** 對單段命中取樣。暴擊字和星芒共用出場時間與位移，只分開計算尺寸和淡出。 */
export function criticalNumberPose(
  ageMs: number, tier: number, straight: boolean, reducedMotion: boolean, velocityX = 0,
): DamageNumberPose {
  return damageNumberPose(tier > 0 ? NumberKind.Critical : NumberKind.Normal, ageMs, velocityX, straight, reducedMotion);
}

/** 傷害浮字顏色。 */
export function damageNumberColor(event: Extract<BattleEvent, { type: 'damage' | 'heal' }>): string {
  if (event.type === 'heal') return '#00ff00';
  if (event.isPlayerTarget) return '#ff0000';
  if (event.crit) return CRITICAL_STYLE.color;
  if (event.status === 'poison') return '#9d5cff';
  if (event.status === 'burn') return '#ff7a3c';
  if (event.status === 'bleed') return '#ff4d5e';
  return '#ffffff';
}
