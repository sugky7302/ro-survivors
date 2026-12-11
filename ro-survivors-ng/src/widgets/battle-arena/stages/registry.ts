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

/** 預設關卡註冊表。關卡遷移前仍由原有入口驅動。 */
export const stageRegistry = createStageRegistry<StageModule>([]);
