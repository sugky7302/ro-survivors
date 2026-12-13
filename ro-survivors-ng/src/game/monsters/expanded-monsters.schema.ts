import { z } from 'zod';
import { monsterAttributesByIdSchema } from './monster-attributes.schema';
import { monsterCatalogSchema } from './monsters.schema';

/** 記錄擴充地區的怪物與防禦屬性。 */
export default z.strictObject({
  $schema: z.literal('./expanded-monsters.schema.json'),
  $source: z.string().min(1),
  monsters: monsterCatalogSchema,
  attributes: monsterAttributesByIdSchema,
});
