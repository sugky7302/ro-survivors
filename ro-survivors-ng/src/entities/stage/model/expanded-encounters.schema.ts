import { z } from 'zod';
import { stageEncounterSchema } from './stage-encounters.schema';

/** 驗證擴充模式專有的遭遇與卡片掉落。 */
export default z.strictObject({
  $schema: z.literal('./expanded-encounters.schema.json'),
  $source: z.string().min(1),
  encounters: z.record(z.string().min(1), stageEncounterSchema).readonly(),
});
