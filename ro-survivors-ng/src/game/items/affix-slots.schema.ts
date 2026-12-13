import { z } from 'zod';
import { GearSlotKind, PrimaryAffixStat, SecondaryAffixStat, SlotAffixStat } from './item-identifiers';

/** 第三及第四欄使用的功能詞綴。 */
const functionalStat = z.enum([...Object.values(SecondaryAffixStat), ...Object.values(SlotAffixStat), 'cast', 'pickup']);

/** 候選至少有一項。資料中同欄同名的詞綴只可登錄一次。 */
const pool = z.array(z.strictObject({ stat: functionalStat, weight: z.int().positive() })).min(1)
  .refine((entries) => new Set(entries.map(({ stat }) => stat)).size === entries.length);

/** 底材違規效果的合法替換與 GS 比例。 */
const replacements = z.partialRecord(
    z.enum(['critChance', 'critMult', 'discovery', 'pierceChance']),
    z.strictObject({
      stat: z.enum(['critMult', 'haste', 'areaMult', 'damageReduction', 'maxHp', 'flee']),
      scale: z.number().positive(),
    }),
  );

/** 依部位保存新一般掉落的權重與底材固定效果替換。 */
const schema = z.strictObject({
  $schema: z.literal('./affix-slots.schema.json'),
  $source: z.string().min(1),
  slots: z.record(z.enum(GearSlotKind), z.strictObject({
    preferred: z.array(z.enum(PrimaryAffixStat)).max(2)
      .refine((entries) => new Set(entries).size === entries.length),
    third: pool,
    fourth: pool,
  })),
  replacements: z.partialRecord(z.enum(GearSlotKind), replacements),
  replacementOverrides: z.record(z.string().regex(/^\d+$/), replacements),
});

export default schema;
