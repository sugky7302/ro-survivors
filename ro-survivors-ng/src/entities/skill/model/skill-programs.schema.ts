import { z } from 'zod';
import { actionNodeSchema } from '@shared/lib/combat-action';

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);
const ms = z.number().int().nonnegative();
const range = z.number().positive();
const optionalLimit = z.number().int().positive().optional();

/** 製作依原子種類查閱的嚴格欄位，拒絕不能解析的參數。 */
function atom<Type extends string, Shape extends z.ZodRawShape>(type: Type, shape: Shape) {
  return z.strictObject({ id, type: z.literal(type), ...shape });
}

const area = atom('Area', {
  order: z.literal('field'),
  damage: atom('Damage', { scale: z.number().nonnegative() }),
  sound: z.enum(['thunderstormImpact']).optional(),
});
const leaf = z.discriminatedUnion('type', [
  atom('Emit', {
    target: z.enum(['nearest', 'random']), flightMs: ms, gapMs: ms, fx: id,
    fallback: z.strictObject({ launchRange: range, impactRange: range, reserve: z.number().min(0).max(1) }).optional(),
    launchSounds: z.array(id).min(1).max(16).optional(),
    soundVolume: z.number().min(0).max(1).optional(), soundLimit: optionalLimit,
  }),
  atom('ResolveArea', {}),
  atom('Pulse', { firstMs: ms, gapMs: ms, area, deityScatter: z.boolean() }),
  atom('RequireEnemy', { range }),
  atom('ApplyStatus', {
    status: z.enum(['blessing', 'haste', 'regen']), value: z.enum(['blessingDamage', 'blessHaste', 'clementia']),
    baseMs: ms,
  }),
  atom('Summon', {
    radius: range, xSpread: range, ySpread: range, baseMs: ms, firstTickMs: ms,
    tickMs: z.number().int().positive(), targetDelayMs: ms, damage: z.number().nonnegative(), fx: id,
  }),
  atom('Visual', { fx: id, radius: z.union([range, z.literal('area')]), durationMs: ms }),
  atom('Sound', { sound: id, volume: z.number().min(0).max(1), limit: optionalLimit }),
  atom('CastCue', {}),
]);
const root = actionNodeSchema(leaf);

/** 第一階段的技能程式使用固定輸入通道，技能數值繼續讀取既有曲線。 */
const skillProgram = z.strictObject({
  id: z.enum(['firebolt', 'thunderstorm', 'soul_strike', 'blessing', 'summon_flora']),
  revision: z.literal(1),
  root,
});
const storage = z.strictObject({ $schema: z.string(), $source: z.string(), schemaVersion: z.literal(1),
  programs: z.array(skillProgram).min(1).max(5) });

/** 當前技能程式可使用的原子。 */
export type SkillAtom = z.infer<typeof leaf>;

/** 可依本局程式集版本載入的技能定義。 */
export type SkillProgram = z.infer<typeof skillProgram>;

export default storage;
