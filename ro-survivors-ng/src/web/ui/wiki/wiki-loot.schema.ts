import { z } from 'zod';

const wikiKey = z.string().regex(/^wiki\.[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*$/);
const icon = z.string().min(1);
const rhythm = z.strictObject({
  icon,
  title: z.union([wikiKey, z.literal('Zeny')]),
  desc: wikiKey,
}).readonly();
const gearSlot = z.strictObject({ icon, name: wikiKey }).readonly();

/** 驗證百科的局內事件、裝備欄位與依品質排列的詞綴。 */
const wikiLoot = z.strictObject({
  $schema: z.literal('./wiki-loot.schema.json'),
  $source: z.string().min(1),
  runRhythm: z.array(rhythm).readonly(),
  gearSlots: z.array(gearSlot).readonly(),
  gearAffixes: z.array(wikiKey).readonly(),
});

export default wikiLoot;

/** 百科局內事件與裝備章節依原作順序顯示的資料列。 */
export type WikiLootData = Omit<z.infer<typeof wikiLoot>, '$schema' | '$source'>;
