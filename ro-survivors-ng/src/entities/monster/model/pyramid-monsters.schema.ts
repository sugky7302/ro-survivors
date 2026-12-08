import { z } from 'zod';
import { monsterCatalogSchema } from './monsters.schema';

/** 金字塔原生怪物目錄。 */
export default z.strictObject({
  $schema: z.literal('./pyramid-monsters.schema.json'),
  $source: z.string().min(1),
  monsters: monsterCatalogSchema,
});
