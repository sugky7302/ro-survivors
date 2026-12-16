import { biolabStoryStage } from './biolab';
import { glastHeimStage } from './glast_heim';
import { prtCastleStage } from './prt_castle';
import type { StoryStage } from './rules';
import { sunkenStage } from './sunken';

/** 註冊表只需要識別關卡。各掛鉤可有專屬的 host 型別。 */
type StageIdentity = Pick<StoryStage, 'id' | 'aliases'>;

/** 依關卡 ID 查表。若沒有模組，呼叫端採共用行為。 */
export interface StageRegistry<Module extends StageIdentity = StoryStage> {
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

/** 完整關卡註冊表沿用此清單檢查跨關卡的別名衝突。 */
export const storyStages: readonly StoryStage[] = [prtCastleStage, sunkenStage, glastHeimStage, biolabStoryStage];

/** 僅註冊遊戲規則。控制器由各場次獨立建立。 */
export const storyStageRegistry = createStageRegistry(storyStages);

/** 查詢指定入口的劇情能力。同一模組的一般出征仍採原本的生成流程。 */
export function resolveStageStory(stageId: string): StoryStage['story'] | undefined {
  const module = storyStageRegistry.resolve(stageId);
  if (!module || (module.story.entryId ?? module.id) !== stageId) return undefined;
  return module.story;
}
