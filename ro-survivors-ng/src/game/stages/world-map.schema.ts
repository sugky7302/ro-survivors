import { z } from 'zod';
import { BASE_LEVEL_CAP, JOB_LEVEL_CAP } from '../characters/character-growth.rules';
import { JOBS } from '../jobs/jobs.catalog';
import { EXPANDED_STAGES, SPECIAL_STAGES, STAGES } from './stages.catalog';
import { JobMilestone, WorldEntryMode } from './world-map.constants';
import type { SpecialStageDefinition, StageDefinition } from './stages.schema';

const id = z.string().regex(/^[a-z][a-z0-9_]*$/);
const axis = z.number().min(0).max(1);
// 成長公式也含預留的等級上限。只有已開放的職業能提供正式入口的資格。
const playableJobCap = Math.max(...JOBS.map(job => JOB_LEVEL_CAP[job.rank]));
const entry = z.strictObject({
  entryId: id,
  stageId: id,
  floorId: id,
  mode: z.enum(WorldEntryMode),
  aliases: z.array(id).min(1).readonly().optional(),
  baseLevelMin: z.int().min(1).max(BASE_LEVEL_CAP).optional(),
  anyMilestone: z.array(z.enum(JobMilestone)).min(1).readonly().optional(),
}).readonly();
const location = z.strictObject({
  worldId: id,
  regionId: id,
  locationId: id,
  position: z.tuple([axis, axis]).readonly(),
  entries: z.array(entry).min(1).readonly(),
}).readonly();

/** 以地點為單位保存底圖座標及子入口，允許多個入口指向同一樓層。 */
export type WorldLocation = z.infer<typeof location>;

/** 將戰鬥關卡連到地圖。額外資格只收緊該入口，不覆寫原關卡的條件。 */
export type WorldEntryDefinition = z.infer<typeof entry>;

export default z.strictObject({
  $schema: z.literal('./world-map.schema.json'),
  $source: z.string().min(1),
  locations: z.array(location).min(1).readonly(),
}).superRefine(({ locations }, context) => {
  for (const message of worldMapIssues(locations, [...STAGES, ...EXPANDED_STAGES], SPECIAL_STAGES)) {
    context.addIssue({ code: 'custom', message });
  }
});

/** 建置時核對入口與關卡的關係。前置關卡必須在相同的擴充設定下可達。 */
export function worldMapIssues(
  locations: readonly WorldLocation[],
  stages: readonly StageDefinition[],
  specials: Readonly<Record<string, SpecialStageDefinition>>,
): string[] {
  const issues: string[] = [];
  const catalog = new Map(stages.map(stage => [stage.id, stage]));
  const expected = new Map<string, WorldEntryMode>();
  const dependencies = new Map<string, string[]>();
  const seenLocations = new Set<string>();
  const seenEntries = new Set<string>();
  const routes = new Set<string>();

  for (const stage of stages) {
    const { id, prerequisiteStageId: previous, story } = stage;
    if (expected.has(id) || Object.hasOwn(specials, id)) issues.push(`重複關卡 ${id}`);
    expected.set(id, stage.storyOnly ? WorldEntryMode.Story
      : stage.season ? WorldEntryMode.Festival : WorldEntryMode.Hunt);
    const required = previous ? [previous] : [];
    dependencies.set(id, required);
    if (stage.requirePrerequisiteClear && !previous) issues.push(`${id} 缺少通關目標`);
    if (previous) {
      const target = catalog.get(previous);
      if (!target || (!stage.expanded && target.expanded)) issues.push(`${id} 無法到達前置關卡 ${previous}`);
    }
    if (story) {
      if (!Object.hasOwn(specials, story) || expected.has(story)) issues.push(`${id} 的劇情入口無效或重複 ${story}`);
      expected.set(story, WorldEntryMode.Story);
      // 劇情沿用父關卡的前置資格，但不要求先完成父關卡的狩獵。
      dependencies.set(story, [...required]);
      required.push(story);
    }
    if (stage.storyOnly && stage.requiresPromotion) issues.push(`${id} 轉職後關閉，不能要求先轉職`);
    if ((stage.jobLvMin ?? 0) > playableJobCap) issues.push(`${id} 超出 Job 上限`);
  }
  for (const id of Object.keys(specials)) {
    if (id === 'endless') expected.set(id, WorldEntryMode.Tower);
    else if (id === 'mvp_arena' || id === 'ant_nest') expected.set(id, WorldEntryMode.Arena);
    else if (!expected.has(id)) issues.push(`未分類的特殊入口 ${id}`);
  }

  for (const location of locations) {
    if (seenLocations.has(location.locationId)) issues.push(`重複地點 ${location.locationId}`);
    seenLocations.add(location.locationId);
    for (const { entryId, stageId, mode, anyMilestone, aliases = [] } of location.entries) {
      if (anyMilestone && (!anyMilestone.includes(JobMilestone.Second) || catalog.get(stageId)?.storyOnly)) {
        issues.push(`${entryId} 沒有目前可取得的職業資格`);
      }
      if (seenEntries.has(entryId)) issues.push(`重複入口 ${entryId}`);
      seenEntries.add(entryId);
      if (!(catalog.get(stageId) ?? specials[stageId])?.map) issues.push(`${stageId} 缺少戰場`);
      if (expected.get(stageId) !== mode) issues.push(`${entryId} 關卡或模式錯誤 ${stageId}`);
      for (const route of [stageId, ...aliases]) {
        if (routes.has(route)) issues.push(`重複關卡或別名 ${route}`);
        routes.add(route);
      }
      expected.delete(stageId);
    }
  }
  for (const id of expected.keys()) issues.push(`未配置世界入口 ${id}`);

  const visiting = new Set<string>();
  const visited = new Set<string>();
  /** 沿前置與劇情依賴尋找循環。已走完的分支不必重查。 */
  function visit(id: string): void {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      issues.push(`關卡前置循環 ${id}`);
      return;
    }
    visiting.add(id);
    for (const target of dependencies.get(id) ?? []) visit(target);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of dependencies.keys()) visit(id);
  return issues;
}
