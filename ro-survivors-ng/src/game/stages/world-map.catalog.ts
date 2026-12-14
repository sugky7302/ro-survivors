import source from './data/world-map.data.json';
import { currentHuntStage, EXPANDED_STAGES, SPECIAL_STAGES, STAGES } from './stages.catalog';
import type { StageDefinition } from './stages.schema';
import type { WorldEntryDefinition, WorldLocation } from './world-map.schema';

/** 已連結的地圖入口。劇情可借用父關卡的資格，但保留自己的戰場與存檔 ID。 */
export interface WorldEntry extends WorldEntryDefinition, Omit<WorldLocation, 'entries'> {
  readonly mapId: string;
  readonly gate?: StageDefinition;
  readonly prerequisite?: StageDefinition;
}

const locations = source.locations as unknown as readonly WorldLocation[];
const stages = [...STAGES, ...EXPANDED_STAGES].map(currentHuntStage);
const byStage = new Map(stages.map(stage => [stage.id, stage]));
const parents = new Map(stages.filter(stage => stage.story).map(stage => [stage.story, stage]));
const entries: readonly WorldEntry[] = locations.flatMap(({ entries, ...place }) =>
  entries.map(entry => {
    const stage = byStage.get(entry.stageId);
    const parent = stage ?? parents.get(entry.stageId);
    // 救援與狩獵同場景。劇情只驗本人戰績與職業等級，不繼承狩獵裝備門檻。
    const gate = entry.stageId === 'glast_rescue' && parent
      ? { ...parent, gsMin: 0, jobLvMin: 50, prerequisiteStageId: 'maze' } : parent;
    const mapId = (stage ?? SPECIAL_STAGES[entry.stageId])?.map;
    if (!mapId) throw new Error(`世界入口缺少戰場 ${entry.entryId}`);
    return {
      ...place, ...entry, gate, mapId,
      prerequisite: gate?.prerequisiteStageId ? byStage.get(gate.prerequisiteStageId) : undefined,
    };
  }));
const standard = entries.filter(entry => !entry.gate?.expanded);
const byEntry = new Map(entries.map(entry => [entry.entryId, entry]));
const routes = new Map(entries.map(entry => [entry.stageId, entry]));
const aliases = new Map(entries.flatMap(entry => (entry.aliases ?? []).map(id => [id, entry.stageId] as const)));

/** 列出目前可顯示的入口，包含尚未達標的地點。停用擴充時不顯示擴充區域。 */
export function listWorldEntries(expandedContent = false): readonly WorldEntry[] {
  return expandedContent ? entries : standard;
}

/** 以穩定的地圖入口 ID 查詢，避免共用場景或樓層造成誤選。 */
export function getWorldEntry(entryId: string, expandedContent = false): WorldEntry | undefined {
  const entry = byEntry.get(entryId);
  return expandedContent || !entry?.gate?.expanded ? entry : undefined;
}

/** 正式路由只接受本版關卡 ID。舊名稱必須在匯入資料時先轉換。 */
export function getWorldEntryForStage(stageId: string, expandedContent = false): WorldEntry | undefined {
  const entry = routes.get(stageId);
  return expandedContent || !entry?.gate?.expanded ? entry : undefined;
}

/** 對照上游名稱與本版存檔 ID。轉換本身不授予入場資格。 */
export function canonicalWorldStageId(id: string): string | undefined {
  return routes.has(id) ? id : aliases.get(id);
}
