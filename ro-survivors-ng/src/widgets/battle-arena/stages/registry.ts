import { SunkenStoryController } from '../model/story/story-controller';
import { prtCastleStage } from './prt_castle';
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
export const stageRegistry = createStageRegistry([prtCastleStage]);

const sunkenStory: NonNullable<StageModule['story']> = {
  mapId: 'sunken',
  create: (map, walkable) => new SunkenStoryController(map, walkable),
};

/** 查詢關卡的劇情地圖與建構方式，保留沉船原有入口供 A8 遷移。 */
export function resolveStageStory(stageId: string): StageModule['story'] {
  return stageRegistry.resolve(stageId)?.story ?? (stageId === 'sunken_story' ? sunkenStory : undefined);
}
