import { inject, Injectable } from '@angular/core';
import {
  ACCOUNT_STASH_STORAGE_KEY, isGearInstance, readAccountStash, zenyToKafra, type GearInstance,
} from '@entities/account-stash';
import {
  CHARACTER_STORAGE_KEY, CharacterRepository, migrateStandalonePromotion, normalizeCharacter, settleCharacterRun, type CharacterRunResult,
} from '@entities/character';
import {
  ACHIEVEMENT_STORAGE_KEY, normalizeAchievements, progressionDyes, settleAchievementRun, SHADOW_DYE,
  unlockAchievementDye, type AchievementProgress,
} from '@entities/achievement';
import {
  COSMETICS_STORAGE_KEY, grantCosmetics, nextTowerCosmetic, nextTowerDyeReward,
  parseCosmeticCollection, TOWER_DYE_REWARDS, unlockKillCosmetics, unlockLootCosmetics,
} from '@entities/cosmetics';
import { getCardSlotCount } from '@entities/item';
import { parseJewelKey, JewelColor } from '@entities/jewel';
import { parsePetCollection, settlePetRun, PET_STORAGE_KEY } from '@entities/pet';
import {
  decodeRunSnapshot, discardedRunResult, encodeRunSnapshot, inspectRunSnapshot, runSnapshotKey,
  type RunSnapshotInspection, type RunSnapshotV1,
} from '@entities/run-session';
import { patchProgressValues, readProgressEntries, readProgressValue, replaceProgressEntries } from '@entities/save-game';
import { getSpecialStageById, getStageById } from '@entities/stage';
import { bestClearedTowerFloor, createTowerProgress, readTowerProgress, recordTowerRunProgress } from '@entities/tower';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { PROMOTION_TRIAL_MATERIAL, promotionTrialGear } from './promotion-trial';
import { grantWeeklyForgeDust } from './forge-dust-rewards';
import { grantRuneVictory } from './rune-rewards';
import { grantMs008Prize } from './ms008-prize';
import { storyPayout, type StoryRewardChoice } from './story-rewards';

/** 本場結算資料。剩餘場內 Zeny 換成卡普拉點數後匯入共用錢包。 */
export interface RunRewards extends CharacterRunResult {
  /** 選用：本局結算唯一識別碼，避免重試或重複呼叫 `settle()` 時重複發獎。 */
  readonly settleId?: string;
  /** 新版固定獎勵使用依部位替換的底材效果。 */
  readonly affixPoolRules?: 1 | 2;
  readonly cheated?: boolean;
  readonly gear: readonly unknown[];
  readonly cards: readonly number[];
  readonly eggs: readonly number[];
  readonly jewels?: readonly unknown[];
  readonly balls?: readonly number[];
  readonly kafra?: number;
  readonly zeny?: number;
  readonly killsBy?: Readonly<Record<string, number>>;
  readonly completedStory?: string;
  readonly storyChoice?: StoryRewardChoice;
  readonly endless?: {
    readonly highestClearedFloor: number;
    readonly pointsEarned: number;
    readonly score: number;
  };
}

/** 作弊續玩使用永久進度白名單之外的本機鍵。 */
function cheatRunKey(characterId: string): string {
  return runSnapshotKey(characterId).replace('.run.', '.cheat-run.');
}

/** 維護可續玩的快照與一次性的永久結算。 */
@Injectable({ providedIn: 'root' })
export class RunProgress {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly characters = inject(CharacterRepository);
  private readonly settledIds = new Set<string>();

  /** 優先找目前的作弊局續玩。其他功能只能讀到正常快照或作弊標記。 */
  read(characterId: string): RunSnapshotV1 | null {
    return this.inspect(characterId).snapshot;
  }

  /**
   * 讀取續玩資料並回報狀態。
   * `invalid` 表示本機確實有續玩資料但無法通過驗證（舊版或損壞），呼叫端必須提示玩家，
   * 不可像 `read()` 一樣静静當成沒有資料。
   */
  inspect(characterId: string): RunSnapshotInspection {
    const local = this.storage.read(cheatRunKey(characterId));
    const cheated = local === null ? { state: 'empty' as const, snapshot: null } : inspectRunSnapshot(local);
    if (cheated.snapshot?.cheat) return cheated;
    return inspectRunSnapshot(this.storage.read(runSnapshotKey(characterId)));
  }

  /** 清除無法讀取的續玩資料；只在已告知玩家後呼叫。 */
  clearUnreadable(characterId: string): void {
    this.storage.remove(runSnapshotKey(characterId));
    this.storage.remove(cheatRunKey(characterId));
  }

  /** 保存可續玩的戰況。轉入作弊後刪除同場的正常版本。 */
  suspend(characterId: string, snapshot: RunSnapshotV1): void {
    const normal = runSnapshotKey(characterId);
    const local = cheatRunKey(characterId);
    if (snapshot.cheat) {
      this.storage.write(local, encodeRunSnapshot(snapshot));
      this.storage.remove(normal);
    } else {
      this.storage.write(normal, encodeRunSnapshot(snapshot));
      this.storage.remove(local);
    }
  }

  /** 結束作弊局時只清理續玩資料。 */
  clearCheatRun(characterId: string): void {
    this.storage.remove(runSnapshotKey(characterId));
    this.storage.remove(cheatRunKey(characterId));
  }

  /** 放棄續玩。作弊局只移除本機快照。 */
  discard(characterId: string): RunSnapshotV1 | null {
    const snapshot = this.read(characterId);
    if (!snapshot) return null;
    if (snapshot.cheat) {
      this.clearCheatRun(characterId);
      return snapshot;
    }
    const run = discardedRunResult(snapshot);
    this.settle(characterId, {
      ...run, gear: run.loot, kafra: 0,
    });
    return snapshot;
  }

  /**
   * 放棄未完成的續玩：只刪除續玩快照，不結算也不發任何經驗、戰利品或成就。
   * 與 `discard()` 的差別在於 `discard()` 會依原作結算已獲得的經驗與掉落。
   */
  abandon(characterId: string): RunSnapshotV1 | null {
    const snapshot = this.read(characterId);
    if (!snapshot) return null;
    this.clearCheatRun(characterId);
    return snapshot;
  }

  /** 蛇王在正式元宵節關卡被擊敗時立即發放染色，回傳本次是否首次解鎖。 */
  grantFestivalShadow(characterId: string): boolean {
    return this.grantRunDyes(characterId, [SHADOW_DYE]).length > 0;
  }

  /** 依已通過的塔樓層立即保存染色，回傳首次取得的名稱。 */
  grantClearedTowerDyes(characterId: string, floor: number): readonly string[] {
    if (!Number.isSafeInteger(floor)) return [];
    const dyes = TOWER_DYE_REWARDS.filter((reward) => reward.floor <= floor).map(({ name }) => name);
    return dyes.length ? this.grantRunDyes(characterId, dyes) : [];
  }

  /** 以原作名稱保存本局新增的帳號染色。開發角色不發放獎勵。 */
  private grantRunDyes(characterId: string, names: readonly string[]): readonly string[] {
    const character = this.characters.read().find(({ id }) => id === characterId);
    if (!character || character.id === 'dev' || character['dev']) return [];
    const saved = readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined;
    const dyes = progressionDyes(saved?.dyes, [character]);
    const granted = names.filter((name) => !dyes.includes(name));
    const updatedDyes = [...dyes, ...granted];
    if (JSON.stringify(updatedDyes) !== JSON.stringify(saved?.dyes)) {
      patchProgressValues(this.storage, new Map([[ACHIEVEMENT_STORAGE_KEY, { ...saved, dyes: updatedDyes }]]));
    }
    return granted;
  }

  skipStory(characterId: string, stage: string, choice: StoryRewardChoice): void {
    if (stage !== 'sunken_story' && stage !== 'prt_castle') return;
    const roster = this.characters.read();
    const cleared = (character: (typeof roster)[number]) => character.stagesCleared?.includes(stage) ||
      (stage === 'prt_castle' && !!character.promotion);
    const character = roster.find(({ id }) => id === characterId);
    if (!character || cleared(character) || !roster.some((entry) => entry.id !== characterId && entry.id !== 'dev' && cleared(entry))) return;
    const finalBoss = (getStageById(stage) ?? getSpecialStageById(stage))?.mvp?.id;
    this.settle(characterId, {
      completedStory: stage, storyChoice: choice, stage, skipped: true, win: true, affixPoolRules: 2,
      level: 1, time: 0, kills: 0, baseExp: 0, jobExp: 0,
      mvps: finalBoss ? [finalBoss] : [], gear: [], cards: [], eggs: [],
    }, false);
  }

  /** 以單次交易結算經驗與獎勵，回傳本場由 Zeny 換得的實際點數。 */
  settle(characterId: string, rewards: RunRewards, consumeSnapshot = true): number {
    if (rewards.cheated || (consumeSnapshot && this.read(characterId)?.cheat)) {
      this.clearCheatRun(characterId);
      return 0;
    }
    if (rewards.settleId && this.settledIds.has(rewards.settleId)) return 0;
    const roster = this.characters.read();
    const savedCharacter = roster.find(({ id }) => id === characterId);
    if (!savedCharacter) return 0;

    const stage = rewards.stage;
    const regularStage = stage ? getStageById(stage, true) : undefined;
    const stageFinalBoss = regularStage?.mvp?.id ?? (stage ? getSpecialStageById(stage)?.mvp?.id : undefined);
    const previousCharacter = normalizeCharacter(savedCharacter);
    const story = rewards.completedStory;
    const payout = story ? storyPayout(previousCharacter, story, rewards.storyChoice ?? {}) : undefined;
    const trial = rewards.win ? payout?.trial : undefined;
    const promoted = payout?.promotion
      ? migrateStandalonePromotion({ ...previousCharacter, promotion: payout.promotion })
      : previousCharacter;
    const character = settleCharacterRun(promoted, {
      ...rewards, stageFinalBoss, countMvps: stage !== 'sunken_story' && stage !== 'mvp_arena',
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
    const updatedCharacter = {
      ...character,
      ...(story ? {
        stagesCleared: [...new Set([...(character.stagesCleared ?? []), story])],
        ...(payout?.weapon && { storyWeapon: true, storyWeaponIds: [payout.weapon] }),
      } : {}),
      ...(nextTower ? { endless: nextTower } : {}),
      ...(trial ? { promotionTrialClaimed: true as const } : {}),
    };
    const stash = readAccountStash(this.storage, roster);
    if (rewards.settleId && stash.runeRewardedRuns?.includes(rewards.settleId)) return 0;
    const rewarded = regularStage && rewards.settleId && rewards.win && !rewards.skipped
      ? grantRuneVictory(stash, rewards.settleId, regularStage.id, regularStage.tier,
          stageFinalBoss !== undefined && Boolean(rewards.mvps?.includes(stageFinalBoss))) : stash;
    const weeklyRewarded = regularStage?.tier === 3 && rewards.win && !rewards.skipped && !story &&
      !rewards.endless && characterId !== 'dev' && !savedCharacter['dev'] ? grantWeeklyForgeDust(rewarded, Date.now()) : rewarded;
    // 單機通關 Ms008 特殊副本後直接發放 Baphomet Card，每個存檔限領一次。
    const ms008Stash = rewards.win && stage === 'mvp_arena' && !rewards.skipped && !rewards.cheated
      ? grantMs008Prize(weeklyRewarded, savedCharacter).stash : weeklyRewarded;
    const trialGear = trial === 'gear' && payout?.promotion ? [promotionTrialGear(payout.promotion).item] : [];
    const fixedGear = [...(payout?.gear ?? []), ...trialGear].map((item) =>
      rewards.affixPoolRules ? { ...item, affixPoolRules: rewards.affixPoolRules } : item);
    const gear = [...rewards.gear, ...fixedGear].flatMap((entry) => {
      const item = gearFromRun(entry);
      return item ? [{ ...item, uid: globalThis.crypto.randomUUID(), isNew: true }] : [];
    });
    const cards = { ...ms008Stash.cards };
    for (const id of rewards.cards) {
      if (Number.isSafeInteger(id) && id >= 0) cards[id] = (cards[id] ?? 0) + 1;
    }
    const jewels = { ...stash.jewels };
    for (const key of rewards.jewels ?? []) {
      if (typeof key === 'string' && parseJewelKey(key)?.color === JewelColor.Emerald) {
        jewels[key] = (jewels[key] ?? 0) + 1;
      }
    }
    const materials = { ...stash.materials };
    if (trial === 'material') {
      const { itemId } = PROMOTION_TRIAL_MATERIAL;
      materials[itemId] = Math.min(Number.MAX_SAFE_INTEGER, (materials[itemId] ?? 0) + 1);
    }
    // 原作節慶掉落使用三種龍珠的索引。
    const ballItemIds = [25761, 25764, 25759];
    for (const ball of rewards.balls ?? []) {
      const id = ballItemIds[ball];
      if (id !== undefined) materials[id] = (materials[id] ?? 0) + 1;
    }
    const baseKafra = Math.min(Number.MAX_SAFE_INTEGER, stash.kafra + (rewards.kafra ?? 0));
    const convertedKafra = rewards.skipped ? 0 : zenyToKafra(rewards.zeny ?? 0);
    const kafra = Math.min(Number.MAX_SAFE_INTEGER, baseKafra + convertedKafra);
    const entries = new Map(readProgressEntries(this.storage));
    entries.set(CHARACTER_STORAGE_KEY, JSON.stringify(roster.map((entry) => entry.id === characterId ? updatedCharacter : entry)));
    entries.set(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({
      ...weeklyRewarded, inventory: [...stash.inventory, ...gear], cards, jewels, materials, kafra,
      unlocks: [...new Set(story === 'sunken_story' ? [...ms008Stash.unlocks, 'gunslinger'] : ms008Stash.unlocks)],
    }));
    if (rewards.eggs.length || updatedCharacter.pet) {
      const pets = parsePetCollection(readProgressValue(this.storage, PET_STORAGE_KEY));
      entries.set(PET_STORAGE_KEY, JSON.stringify(settlePetRun(pets, {
        carried: updatedCharacter.pet, eggs: rewards.eggs, seconds: rewards.time, now: Date.now(), skipped: rewards.skipped,
      })));
    }
    if (characterId !== 'dev') {
      const saved = readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined;
      const previous = normalizeAchievements(saved, roster.map(normalizeCharacter));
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
      entries.set(ACHIEVEMENT_STORAGE_KEY, JSON.stringify(normalized));
      const cosmetics = parseCosmeticCollection(readProgressValue(this.storage, COSMETICS_STORAGE_KEY));
      let unlocked = unlockLootCosmetics(unlockKillCosmetics(cosmetics, normalized.kills), gear.map(({ itemId }) => itemId));
      if (nextTower) {
        let rewardCosmetic = nextTowerCosmetic(unlocked, nextTower.best);
        while (rewardCosmetic !== undefined) {
          unlocked = grantCosmetics(unlocked, [rewardCosmetic]);
          rewardCosmetic = nextTowerCosmetic(unlocked, nextTower.best);
        }
      }
      if (unlocked !== cosmetics) entries.set(COSMETICS_STORAGE_KEY, JSON.stringify(unlocked));
    }
    if (consumeSnapshot) entries.delete(runSnapshotKey(characterId));
    replaceProgressEntries(entries, this.storage);
    if (rewards.settleId) this.settledIds.add(rewards.settleId);
    return kafra - baseKafra;
  }
}

// 原作 xI() 的 runLoot 欄位，依 Rw() 的裝備規則轉成倉庫格式。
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
