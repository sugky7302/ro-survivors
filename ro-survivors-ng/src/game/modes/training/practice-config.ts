import type { Character } from '../../characters/character.types';
import { computeLoadoutStats } from '../../characters/stats/battle-stat-projection';
import { mvpBranch } from '../../combat/boss-multipliers';
import type { WornCosmetics } from '../../cosmetics/cosmetics.types';
import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import type { AccountStash } from '../../inventory/account-stash';
import type { PetCollection } from '../../pets/pet.types';
import type { BattleInitConfig } from '../../runtime/battle-init';
import { cloneRunData } from '../../saves/clone-run-data';
import { RunMode } from '../../saves/run-session/checkpoint';
import { hasCounterKick } from '../../skills/job-skill-pool.catalog';

/** 訓練場的角色複本。僅有本局資料，不含帳號或快照寫入介面。 */
export interface PracticeConfig {
  readonly mode: typeof RunMode.Training;
  readonly stageId: 'prontera';
  readonly mapId: 'prt_fild08';
  readonly spawnArea: 'flat-walkable';
  readonly dummyRespawn: 'next-step-same-slot';
  readonly character: Character;
  readonly stash: AccountStash;
  readonly pets: PetCollection;
  readonly cosmetics: WornCosmetics;
  readonly expandedContent: boolean;
}

/** 複製配裝及戰鬥設定。只保留這名角色穿戴的裝備實體。 */
export function clonePracticeConfig(
  character: Character,
  stash: AccountStash,
  pets: PetCollection,
  cosmetics: WornCosmetics,
  expandedContent: boolean,
): PracticeConfig {
  const equippedIds = new Set(Object.values(character.equipped));
  return cloneRunData<PracticeConfig>({
    mode: RunMode.Training,
    stageId: 'prontera', mapId: 'prt_fild08', spawnArea: 'flat-walkable', dummyRespawn: 'next-step-same-slot',
    character, stash: { ...stash, inventory: stash.inventory.filter(({ uid }) => equippedIds.has(uid)) },
    pets, cosmetics, expandedContent,
  });
}

/** 只讀取複本上的裝備、寵物與內容設定。訓練開局不沿用正式單局的臨時加成。 */
export function practiceStats({ character, stash, pets, expandedContent }: PracticeConfig) {
  return computeLoadoutStats({ character, stash, pets, expandedContent }).stats;
}

/** 從訓練複本開新局，沿用正式戰鬥的配裝規則與預設難度。 */
export function practiceBattleConfig(practice: PracticeConfig): BattleInitConfig {
  const { character, stash, pets, cosmetics, expandedContent, stageId } = practice;
  return {
    character, stash, pets, wornCosmetics: cosmetics, expandedContent, stageId,
    difficulty: DEFAULT_DIFFICULTY, standaloneBalanceRules: true, expansionGearRules: true,
    mvpBranch: mvpBranch(character.promotion ?? character.job, character.talents),
    training: true, talentGrowthRules: true, mvpSkillRules: true,
    starSkillRules: (character.promotion ?? character.job) === 'star_gladiator',
    dodgeCounterRules: hasCounterKick(character.job), phasedSkills: true, bossPhaseRules: 1,
  };
}
