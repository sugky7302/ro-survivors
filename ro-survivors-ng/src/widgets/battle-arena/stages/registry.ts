import { festivalActivity, festivalRareHooks, type FestivalActivity } from './festival';
import { deepTideRiftStage } from './deep_tide_rift';
import { prtCastleStage } from './prt_castle';
import { sewerStage } from './sewer';
import { sunkenStage } from './sunken';
import { toyFactoryStage } from './toy_factory';
import { byalanStage } from './byalan';
import { payonStage } from './payon';
import { payonCaveStage } from './payon_cave';
import { geffenStage } from './geffen';
import { mazeStage } from './maze';
import { orcVillageStage } from './orc_village';
import { goblinCampStage } from './goblin_camp';
import { goblinThroneStage } from './goblin_throne';
import { pyramidStage } from './pyramid';
import { louyangStage } from './louyang';
import type { StageModule } from './stage-module';

/** 註冊表只需要識別關卡。各掛鉤可有專屬的 host 型別。 */
type StageIdentity = Pick<StageModule, 'id' | 'aliases'>;

/** 依關卡 ID 查表。若沒有模組，呼叫端採共用行為。 */
export interface StageRegistry<Module extends StageIdentity = StageModule> {
  /** 回傳對應模組。呼叫端繼續以原始關卡 ID 保存進度。 */
  resolve(stageId: string): Module | undefined;
}

/** 為一組同步載入的模組建立查表。重複 ID 或別名代表設定錯誤。 */
export function createStageRegistry<Module extends StageIdentity>(modules: readonly Module[]): StageRegistry<Module> {
  const byId = new Map<string, Module>();
  for (const module of modules) {
    for (const id of [module.id, ...(module.aliases ?? [])]) {
      if (byId.has(id)) throw new Error(`戰場關卡 ID 或別名重複：${id}`);
      byId.set(id, module);
    }
  }
  return { resolve: (stageId) => byId.get(stageId) };
}

/** 已遷移關卡依照正式 ID 登錄。其他關卡沿用共用流程。 */
export const stageRegistry = createStageRegistry<StageModule>([
  prtCastleStage,
  sunkenStage,
  sewerStage,
  deepTideRiftStage,
  toyFactoryStage,
  byalanStage,
  payonStage,
  payonCaveStage,
  geffenStage,
  mazeStage,
  orcVillageStage,
  goblinCampStage,
  goblinThroneStage,
  pyramidStage,
  louyangStage,
]);

/** 查詢指定入口的劇情能力。同一模組的一般出征仍採原本的生成流程。 */
export function resolveStageStory(stageId: string): StageModule['story'] {
  const module = stageRegistry.resolve(stageId);
  if (!module?.story || (module.story.entryId ?? module.id) !== stageId) return undefined;
  return module.story;
}

/** 場地可以掛接同一節慶首領執行器，並獨立開啟稀有首領儀式。 */
const festivalStages = createStageRegistry<StageIdentity & { readonly activity: FestivalActivity }>([
  { id: 'louyang', activity: { ...festivalActivity, rare: festivalRareHooks } },
  { id: 'mvp_arena', activity: festivalActivity },
  { id: 'endless', activity: festivalActivity },
]);

/** 查詢場地的節慶掛接。查無場地時，首領仍可透過招式本身執行節慶原子。 */
export function resolveFestivalActivity(stageId: string | undefined): FestivalActivity | undefined {
  return stageId === undefined ? undefined : festivalStages.resolve(stageId)?.activity;
}
