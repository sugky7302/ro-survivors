import { z } from 'zod';
import { actionNodeSchema } from '../combat/action-node-schema';
import { type ActionNode, validateActionTree } from '@engine';
import { BASE_ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import { SkillType } from './skill.constants';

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
  atom('ProjectileVolley', { fx: id.optional() }),
  atom('DirectStrike', { fx: id.optional(), fxDurationMs: ms.optional() }),
  atom('Orbit', { fx: id.optional() }),
  atom('AreaPulse', { fx: id.optional(), durationMs: ms.optional() }),
  atom('ConeVolley', { gapMs: ms, echoMs: ms, fx: id, echoFx: id }),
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

/** 查詢巢狀程式是否使用指定原子，供技能類型驗證。 */
function includesAction(node: ActionNode<z.infer<typeof leaf>>, type: z.infer<typeof leaf>['type']): boolean {
  if ('children' in node) return node.children.some((child) => includesAction(child, type));
  if ('child' in node) return includesAction(node.child, type);
  return node.type === type;
}

/** 技能程式只登記所需原子。技能數值繼續讀取既有曲線。 */
const skillProgram = z.strictObject({
  id: z.enum(Object.keys(BASE_ACTIVE_SKILL_SPECS)),
  revision: z.literal(1),
  since: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional(),
  root,
}).superRefine(({ id, root, since }, context) => {
  try {
    validateActionTree(root);
  } catch (error) {
    context.addIssue({ code: 'custom', path: ['root'], message: String(error) });
    return;
  }
  const type = BASE_ACTIVE_SKILL_SPECS[id as keyof typeof BASE_ACTIVE_SKILL_SPECS].type;
  if (includesAction(root, 'ProjectileVolley') && (since !== 2 || type !== SkillType.Projectile)) {
    context.addIssue({ code: 'custom', path: ['root'], message: `ProjectileVolley: ${id} requires projectile data and skillAtomsRules 2` });
  }
  if ((includesAction(root, 'AreaPulse') || includesAction(root, 'ConeVolley')) &&
      (since !== 3 || type !== SkillType.Aoe)) {
    context.addIssue({ code: 'custom', path: ['root'], message: `Area atom: ${id} requires area data and skillAtomsRules 3` });
  }
  if ((includesAction(root, 'DirectStrike') && type !== SkillType.Single) ||
      (includesAction(root, 'Orbit') && type !== SkillType.Orbit)) {
    context.addIssue({ code: 'custom', path: ['root'], message: `Incompatible combat atom for ${id}` });
  }
});
const storage = z.strictObject({ $schema: z.string(), $source: z.string(), schemaVersion: z.literal(1),
  programs: z.array(skillProgram).min(1) }).superRefine(({ programs }, context) => {
    const seen = new Set<string>();
    programs.forEach(({ id }, index) => {
      if (seen.has(id)) context.addIssue({ code: 'custom', path: ['programs', index, 'id'], message: `Duplicate skill program: ${id}` });
      seen.add(id);
    });
  });

/** 當前技能程式可使用的原子。 */
export type SkillAtom = z.infer<typeof leaf>;

/** 可依本局程式集版本載入的技能定義。 */
export type SkillProgram = z.infer<typeof skillProgram>;

export default storage;
