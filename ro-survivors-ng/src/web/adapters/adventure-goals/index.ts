import { inject, Injectable } from '@angular/core';
import type { AdventureGoal, GoalAccount } from '@game/stages';
import { ACHIEVEMENT_STORAGE_KEY, COSMETICS_STORAGE_KEY, parseCosmeticCollection } from '@game/inventory';
import { readAccountStash } from '@web/adapters/account-stash';
import { CharacterRepository } from '@web/adapters/character';
import { readProgressValue } from '@web/adapters/save-game';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';

/** 各入口追蹤的目標。屬於介面偏好，不列入永久進度。 */
export const ADVENTURE_GOALS_STORAGE_KEY = 'ro-survivors.adventure-goals.v1';

/** 只接受格式正確的目標，損壞的紀錄略過。 */
export function parseAdventureGoals(value: unknown): Readonly<Record<string, AdventureGoal>> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<string, AdventureGoal> = {};
  for (const [entryId, goal] of Object.entries(value)) {
    if (!goal || typeof goal !== 'object') continue;
    const { kind, id } = goal as { kind?: unknown; id?: unknown };
    if ((kind === 'card' || kind === 'cosmetic') && typeof id === 'number' && Number.isSafeInteger(id) && id > 0) {
      result[entryId] = { kind, id };
    }
  }
  return result;
}

/** 讀寫冒險目標，並從存檔整理出計算進度所需的帳號資料。 */
@Injectable({ providedIn: 'root' })
export class AdventureGoalRepository {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly characters = inject(CharacterRepository);

  /** 取得所有入口的追蹤目標。 */
  readAll(): Readonly<Record<string, AdventureGoal>> {
    const raw = this.storage.read(ADVENTURE_GOALS_STORAGE_KEY);
    if (!raw) return {};
    try {
      return parseAdventureGoals(JSON.parse(raw));
    } catch {
      return {};
    }
  }

  /** 設定或取消（傳入 null）某入口的目標，回傳新的全部目標。 */
  set(entryId: string, goal: AdventureGoal | null): Readonly<Record<string, AdventureGoal>> {
    const next = { ...this.readAll() };
    if (goal) next[entryId] = goal;
    else delete next[entryId];
    this.storage.write(ADVENTURE_GOALS_STORAGE_KEY, JSON.stringify(next));
    return next;
  }

  /** 讀取目前的卡片、造型與討伐數。存檔損壞時視為空。 */
  account(): GoalAccount {
    try {
      const roster = this.characters.read();
      const stash = readAccountStash(this.storage, roster);
      const achievements = readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as
        { readonly kills?: Readonly<Record<string, number>> } | undefined;
      const cosmetics = parseCosmeticCollection(readProgressValue(this.storage, COSMETICS_STORAGE_KEY));
      return {
        cards: stash.cards,
        socketedCards: stash.inventory.flatMap(gear => gear.cards.filter((card): card is number => typeof card === 'number')),
        ownedCosmetics: cosmetics.owned,
        kills: achievements?.kills ?? {},
      };
    } catch {
      return { cards: {}, socketedCards: [], ownedCosmetics: [], kills: {} };
    }
  }
}
