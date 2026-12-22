import { z } from 'zod';

const stageId = z.enum([
  'prontera', 'sewer', 'sunken', 'sunken_story', 'byalan', 'payon', 'payon_cave', 'louyang', 'snow_festival',
  'geffen', 'goblin_camp', 'goblin_throne', 'prt_castle', 'mvp_arena', 'pyramid', 'maze',
  'orc_village', 'toy_factory', 'deep_tide_rift', 'ant_nest', 'glast_heim', 'geffen_dungeon', 'glast_rescue', 'clock_tower', 'biolab_b1', 'gl_knt01', 'gl_prison1',
]);
const stage = z.strictObject({ id: stageId, story: z.literal(true).optional() }).readonly();

/** v1 快照可識別的關卡，包含舊版劇情紀錄。 */
export type RunStageId = z.infer<typeof stageId>;

/** v1 快照環境的關卡相容資訊。含劇情旗標的場次只供匯入使用。 */
export type RunSnapshotStage = z.infer<typeof stage>;

/** 驗證 v1 快照維護的關卡清單。 */
export default z.strictObject({
  $schema: z.literal('./snapshot-stages.schema.json'),
  $source: z.string().min(1),
  stages: z.array(stage).refine(
    (entries) => entries.length === stageId.options.length && new Set(entries.map(({ id }) => id)).size === entries.length,
    '每個 v1 支援的關卡必須登錄一次。',
  ).readonly(),
});
