import { buildHunt, prepareHunt } from './hunt';
import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import { hasEquippedForgeChoice } from '../../equipment/forge.rules';
import type { BattleInitConfig } from '../../runtime/battle-init';
import { getWorldEntryForStage } from '../../stages/world-map.catalog';
import { WorldEntryMode } from '../../stages/world-map.constants';
import { evaluateWorldEntry, unlockedTowerFloor } from '../../stages/world-map.rules';
import { createTowerProgress, readTowerProgress } from '../endless-tower/progress.rules';

/** 宿主從帳號讀取的入場資料。裝備分數必須使用同一份角色與倉庫。 */
export interface ExpeditionEntry extends Pick<BattleInitConfig,
  'character' | 'stash' | 'stageId' | 'difficulty' | 'pets' | 'wornCosmetics' | 'useIncense' | 'towerStartFloor'> {
  readonly achievements?: BattleInitConfig['achievementProgress'];
  readonly expandedContent: boolean;
  readonly resuming: boolean;
  readonly gearScore: number;
  /** 只供隔離的職業試玩路由沿用固定強度，不由存檔決定。 */
  readonly talentTrial?: boolean;
  /** 房間試玩以第一關結算銜接洞穴，使用獨立分頁帳號。 */
  readonly roomTrial?: true;
}

/** 核對遠征、故事與塔樓的入場資格。待選鍛造、無效地圖或條件不足時拒絕入場。 */
export function prepareExpedition(input: ExpeditionEntry): BattleInitConfig | null {
  const { character, stash, stageId, difficulty, useIncense, towerStartFloor, resuming, expandedContent, gearScore } = input;
  if (hasEquippedForgeChoice(stash.inventory, character.equipped)) return null;
  const entry = getWorldEntryForStage(stageId, expandedContent);
  if (!entry) return null;
  const story = entry.mode === WorldEntryMode.Story;
  const endless = entry.mode === WorldEntryMode.Tower;
  const progress = { ...character, gearScore };
  // 續玩沿用開局資格。深潮裂口仍須符合原有的轉職及通關條件。
  const trial = input.roomTrial && (stageId === 'prontera' || stageId === 'payon_cave');
  if (!trial && (!resuming || stageId === 'glast_rescue' || entry.gate?.requiresPromotion) && !evaluateWorldEntry(progress, entry).canEnter) {
    return null;
  }

  // 巢穴練習沿用正式角色經驗，但不開啟狩獵加成或消耗薰香。
  if (stageId === 'ant_nest') {
    return {
      character, stash, stageId, isStory: false, expandedContent, pets: input.pets, wornCosmetics: input.wornCosmetics,
      difficulty: { ...DEFAULT_DIFFICULTY, bank: difficulty.bank, pace: difficulty.pace },
      bossPhaseRules: 1, standaloneBalanceRules: true, combatBalanceRules: true, expansionGearRules: true,
    };
  }
  const newHunt = !resuming && entry.mode === WorldEntryMode.Hunt;
  const createHunt = input.talentTrial && stageId === 'byalan' ? buildHunt : prepareHunt;
  const hunt = newHunt ? createHunt(entry, difficulty) : null;
  if (newHunt && !hunt) return null;

  let towerMaxFloor: number | undefined;
  let resolvedTowerFloor: number | undefined;
  let towerProgress: ReturnType<typeof createTowerProgress> | undefined;
  if (endless) {
    const maxFloor = unlockedTowerFloor(progress);
    if (maxFloor <= 0) return null;
    towerProgress = readTowerProgress(character['endless']) ?? createTowerProgress();
    towerMaxFloor = maxFloor;
    const requested = towerStartFloor ?? towerProgress.reached;
    resolvedTowerFloor = Math.max(1, Math.min(maxFloor, Math.trunc(requested)));
  }

  return {
    ...(trial && { roomTrial: true as const }),
    ...(hunt && { hunt, bossPhaseRules: 1 as const, fieldDiscoveryRules: 1 as const }),
    achievementProgress: input.achievements,
    character, stash, stageId,
    difficulty: story || endless ? DEFAULT_DIFFICULTY : difficulty,
    isStory: story, useIncense: story ? false : useIncense, expandedContent, standaloneBalanceRules: true, combatBalanceRules: true, dynamicLevelRules: false, monsterLevelRules: true,
    expansionGearRules: true,
    pets: input.pets,
    wornCosmetics: input.wornCosmetics,
    ...(endless ? { towerStartFloor: resolvedTowerFloor, towerMaxFloor, towerProgress, towerFloorsMode: towerStartFloor !== undefined } : {}),
  };
}
