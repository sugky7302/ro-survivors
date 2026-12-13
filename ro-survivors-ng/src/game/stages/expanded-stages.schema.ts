import { z } from 'zod';
import { stageDefinitionSchema } from './stages.schema';

/** 驗證依擴充模式開關列出的關卡與波次。 */
export default z.strictObject({
  $schema: z.literal('./expanded-stages.schema.json'),
  $source: z.string().min(1),
  stages: z.array(stageDefinitionSchema).min(1).readonly(),
});
