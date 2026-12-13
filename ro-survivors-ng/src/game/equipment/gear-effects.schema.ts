import { z } from 'zod';

import { GearEffectKind } from './gear-effect-kind';

/** 產生裝備效果的語系鍵驗證器，限定名稱或說明的字尾。 */
const effectKey = (suffix: 'name' | 'desc') =>
  z.string().regex(new RegExp(`^equipEffect\\.[a-zA-Z0-9]+\\.${suffix}$`));

/** 單一裝備效果的定義。`params` 只放數值，讓觸發邏輯與文案分離。 */
const gearEffectSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9_]*$/),
  kind: z.enum(GearEffectKind),
  name: effectKey('name'),
  desc: effectKey('desc'),
  params: z.record(z.string(), z.number().finite()),
}).readonly();

/** 裝備效果目錄。建置時驗證 ID 唯一且每個效果都有文案鍵。 */
const gearEffectsDataSchema = z.strictObject({
  $schema: z.literal('./gear-effects.schema.json'),
  $source: z.string().min(1),
  weightBase: z.number().positive().optional(),
  effects: z.array(gearEffectSchema).min(1).readonly()
    .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length, '裝備效果 ID 必須唯一'),
});

/** 裝備效果目錄的資料形狀。 */
export type GearEffectsData = z.infer<typeof gearEffectsDataSchema>;
/** 單一裝備效果的資料形狀。 */
export type GearEffectDefinition = z.infer<typeof gearEffectSchema>;

export default gearEffectsDataSchema;
