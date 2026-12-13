import { z } from 'zod';
import { EXPANDED_STATUS_IDS } from './status-effect.constants';

const attack = z.strictObject({
  monsterId: z.string().min(1),
  statusId: z.enum(EXPANDED_STATUS_IDS),
  chance: z.number().min(0).max(1),
  source: z.string().min(1),
}).readonly();

/** 一般怪物命中時可能施加的擴充異常狀態。 */
export type MonsterStatusAttack = z.infer<typeof attack>;

/** 驗證怪物命中觸發狀態的機率及硬控免疫時間。 */
export default z.strictObject({
  $schema: z.literal('./monster-status-attacks.schema.json'),
  $source: z.string().min(1),
  hardCcImmunitySec: z.number().nonnegative(),
  attacks: z.array(attack).readonly(),
});
