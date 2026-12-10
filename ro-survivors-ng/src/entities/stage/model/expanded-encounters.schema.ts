import { z } from 'zod';
import { stageEncounterSchema } from './stage-encounters.schema';

const gearDrop = z.strictObject({
  id: z.number().int().positive(),
  rate: z.number().nonnegative(),
}).readonly();

/** 驗證擴充模式的遭遇預覽、裝備掉落與裝備來源。 */
export default z.strictObject({
  $schema: z.literal('./expanded-encounters.schema.json'),
  $source: z.string().min(1),
  encounters: z.record(z.string().min(1), stageEncounterSchema).readonly(),
  gearDrops: z.record(z.string().min(1), z.array(gearDrop).readonly()).readonly(),
  gearSources: z.record(z.string().min(1), z.string().min(1)).readonly(),
});
