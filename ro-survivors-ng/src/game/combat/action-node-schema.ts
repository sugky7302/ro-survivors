import { z } from 'zod';
import type { ActionNode } from '@engine';

/** 建立技能與首領可共用的節點 schema。具體原子的欄位由所屬領域驗證。 */
export function actionNodeSchema<Leaf extends z.ZodType>(leaf: Leaf): z.ZodType<ActionNode<z.infer<Leaf>>> {
  const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);
  const tree: z.ZodType<ActionNode<z.infer<Leaf>>> = z.lazy(() => z.union([
    z.strictObject({ id, type: z.enum(['Sequence', 'Parallel']), children: z.array(tree).min(1).max(16) }),
    z.strictObject({ id, type: z.literal('Repeat'), count: z.union([z.number().int().min(1).max(128), z.literal('effectiveCount')]),
      child: tree }),
    leaf,
  ])) as z.ZodType<ActionNode<z.infer<Leaf>>>;
  return tree;
}
