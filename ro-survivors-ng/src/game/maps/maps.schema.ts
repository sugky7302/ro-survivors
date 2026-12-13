import { z } from 'zod';

const grid = z.strictObject({
  file: z.string().min(1),
  w: z.number().int().positive(),
  h: z.number().int().positive(),
}).readonly();
const theme = z.strictObject({ id: z.string().min(1), cells: z.string().min(1) }).readonly();
const mapDefinition = z.strictObject({
  id: z.string().min(1),
  name: z.string().regex(/^map\.[a-zA-Z0-9]+\.name$/),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  zoom: z.number().positive(),
  collision: grid,
  altitude: grid,
  models: z.string().min(1),
  ambient: z.string(),
  themes: z.array(theme).readonly().optional(),
}).readonly();

/** 地圖遮罩的素材名稱及格數。 */
export type MapCollision = z.infer<typeof grid>;

/** 地圖高度素材的名稱及格數。 */
export type MapAltitude = z.infer<typeof grid>;

/** 無盡之塔指定樓層主題的地板格資料。 */
export type MapTheme = z.infer<typeof theme>;

/** 地圖素材索引和尺寸。名稱由 map 語系檔解析。 */
export type MapDef = z.infer<typeof mapDefinition>;

/** 驗證地圖目錄。檔案路徑相對於個別地圖的素材目錄。 */
export default z.strictObject({
  $schema: z.literal('./maps.schema.json'),
  $source: z.string().min(1),
  maps: z.array(mapDefinition).min(1).readonly(),
});
