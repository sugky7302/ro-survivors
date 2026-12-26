import { inject, Injectable } from '@angular/core';
import {
  ACCOUNT_STASH_STORAGE_KEY, ACHIEVEMENT_STORAGE_KEY, SHADOW_DYE, type AchievementProgress,
  COSMETICS_STORAGE_KEY, parseCosmeticCollection, parsePetCollection, PET_STORAGE_KEY,
} from '@game/inventory';
import { readAccountStash } from '@web/adapters/account-stash';
import { CHARACTER_STORAGE_KEY } from '@game/characters';
import { CharacterRepository } from '@web/adapters/character';
import {
  discardedRunResult, encodeRunSnapshot, inspectRunSnapshot, runSnapshotKey, type RunSnapshotInspection,
  type RunSnapshotV1,
} from '@game';
import {
  patchProgressValues, readProgressEntries, readProgressValue, replaceProgressEntries,
} from '@web/adapters/save-game';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { createUuidV4 } from '@web/shared/uuid';
import {
  clearedTowerDyes, planRunDyes, RunMode, planRunSettlement, skippedStoryRewards, type RunRewards,
  type StoryRewardChoice,
} from '@game/stages';
export type { RunRewards } from '@game/stages';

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
    const dyes = clearedTowerDyes(floor);
    return dyes.length ? this.grantRunDyes(characterId, dyes) : [];
  }

  /** 以原作名稱保存本局新增的帳號染色。開發角色不發放獎勵。 */
  private grantRunDyes(characterId: string, names: readonly string[]): readonly string[] {
    const character = this.characters.read().find(({ id }) => id === characterId);
    if (!character) return [];
    const saved = readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined;
    const change = planRunDyes(character, saved, names);
    if (!change) return [];
    patchProgressValues(this.storage, new Map([[ACHIEVEMENT_STORAGE_KEY, change.progress]]));
    return change.granted;
  }

  /** 跳過符合資格的劇情時保留其他關卡的續玩快照。 */
  skipStory(characterId: string, stage: string, choice: StoryRewardChoice): void {
    const rewards = skippedStoryRewards(this.characters.read(), characterId, stage, choice);
    if (rewards) this.settle(characterId, rewards, false);
  }

  /** 整批寫入成功後才標記結算完成。寫入失敗時保留重試資格。 */
  settle(characterId: string, rewards: RunRewards, consumeSnapshot = true): number {
    if (rewards.cheated || (consumeSnapshot && this.read(characterId)?.cheat)) {
      this.clearCheatRun(characterId);
      return 0;
    }
    const roster = this.characters.read();
    const changes = planRunSettlement({
      mode: RunMode.Expedition, characterId, rewards, roster, settledIds: this.settledIds,
      stash: readAccountStash(this.storage, roster),
      achievements: readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined,
      cosmetics: parseCosmeticCollection(readProgressValue(this.storage, COSMETICS_STORAGE_KEY)),
      pets: parsePetCollection(readProgressValue(this.storage, PET_STORAGE_KEY)),
      now: Date.now(), makeUid: createUuidV4,
    });
    if (!changes) return 0;
    const entries = new Map(readProgressEntries(this.storage));
    entries.set(CHARACTER_STORAGE_KEY, JSON.stringify(changes.roster));
    entries.set(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify(changes.stash));
    if (changes.pets) entries.set(PET_STORAGE_KEY, JSON.stringify(changes.pets));
    if (changes.achievements) entries.set(ACHIEVEMENT_STORAGE_KEY, JSON.stringify(changes.achievements));
    if (changes.cosmetics) entries.set(COSMETICS_STORAGE_KEY, JSON.stringify(changes.cosmetics));
    if (consumeSnapshot) entries.delete(runSnapshotKey(characterId));
    replaceProgressEntries(entries, this.storage);
    if (rewards.settleId) this.settledIds.add(rewards.settleId);
    return changes.convertedKafra;
  }
}
