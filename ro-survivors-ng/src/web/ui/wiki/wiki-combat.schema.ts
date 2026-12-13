import { z } from 'zod';

const wikiKey = z.string().regex(/^wiki\.[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*$/);
const icon = z.string().min(1);
const statCard = z.strictObject({
  id: z.enum(['str', 'agi', 'vit', 'int', 'dex', 'luk']),
  icon,
  name: z.enum(['STR', 'AGI', 'VIT', 'INT', 'DEX', 'LUK']),
  desc: wikiKey,
}).readonly();
const damageChainStep = z.strictObject({ icon, label: wikiKey, desc: wikiKey });
const damageSource = damageChainStep.extend({
  kind: z.enum(['melee', 'ranged', 'magic']),
  formula: wikiKey,
}).readonly();
const survivalState = z.strictObject({ icon, name: wikiKey, desc: wikiKey }).readonly();

/** 驗證百科戰鬥表格與其顯示欄位。 */
const wikiCombat = z.strictObject({
  $schema: z.literal('./wiki-combat.schema.json'),
  $source: z.string().min(1),
  statCards: z.array(statCard).readonly(),
  damageChain: z.array(damageChainStep.readonly()).readonly(),
  damageSources: z.array(damageSource).readonly(),
  survivalStates: z.array(survivalState).readonly(),
});

export default wikiCombat;

/** 百科戰鬥章節依原作順序顯示的資料列。 */
export type WikiCombatData = Omit<z.infer<typeof wikiCombat>, '$schema' | '$source'>;
