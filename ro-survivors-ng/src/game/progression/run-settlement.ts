import { MAYA_WORLD_LOOT } from '../loot/maya-world-loot';
import { meetsRescueRequirements } from '../characters/advancement';
import { REGION_ACHIEVEMENTS } from '../achievements/region-achievements';
import {
  measureAchievement, normalizeAchievements, settleAchievementRun, SHADOW_DYE, unlockAchievementDye, type AchievementProgress,
} from '../achievements';
import { migrateStandalonePromotion, normalizeCharacter, settleCharacterRun, type CharacterV1 } from '../characters';
import {
  grantCosmetics, nextTowerCosmetic, nextTowerDyeReward, unlockKillCosmetics, unlockLootCosmetics,
  type CosmeticCollection,
} from '../cosmetics';
import { getCardSlotCount } from '../equipment/equipment.rules';
import { isGearInstance, recordSettledRun, type AccountStash, type GearInstance } from '../inventory/account-stash';
import { zenyToKafra } from '../inventory/zeny-to-kafra';
import {
  bestClearedTowerFloor, createTowerProgress, readTowerProgress, recordTowerRunProgress,
} from '../modes/endless-tower/progress.rules';
import { settlePetRun, type PetCollection } from '../pets';
import { getSpecialStageById, getStageById } from '../stages/stage.rules';
import { grantWeeklyForgeDust } from './forge-dust-rewards';
import { grantMs008Prize } from './ms008-prize';
import { PROMOTION_TRIAL_MATERIAL } from './promotion-trial.catalog';
import { promotionTrialGear } from './promotion-trial.rules';
import type { RunRewards } from './run-rewards';
import { grantField } from '../loot/field-rewards';
import { snowGifts, SNOW_GIFTS } from '../modes/festival/festival.rules';
import { FESTIVAL_FRAGMENT_IDS } from '../inventory/inventory-options.catalog';
import { RunMode } from '../saves/run-session/checkpoint';
import { canSkipStory } from '../stages/selection/story-skip.rules';
import { reconcileSoulLinkerWeapon } from '../equipment/loadouts/job-equipment';
import { storyPayout } from './story-rewards';

/** 由宿主讀取同一份帳號進度並提供結算時間和裝備識別碼來源。 */
export interface RunSettlementInput {
  readonly mode: RunMode;
  readonly characterId: string;
  readonly rewards: RunRewards;
  readonly roster: readonly CharacterV1[];
  readonly stash: AccountStash;
  readonly pets: PetCollection;
  readonly achievements?: Partial<AchievementProgress>;
  readonly cosmetics: CosmeticCollection;
  readonly settledIds: ReadonlySet<string>;
  readonly now: number;
  /** 每件新裝備須使用獨立識別碼，重複結算不會呼叫。 */
  readonly makeUid: () => string;
}

/** 需一起寫入的進度。省略的欄位保留既有儲存值。 */
export interface RunSettlement {
  readonly roster: readonly CharacterV1[];
  readonly stash: AccountStash;
  readonly pets?: PetCollection;
  readonly achievements?: AchievementProgress;
  readonly cosmetics?: CosmeticCollection;
  readonly convertedKafra: number;
}

/** 計算本局獎勵。只接受有效角色的正式局，拒絕作弊及重複結算。宿主寫入成功後才能登記識別碼。 */
export function planRunSettlement(input: RunSettlementInput): RunSettlement | undefined {
  const { characterId, rewards, roster, stash, now, makeUid, cosmetics } = input;
  if (input.mode !== RunMode.Expedition || rewards.cheated || (rewards.settleId && (
    input.settledIds.has(rewards.settleId) || stash.settledRunIds?.includes(rewards.settleId)
  ))) return;
  const savedCharacter = roster.find(({ id }) => id === characterId);
  if (!savedCharacter) return;

  const stage = rewards.stage;
  if (stage === 'ant_nest') {
    // 只採用經驗結果。即使載入的結算含有掉落、劇情或首領紀錄，也不能改動永久進度。
    const progress = settleCharacterRun(normalizeCharacter(savedCharacter), {
      ...rewards, stage: undefined, stageFinalBoss: undefined, countMvps: false,
    });
    const { level, exp, jobLevel, jobExp } = progress;
    // 擊倒蟻后才發獎，且最多一件蟻后專屬裝備。其餘掉落一律忽略。
    const prize = rewards.win && !rewards.skipped
      ? rewards.gear.flatMap(entry => {
          const item = gearFromRun(entry);
          return item && MAYA_WORLD_LOOT.some(({ id }) => id === item.itemId) ? [{ ...item, uid: makeUid(), isNew: true }] : [];
        }).slice(0, 1)
      : [];
    return {
      roster: roster.map(entry => entry.id === characterId ? { ...entry, level, exp, jobLevel, jobExp } : entry),
      stash: prize.length ? { ...stash, inventory: [...stash.inventory, ...prize] } : stash, convertedKafra: 0,
    };
  }
  const regularStage = stage ? getStageById(stage, true) : undefined;
  const stageFinalBoss = regularStage?.mvp?.id ?? (stage ? getSpecialStageById(stage)?.mvp?.id : undefined);
  const previousCharacter = normalizeCharacter(savedCharacter);
  const story = rewards.completedStory === 'glast_rescue' && (
    stage !== 'glast_rescue' || !rewards.win || !meetsRescueRequirements(previousCharacter) ||
    (rewards.skipped ? !canSkipStory(roster, characterId, stage) : !rewards.mvps?.includes('dark_lord')))
    ? undefined : rewards.completedStory;
  const payout = story ? storyPayout(previousCharacter, story, rewards.storyChoice ?? {}) : undefined;
  const trial = rewards.win ? payout?.trial : undefined;
  const promoted = payout?.promotion
    ? migrateStandalonePromotion({ ...previousCharacter, promotion: payout.promotion })
    : previousCharacter;
  const character = settleCharacterRun(promoted, {
    ...rewards, stageFinalBoss, countMvps: stage !== 'glast_rescue' && stage !== 'sunken_story' && stage !== 'mvp_arena',
    // 原作 Pc 在城堡首次轉職的結算把本場職業經驗設為 0。
    jobExp: promoted.job === previousCharacter.job ? rewards.jobExp : 0,
  });
  const nextTower = rewards.endless
    ? recordTowerRunProgress(
        readTowerProgress(character['endless']) ?? createTowerProgress(),
        rewards.endless.highestClearedFloor,
        rewards.endless.pointsEarned,
      )
    : undefined;
  const defeatedFinalBoss = stageFinalBoss !== undefined && Boolean(rewards.mvps?.includes(stageFinalBoss));
  const updatedCharacter = {
    ...character,
    ...(story ? {
      ...(payout?.advancedJob && { advancedJob: payout.advancedJob }),
      ...(story === 'glast_rescue' && { glastRescued: true }),
      stagesCleared: [...new Set([...(character.stagesCleared ?? []), story])],
      ...(payout?.weapon && { storyWeapon: true, storyWeaponIds: [payout.weapon] }),
    } : {}),
    ...(nextTower ? { endless: nextTower } : {}),
    ...(trial ? { promotionTrialClaimed: true as const } : {}),
  };
  const rewarded = regularStage && rewards.fieldRewards && !story && !rewards.skipped && !rewards.endless
    ? grantField(stash, rewards.fieldRewards, rewards.settleId)
    : regularStage && rewards.settleId && rewards.win && !rewards.skipped
    ? recordSettledRun(stash, rewards.settleId) : stash;
  const weeklyRewarded = regularStage?.tier === 3 && rewards.win && !rewards.skipped && !story &&
    !rewards.endless && characterId !== 'dev' && !savedCharacter['dev'] ? grantWeeklyForgeDust(rewarded, now) : rewarded;
  // 單機通關 Ms008 特殊副本後直接發放 Baphomet Card，每個存檔限領一次。
  const ms008Stash = rewards.win && stage === 'mvp_arena' && !rewards.skipped && !rewards.cheated
    ? grantMs008Prize(weeklyRewarded, savedCharacter).stash : weeklyRewarded;
  const trialGear = trial === 'gear' && payout?.promotion ? [promotionTrialGear(payout.promotion).item] : [];
  const fixedGear = [...(payout?.gear ?? []), ...trialGear].map((item) =>
    rewards.affixPoolRules ? { ...item, affixPoolRules: rewards.affixPoolRules } : item);
  const gear = [...rewards.gear, ...fixedGear].flatMap((entry) => {
    const item = gearFromRun(entry);
    return item ? [{ ...item, uid: makeUid(), isNew: true }] : [];
  });
  const cards = { ...ms008Stash.cards };
  for (const id of rewards.cards) {
    if (Number.isSafeInteger(id) && id >= 0) cards[id] = (cards[id] ?? 0) + 1;
  }
  const materials = { ...ms008Stash.materials };
  if (trial === 'material') {
    const { itemId } = PROMOTION_TRIAL_MATERIAL;
    materials[itemId] = Math.min(Number.MAX_SAFE_INTEGER, (materials[itemId] ?? 0) + 1);
  }
  if (stage === 'snow_festival' && !rewards.skipped && !rewards.cheated) {
    const gifts = snowGifts(rewards.killsBy ?? {});
    SNOW_GIFTS.forEach((id, index) => {
      const count = gifts[index] ?? 0;
      if (count) materials[id] = (materials[id] ?? 0) + count;
    });
  }
  for (const ball of rewards.balls ?? []) {
    const id = FESTIVAL_FRAGMENT_IDS[ball];
    if (id !== undefined) materials[id] = (materials[id] ?? 0) + 1;
  }
  const baseKafra = Math.min(Number.MAX_SAFE_INTEGER, stash.kafra + (rewards.kafra ?? 0));
  const convertedKafra = rewards.skipped ? 0 : zenyToKafra(rewards.zeny ?? 0);
  const kafra = Math.min(Number.MAX_SAFE_INTEGER, baseKafra + convertedKafra);
  const reconciled = reconcileSoulLinkerWeapon(updatedCharacter, stash, makeUid);
  const changes: RunSettlement = {
    roster: roster.map((entry) => entry.id === characterId ? reconciled.character : entry),
    stash: {
      ...ms008Stash, inventory: [...reconciled.stash.inventory, ...gear], cards, materials, kafra,
      unlocks: [...new Set(story === 'sunken_story' ? [...ms008Stash.unlocks, 'gunslinger'] : ms008Stash.unlocks)],
    },
    convertedKafra: kafra - baseKafra,
    ...(rewards.eggs.length || updatedCharacter.pet ? {
      pets: settlePetRun(input.pets, {
        carried: updatedCharacter.pet, eggs: rewards.eggs, seconds: rewards.time, now, skipped: rewards.skipped,
      }),
    } : {}),
  };
  if (characterId === 'dev') return changes;
  const previous = normalizeAchievements(input.achievements, roster.map(normalizeCharacter));
  const progress = settleAchievementRun(previous, { ...rewards, characterId, job: updatedCharacter.job });
  let normalized = normalizeAchievements(progress, [updatedCharacter]);
  if (stage === 'louyang' && (rewards.killsBy?.['dark_snake_lord'] ?? 0) > 0) {
    normalized = unlockAchievementDye(normalized, SHADOW_DYE);
  }
  // 原作 syncStandaloneTowerDyes 依全帳號已通過的樓層補登獎勵。
  const bestFloor = bestClearedTowerFloor([...roster, updatedCharacter]);
  let dyeReward = nextTowerDyeReward(bestFloor, normalized.dyes);
  while (dyeReward) {
    normalized = unlockAchievementDye(normalized, dyeReward.name);
    dyeReward = nextTowerDyeReward(bestFloor, normalized.dyes);
  }
  const regionRewards = REGION_ACHIEVEMENTS.filter(goal => measureAchievement(goal, normalized) >= goal.goal);
  let unlocked = unlockLootCosmetics(unlockKillCosmetics(cosmetics, normalized.kills), gear.map(({ itemId }) => itemId));
  if (nextTower) {
    let rewardCosmetic = nextTowerCosmetic(unlocked, nextTower.best);
    while (rewardCosmetic !== undefined) {
      unlocked = grantCosmetics(unlocked, [rewardCosmetic]);
      rewardCosmetic = nextTowerCosmetic(unlocked, nextTower.best);
    }
  }
  unlocked = grantCosmetics(unlocked, regionRewards.map(goal => goal.reward));
  return { ...changes, achievements: normalized, ...(unlocked !== cosmetics && { cosmetics: unlocked }) };
}

/** 將舊版掉落資料補上插槽。無效物品不加入倉庫。 */
function gearFromRun(value: unknown): GearInstance | undefined {
  if (isGearInstance(value)) return value;
  if (!value || typeof value !== 'object' || !('id' in value) ||
      typeof value.id !== 'number' || !Number.isSafeInteger(value.id) || value.id <= 0) return undefined;
  const raw = value as Readonly<Record<string, unknown>>;
  const quality = typeof raw['quality'] === 'number' ? raw['quality'] : 0;
  return {
    uid: '', itemId: value.id, quality, cards: Array.from({ length: getCardSlotCount(value.id, quality) }, () => null),
    affixes: Array.isArray(raw['affixes']) ? raw['affixes'] : undefined,
    ...((raw['affixPoolRules'] === 1 || raw['affixPoolRules'] === 2) && { affixPoolRules: raw['affixPoolRules'] }),
    ilvl: typeof raw['ilvl'] === 'number' ? raw['ilvl'] : undefined,
    tier: typeof raw['tier'] === 'number' ? raw['tier'] : undefined,
    unid: raw['unid'] === true,
    src: typeof raw['src'] === 'string' ? raw['src'] : undefined,
  };
}
