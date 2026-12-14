import { z } from 'zod';
import { MonsterTier } from './monster.constants';

/** 驗證遠程攻擊資料。原作缺少音檔時，可明確指定替代聲與播放階段。 */
const rangedAttack = z.strictObject({
  range: z.number().nonnegative(),
  cd: z.number().positive(),
  warn: z.number().nonnegative(),
  windup: z.number().nonnegative(),
  radius: z.number().nonnegative(),
  fx: z.string().min(1),
  arrow: z.number().positive().optional(),
  substituteAudio: z.strictObject({
    sound: z.string().min(1),
    phase: z.enum(['windup', 'release']),
    hitSound: z.string().min(1).optional(),
  }).readonly().optional(),
}).readonly();

const nameKey = z.string().regex(/^monster\.[a-zA-Z0-9]+\.name$/);

/** 驗證各怪物目錄共用的戰鬥欄位與語言 key。 */
export const monsterDefinitionSchema = z.strictObject({
  id: z.string().min(1),
  name: nameKey,
  announcementNameKey: z.string().regex(/^monster\.[a-zA-Z0-9]+\.announcementName$/).optional(),
  level: z.number().nonnegative(),
  hp: z.number().positive(),
  speed: z.number().nonnegative(),
  damage: z.number().nonnegative(),
  exp: z.number().nonnegative(),
  radius: z.number().nonnegative(),
  tier: z.enum(MonsterTier),
  lootRolls: z.number().int().nonnegative().optional(),
  scale: z.number().positive().optional(),
  phaseSprite: z.string().min(1).optional(),
  sprite: z.string().min(1).optional(),
  group: z.string().min(1).optional(),
  aura: z.number().int().nonnegative().optional(),
  tint: z.number().int().nonnegative().optional(),
  ranged: rangedAttack.optional(),
  undead: z.literal(true).optional(),
  bossMelee: z.strictObject({
    reach: z.number().positive(), intervalMs: z.number().positive(), multiplier: z.number().positive(),
    impact: z.number().min(0).max(1), animationMs: z.number().positive(),
  }).readonly().optional(),
  attackSound: z.string().min(1).optional(),
  hurtSound: z.string().min(1).optional(),
  deathSound: z.string().min(1).optional(),
  flee: z.strictObject({
    at: z.number().min(0).max(1),
    line: z.string().regex(/^monster\.[a-zA-Z0-9]+\.fleeLine$/),
  }).readonly().optional(),
}).readonly();

/** 同一目錄的怪物 ID 必須唯一。陣列順序供波次與顯示沿用。 */
export const monsterCatalogSchema = z.array(monsterDefinitionSchema).min(1)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length, '怪物 ID 在同一目錄只能出現一次。')
  .readonly();

/** 怪物目錄的唯讀戰鬥資料。顯示名稱、公告名稱及逃跑台詞由語系檔解析。 */
export type MonsterDef = z.infer<typeof monsterDefinitionSchema>;

/** 遠程攻擊的距離、時間與投射物設定。替代音效只用於有明確設定的怪物。 */
export type RangedAttack = z.infer<typeof rangedAttack>;

/** 原生怪物目錄與以怪物 ID 索引的死亡音效。 */
export default z.strictObject({
  $schema: z.literal('./monsters.schema.json'),
  $source: z.string().min(1),
  monsters: monsterCatalogSchema,
  deathSounds: z.record(z.string().min(1), z.string().min(1)).readonly(),
});
