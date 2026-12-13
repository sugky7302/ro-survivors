import { z } from 'zod';
const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const id = z.string().min(1);
const ids = z.array(id).readonly();
const categoryId = z.enum(['stages','jobs','bosses','hunt','pets','feats']);
const perkId = z.enum(['reroll','reroll_card','banish','banish_up','focus']);
const category = z.strictObject({id: categoryId, name: label}).readonly();
const measure = z.discriminatedUnion('kind', [
  z.strictObject({kind: z.literal('field'), field: z.enum(['maxLevel','maxJobLevel','totalKills','runs','wins'])}),
  z.strictObject({kind: z.literal('count'), field: z.enum(['stages','promotions','jobs','pets','loyalPets']), ids: ids.optional()}),
  z.strictObject({kind: z.enum(['kills','distinct-kills']), ids}),
]).readonly();
const variable = z.union([
  label, z.number(), z.strictObject({monsterId: id}).readonly(), z.strictObject({monsterIds: ids}).readonly(),
]);
const achievement = z.strictObject({
  category: categoryId, id, name: label, description: label,
  points: z.number().int().nonnegative(), goal: z.number().int().positive(),
  measure, vars: z.record(id, variable).readonly(), reward: z.number().int().nonnegative().optional(),
}).readonly();
const perk = z.strictObject({
  id: perkId, name: label, icon: id, desc: label, cost: z.array(z.number().int().positive()).readonly(),
}).readonly();

/** 成就清單的分類。 */
export type AchievementCategory = z.infer<typeof categoryId>;

/** 成就點數可購買的特權。 */
export type PerkId = z.infer<typeof perkId>;

/** 成就顯示文字可插入的資料。 */
export type AchievementVariable = z.infer<typeof variable>;

/** 單一成就的計數、顯示與獎勵資料。 */
export type AchievementDefinition = z.infer<typeof achievement>;

/** 驗證成就條件、名稱、變數及可購買特權。 */
export default z.strictObject({
  $schema: z.literal('./achievement-catalog.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    ACHIEVEMENT_CATEGORIES: z.array(category).readonly(),
    ACHIEVEMENT_DEFINITIONS: z.array(achievement).readonly(),
    ACHIEVEMENT_PERKS: z.array(perk).readonly(),
  }).readonly(),
});
