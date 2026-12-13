import { z } from 'zod';
import { towerUpgradeSchema } from './tower-upgrades.schema';

const id = z.string().min(1);
const towerBlock = z.strictObject({
  id,
  nameKey: z.string().regex(/^stage\.[a-zA-Z0-9]+\.name$/),
  mapId: id,
  mvpId: id,
  waves: z.array(z.array(id).min(1).readonly()).min(1).readonly(),
  minis: z.array(id).readonly(),
  summonId: id.optional(),
}).readonly();

const sourceUpgrade = z.strictObject({
  ...towerUpgradeSchema.unwrap().shape,
  effect: z.strictObject({
    field: id,
    type: z.enum(['add', 'multiply', 'set']),
    perRank: z.number().positive(),
  }).readonly(),
}).readonly();

/** 按樓層順序登錄的塔主題、怪物池與頭目配置。 */
export type TowerBlock = z.infer<typeof towerBlock>;

/** 驗證塔樓主題及來源目錄的強化與怪物數值。 */
export default z.strictObject({
  $schema: z.literal('./tower-catalog.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    blocks: z.array(towerBlock).min(1).readonly(),
    upgrades: z.array(sourceUpgrade).readonly(),
    monsters: z.array(z.strictObject({
      id,
      hp: z.number().positive(),
      damage: z.number().nonnegative(),
    }).readonly()).readonly(),
  }).readonly(),
});
