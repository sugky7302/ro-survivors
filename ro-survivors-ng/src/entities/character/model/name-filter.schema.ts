import { z } from 'zod';

/** 驗證角色名稱 light 過濾規則與正規化用的字元替換。 */
const nameFilter = z.strictObject({
  $schema: z.literal('./name-filter.schema.json'),
  $source: z.string().min(1),
  BLOCKED_NAME_PATTERNS: z.array(z.string().min(1)).readonly(),
  NAME_CHARACTER_SUBSTITUTIONS: z.record(z.string().length(1), z.string().regex(/^[a-z]$/)).readonly(),
});

export default nameFilter;

/** 角色名稱過濾的原作詞樣式與單字元替換表。 */
export type NameFilterData = Omit<z.infer<typeof nameFilter>, '$schema' | '$source'>;
