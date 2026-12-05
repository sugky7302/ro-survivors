/**
 * 每角色已看過關卡記錄儲存庫（ro-survivors.stages-seen.v1.<charId>，透過 shared/lib/storage）。
 */

import { inject, Injectable } from '@angular/core';
import { getStagesSeenStorageKey, normalizeSeenStages } from '@entities/stage';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';

@Injectable({ providedIn: 'root' })
export class StagesSeenRepository {
  private readonly storage = inject(LOCAL_STORAGE_PORT);

  readSeen(charId: string): readonly string[] {
    const raw = this.storage.read(getStagesSeenStorageKey(charId));
    if (!raw) return [];
    try {
      return normalizeSeenStages(JSON.parse(raw));
    } catch {
      return [];
    }
  }

  markSeen(charId: string, stageId: string): readonly string[] {
    const current = this.readSeen(charId);
    if (current.includes(stageId)) return current;
    const next = normalizeSeenStages([...current, stageId]);
    this.storage.write(getStagesSeenStorageKey(charId), JSON.stringify(next));
    return next;
  }
}
