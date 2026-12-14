import nativeCatalog from './data/stages.data.json';
import expandedCatalog from './data/expanded-stages.data.json';
import nativeEncounters from './data/stage-encounters.data.json';
import expandedEncounters from './data/expanded-encounters.data.json';
import type { SpecialStageDefinition, StageDefinition } from './stages.schema';
import type { StageEncounterDetails } from './stage-encounters.schema';

/** 依選關順序讀取資料。主線及特殊模式維持不同的查找入口。 */
export const STAGES = nativeCatalog.stages as readonly StageDefinition[];
export const SPECIAL_STAGES = nativeCatalog.specials as unknown as Readonly<Record<string, SpecialStageDefinition>>;
/** 燈籠節的建議角色等級，只供畫面顯示。 */
export const FESTIVAL_RECOMMENDED_LEVEL = 40;
// 建置時驗證 JSON 所含的座標 tuple 與擴充旗標。
export const EXPANDED_STAGES = expandedCatalog.stages as unknown as readonly StageDefinition[];

/** 替代 MVP 擊殺與金字塔裝備來源對照。 */
export const MVP_SUBSTITUTES: Readonly<Record<string, readonly string[]>> = nativeCatalog.mvpSubstitutes;
export const PYRAMID_GEAR_SOURCES: Readonly<Partial<Record<string, string>>> = nativeCatalog.pyramidGearSources;

/** 已看過關卡解鎖動畫的儲存鍵前綴。 */
export const STAGES_SEEN_KEY_PREFIX = 'ro-survivors.stages-seen.v1.';

const encounters = nativeEncounters.encounters as Readonly<Partial<Record<string, StageEncounterDetails>>>;

/** 原生金字塔只沿用原作裝備來源。卡片欄位維持各怪物自己的資料。 */
export const STAGE_ENCOUNTERS: typeof encounters = {
  ...encounters,
  ...Object.fromEntries(Object.entries(PYRAMID_GEAR_SOURCES).map(([id, source]) => [
    id, { gear: (source && encounters[source]?.gear) || [] },
  ])),
};

/** 擴充模式額外顯示的遭遇資料與節慶球的卡片來源。 */
export const EXPANDED_STAGE_ENCOUNTERS: typeof encounters = expandedEncounters.encounters;

/** 擴充遭遇新增的裝備識別碼與原作掉落率。 */
export const EXPANSION_GEAR_DROPS: Readonly<Partial<Record<string, readonly { readonly id: number; readonly rate: number }[]>>> =
  expandedEncounters.gearDrops;

/** 擴充遭遇借用的原生裝備來源，僅影響裝備掉落。 */
export const EXPANSION_GEAR_SOURCES: Readonly<Partial<Record<string, string>>> = expandedEncounters.gearSources;

export const FESTIVAL_FRAGMENT_RECIPES = nativeEncounters.festivalRecipes;

/** 從新版波次推導魔物清單，預覽與實戰共用同一組來源。既有單局保留原始關卡。 */
export function currentHuntStage(stage: StageDefinition): StageDefinition {
  const encounter = stage.huntEncounter;
  if (!encounter) return stage;
  const monsters = [...new Set(encounter.waves.flatMap(wave => wave.pool))];
  return { ...stage, ...encounter, monsters, nativeWaves: encounter.waves };
}
