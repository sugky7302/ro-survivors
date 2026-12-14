import type { BattleEvent } from '@game/presentation';

/** 影像合成時使用的顏色與基礎大小。 */
interface CriticalNumberStyle {
  readonly color: string;
  readonly scale: number;
  readonly outline: string;
}

/** 取樣後的浮字動畫值，可跨浮字重用。 */
export interface DamageNumberPose {
  lift: number;
  drift: number;
  scale: number;
  opacity: number;
}

// 暴擊色階的錨點：亮紅至深紅。字級與記號不隨階級變化，只換顏色。
const CRITICAL_COLOR_STOPS = ['#ff4949', '#f73636', '#e72222', '#cd1515', '#ab0808'] as const;
// 暴擊階級的最大值，超過此值仍然使用最高階的顏色。
const MAX_CRITICAL_TIERS = 8;

/**
 * 兩個十六進位色碼之間的線性插值。
 * 例如：mixHexColor('#ff0000', '#00ff00', 0.5) → '#808000'
 * @param from 起始顏色
 * @param to 結束顏色
 * @param ratio 插值比例
 * @returns 插值後的顏色
 */
function mixHexColor(from: string, to: string, ratio: number): string {
  // 這裡假設 from 與 to 都是有效的 7 字元十六進位色碼（例如 '#ff0000'）。
  // 解析每個色彩通道（紅、綠、藍），並進行線性插值。
  // 十六進位色碼的格式為 '#RRGGBB'，其中 RR、GG、BB 是兩位十六進位數字。
  // hex.slice(1 + index * 2, 3 + index * 2) 會取得對應通道的十六進位字串，然後使用 Number.parseInt 轉換為數字。
  // 最後將插值後的數值轉換回十六進位字串，並組合成新的顏色字串。
  const channel = (hex: string, index: number) => Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  // 計算每個通道的插值值，並將結果四捨五入為整數。
  // 公式是：from + (to - from) * ratio，其中 ratio 是 0 到 1 之間的值。
  const mixed = [0, 1, 2].map((index) => Math.round(channel(from, index) + (channel(to, index) - channel(from, index)) * ratio));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

/** 依暴擊階級調整紅框的色深，白色字心維持一致。 */
function criticalColor(tier: number): string {
  const level = Math.min(MAX_CRITICAL_TIERS, Math.max(1, Math.trunc(tier)));
  const stops = CRITICAL_COLOR_STOPS.length - 1;
  const position = (level - 1) / Math.max(1, MAX_CRITICAL_TIERS - 1) * stops;
  const low = Math.min(stops, Math.floor(position));
  const high = Math.min(stops, low + 1);
  return mixHexColor(CRITICAL_COLOR_STOPS[low]!, CRITICAL_COLOR_STOPS[high]!, position - low);
}

/** 暴擊字以白字為基準，回彈後穩定在 1.35 倍。 */
export function criticalNumberStyle(tier: number): CriticalNumberStyle {
  return { color: '#ffffff', scale: 1.35, outline: criticalColor(tier) };
}

export const NumberKind = {
  Normal: 'normal', Critical: 'critical', Burst: 'burst', Hit: 'hit', Total: 'total',
} as const;

/** 獨立計時的呈現層。暴擊數字與底圖共用命中點，各自退場。 */
export type NumberKind = (typeof NumberKind)[keyof typeof NumberKind];

export const NUMBER_MOTION = {
  normal:   { life: 750,  fade: 0.60, layer: 1, vx: 40, vy: 180, gravity: 550 },
  hit:      { life: 650,  fade: 0.55, layer: 2, vx: 15, vy: 120, gravity: 450 },
  burst:    { life: 400,  fade: 0.45, layer: 3, vx: 20, vy: 220, gravity: 400 },
  critical: { life: 950,  fade: 0.70, layer: 4, vx: 20, vy: 220, gravity: 400 },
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
  const flight = kind === NumberKind.Burst ? Math.min(0.1, t) : t;
  out.drift = straight || reducedMotion || kind === NumberKind.Total ? 0 : velocity * flight;
  out.lift = reducedMotion ? 0 : straight ? 60 * flight : vy * flight - gravity * flight * flight / 2;
  if (kind === NumberKind.Total) {
    // 積分速度 20 + 55(1-p)²，末速保持每秒 20 像素。
    out.lift = reducedMotion ? 0 : t * (20 + 55 * (1 - p + p * p / 3));
    out.scale = reducedMotion ? 1.25 : popScale(ms / 120, 0.5, 1.5, 1.25, 1.7);
  } else if (kind === NumberKind.Critical) {
    out.scale = reducedMotion ? 1.35 : popScale(ms / 120, 0.4, 1.75, 1.35, 2.2) - 0.25 * (1 - out.opacity);
  } else if (kind === NumberKind.Burst) {
    out.scale = reducedMotion ? 1.5 : ms < 80 ? 0.2 + 1.3 * (1 - 2 ** (-10 * ms / 80))
      : 1.5 + 0.15 * (ms - 80) / (life - 80);
  } else {
    const hit = kind === NumberKind.Hit;
    const peak = hit ? 0.95 : 1.05;
    const rise = hit ? 60 : 80;
    out.scale = reducedMotion ? 1 : ms < rise ? peak - (peak - 0.6) * (1 - ms / rise) ** 2
      : peak - (peak - 0.5) * (ms - rise) / (life - rise);
  }
  return out;
}

/** 對單段命中取樣。傳入數字本身的年齡，不含星芒提前播放的時間。 */
export function criticalNumberPose(
  ageMs: number, tier: number, straight: boolean, reducedMotion: boolean, velocityX = 0,
): DamageNumberPose {
  return damageNumberPose(tier > 0 ? NumberKind.Critical : NumberKind.Normal, ageMs, velocityX, straight, reducedMotion);
}

/** 傷害浮字顏色。 */
export function damageNumberColor(event: Extract<BattleEvent, { type: 'damage' | 'heal' }>): string {
  if (event.type === 'heal') return '#00ff00';
  if (event.isPlayerTarget) return '#ff0000';
  if (event.crit) return '#ffffff';
  if (event.status === 'poison') return '#9d5cff';
  if (event.status === 'burn') return '#ff7a3c';
  if (event.status === 'bleed') return '#ff4d5e';
  return '#ffffff';
}
