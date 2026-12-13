import { z } from 'zod';
import { ForgeSkillEffectKind } from './forge-skill-effect';
import { GearSlotKind } from '../items/item-identifiers';

/** 首批可辨識的符文 ID。 */
const runeId = z.literal([
  'poringGel', 'lunaticFur', 'thiefBugShell', 'sporeDust', 'orcFang', 'archerFeather', 'ghostCloth',
  'flameHeart', 'mysticFrozen', 'roughWind', 'greatNature', 'sacredWater', 'starCrumb', 'baphometHorn',
]);

/** 技能修飾額外檢查範圍資格時，仍使用共同的技能預算。 */
const skillEffect = z.strictObject({
  stat: z.enum(ForgeSkillEffectKind),
  value: z.number().positive(),
  skill: z.string().min(1).optional(),
  tags: z.array(z.string().min(1)).readonly().optional(),
  requiresRadius: z.literal(true).optional(),
}).readonly();

/** 非技能百分比皆以比例表示。 */
const runeEffects = z.strictObject({
  hp: z.number().positive().optional(),
  armor: z.number().positive().optional(),
  speed: z.number().positive().optional(),
  pickup: z.number().positive().optional(),
  skills: z.array(skillEffect).readonly().optional(),
}).readonly();

/** 單枚符文的來源、合成費用及效果。 */
const rune = z.strictObject({
  nameKey: z.string().regex(/^equipment\.rune\.names\.[A-Za-z]+$/),
  effectKey: z.string().regex(/^equipment\.rune\.effects\.[A-Za-z]+$/),
  stage: z.string().regex(/^[a-z_]+$/),
  fragments: z.number().int().positive(),
  zeny: z.number().int().positive(),
  effects: runeEffects,
}).readonly();

/** 配方須有獨立 ID、完整孔序與可穿戴部位。 */
const runeWord = z.strictObject({
  id: z.string().regex(/^[a-z][A-Za-z]+$/),
  nameKey: z.string().regex(/^equipment\.rune\.words\.[A-Za-z]+\.name$/),
  effectKey: z.string().regex(/^equipment\.rune\.words\.[A-Za-z]+\.effect$/),
  quality: z.literal([3, 4, 5]),
  slots: z.array(z.enum(GearSlotKind)).min(1).readonly(),
  runes: z.array(runeId).min(2).max(4).readonly(),
  effects: runeEffects,
  assignsSkill: z.literal(true).optional(),
}).readonly();

/** 在建置或測試驗證版本與內容，執行期直接查讀資料。 */
const runeCatalog = z.strictObject({
  $schema: z.literal('./runes.schema.json'),
  $source: z.string().min(1),
  RUNES: z.record(runeId, rune).readonly(),
  RUNE_WORDS: z.array(runeWord).length(10).readonly(),
}).refine(({ RUNE_WORDS }) => new Set(RUNE_WORDS.map(({ id }) => id)).size === RUNE_WORDS.length,
  '符文之語的 ID 不可重複。');

export default runeCatalog;

/** 用於倉庫、掉落及孔位中的符文識別碼。 */
export type RuneId = z.infer<typeof runeId>;

/** 供戰鬥與預覽共用的符文效果。 */
export type RuneEffects = z.infer<typeof runeEffects>;

/** 已驗證配方的欄位及孔序。 */
export type RuneWord = z.infer<typeof runeWord>;

/** 已驗證符文資料的公開形狀。 */
export type RuneCatalog = z.infer<typeof runeCatalog>;
