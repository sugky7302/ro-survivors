import { z } from 'zod';

const releaseIds = z.array(z.string().regex(/^[a-z][a-zA-Z0-9]*$/)).min(1).refine(
  (ids) => new Set(ids).size === ids.length,
  '版本識別碼不可重複。',
);

/** 驗證版本顯示順序與公告已讀識別碼。 */
const changelogIndex = z.strictObject({
  $schema: z.literal('./changelog-index.schema.json'),
  $source: z.string().min(1),
  revision: z.string().min(1),
  ng: releaseIds,
  standalone: releaseIds,
  archive: releaseIds,
});

export default changelogIndex;

/** 公告讀取資料使用版本索引決定順序及跨語系的已讀值。 */
export type ChangelogIndex = Omit<z.infer<typeof changelogIndex>, '$schema' | '$source'>;
