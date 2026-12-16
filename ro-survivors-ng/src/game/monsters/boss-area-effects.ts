import { z } from 'zod';

/** 直線兩端各放一個特效，中間的特效等距分布。 */
export const lineEffectSchema = z.strictObject({
  count: z.number().int().min(2).max(16),
  radius: z.number().positive(),
  fx: z.enum(['tentacle', 'waterRing', 'dust']),
});

/** 每個落點最多登記 64 次週期傷害。讀取動作樹與快照時使用相同限制。 */
export const damageZoneSchema = z.strictObject({
  style: z.enum(['ink', 'poison', 'fire']),
  durationMs: z.number().int().positive(),
  intervalMs: z.number().int().positive(),
  multiplier: z.number().nonnegative(),
}).refine(({ durationMs, intervalMs }) => durationMs >= intervalMs && Math.floor(durationMs / intervalMs) <= 64,
  '每個傷害區域必須結算 1 至 64 次。');

/** 以線段中點為圓心播放地面特效，不增加傷害判定。 */
export const centerEffectSchema = z.strictObject({
  radius: z.number().positive(),
  fx: z.enum(['rose', 'waterRing']),
});

/** 限制首領資料可播放的音效、音量與同時播放數。 */
export const bossSoundSchema = z.strictObject({
  sound: z.enum(['waves', 'water_spray', 'magnus', 'ef_coin', 'ef_coin2', 'ef_icearrow', 'ef_firehit', 'ef_poisonattack', 'ef_bash']),
  volume: z.number().min(0).max(1),
  limit: z.number().int().min(1).max(16),
});

/** 播放指定位置的演出，不額外觸發命中判定。 */
export const pointEffectSchema = z.enum(['goldBurst', 'blackBubble']);

/** 限制預警結算時的震動時間與強度。 */
export const impactShakeSchema = z.strictObject({
  durationMs: z.number().int().positive(),
  magnitude: z.number().nonnegative(),
});

const duration = z.number().int().positive();
const ratio = z.number().min(0).max(1);

/** 擊退依模擬時鐘分段進行。每一段都須檢查地形。 */
export const knockbackSchema = z.strictObject({
  kind: z.literal('push'), radial: z.boolean().optional(), distance: z.number().positive(), durationMs: duration, stepMs: duration,
}).refine(({ durationMs, stepMs }) => durationMs % stepMs === 0 && durationMs / stepMs <= 64,
  '擊退必須分成 1 至 64 個等長步驟。');

/** 命中後才套用的狀態。只有具方向的預警可以使用擊退。 */
export const hitStatusSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('silence'), durationMs: duration }),
  z.strictObject({ kind: z.literal('slow'), factor: ratio.positive(), durationMs: duration }),
  z.strictObject({ kind: z.literal('freeze'), chance: ratio }),
  /** 時間暫停：玩家被定住，期間不能移動、施放技能或普攻。 */
  z.strictObject({ kind: z.literal('timeStop'), durationMs: duration }),
]);

/** 可在施放或預警結算時建立的週期傷害區域。最後一擊可以晚於區域消退。 */
export const persistentZoneSchema = z.strictObject({
  radius: z.number().positive(), durationMs: duration, style: z.enum(['fire', 'vortex', 'ink', 'poison']),
  slow: ratio.positive().optional(),
  damage: z.strictObject({
    intervalMs: duration, delayMs: z.number().int().nonnegative(), multiplier: z.number().nonnegative(),
  }),
}).refine(({ durationMs, damage }) => durationMs >= damage.intervalMs && Math.floor(durationMs / damage.intervalMs) <= 64,
  '每個持續區域必須結算 1 至 64 次。');

/** 沿衝刺路徑取樣時播放的素材，首段可附帶音效。 */
export const trailEffectSchema = z.strictObject({
  radius: z.number().positive(), fx: z.enum(['str_freeze', 'str_firehit1', 'str_firehit2', 'str_firehit3']),
  sound: bossSoundSchema.optional(),
});

/** 每次只排下一次毒傷。同一場戰鬥再次命中時只延長到期時間。 */
export const poisonSchema = z.strictObject({
  kind: z.literal('poison'), durationMs: duration, intervalMs: duration,
  multiplier: z.number().positive(), radius: z.number().positive(),
}).refine(({ durationMs, intervalMs }) => intervalMs < durationMs && durationMs <= intervalMs * 64,
  '首次毒傷必須早於到期時間，每次命中最多延長 64 個間隔。');

/** 追蹤停止後才下降。落點必須在下降期間的完整步驟抵達。 */
export const flightSchema = z.strictObject({
  stepMs: duration, trackMs: duration, responseMs: duration, climbMs: duration, descentMs: duration,
  landBeforeMs: duration, height: z.number().positive(), fade: ratio,
}).refine((f) => f.responseMs >= f.stepMs && f.landBeforeMs <= f.descentMs && f.landBeforeMs % f.stepMs === 0,
  '飛行追蹤與落地時間不符。');

/** 可攻擊物件存活至預警結束時，在周圍等距召喚指定單位。 */
export const hatchSchema = z.strictObject({
  minionId: z.string().regex(/^[a-z][a-z0-9_]*$/), count: duration.max(16), distance: z.number().positive(),
  stepMs: duration, sound: bossSoundSchema,
});

/** 記錄落物起點與高度的亂數範圍。實際偏移在各次預警開始時抽取。 */
export const fallingProjectileSchema = z.strictObject({
  delayMs: z.number().int().nonnegative(), offsetX: z.number().nonnegative(),
  spreadX: z.number().nonnegative(), offsetY: z.number().nonnegative(), spreadY: z.number().nonnegative(),
  height: z.number().positive(), heightSpread: z.number().nonnegative(), radius: z.number().positive(),
});

/** 每波第一條線在中點播放的音效與震動。 */
export const leadImpactSchema = z.strictObject({ sound: bossSoundSchema, shake: impactShakeSchema });

/** 扇形的附加演出不參與範圍判定。 */
export const splashSchema = z.strictObject({ radius: z.number().positive(), distance: z.number().nonnegative() });

/** 以預警中心建立可造成週期傷害或僅減速的區域。 */
export const groundZoneSchema = z.union([persistentZoneSchema, z.strictObject({
  style: z.literal('web'), radius: z.number().positive(), durationMs: duration, slow: ratio.positive(),
})]);
