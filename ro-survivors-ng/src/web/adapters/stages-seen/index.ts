import { inject, Injectable } from '@angular/core';
import { getStagesSeenStorageKey, normalizeSeenStages } from '@game/stages';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';

/** 依角色分開保存已讀關卡，避免重複顯示首次進入的提示。 */
@Injectable({ providedIn: 'root' })
export class StagesSeenRepository {
  private readonly storage = inject(LOCAL_STORAGE_PORT);

  /** 取得去重後的已讀關卡。缺少或無法解析的記錄視為空清單。 */
  readSeen(charId: string): readonly string[] {
    const raw = this.storage.read(getStagesSeenStorageKey(charId));
    if (!raw) return [];
    try {
      return normalizeSeenStages(JSON.parse(raw));
    } catch {
      return [];
    }
  }

  /** 記錄首次已讀並回傳新清單。重複讀取同一關卡不寫入儲存。 */
  markSeen(charId: string, stageId: string): readonly string[] {
    const current = this.readSeen(charId);
    if (current.includes(stageId)) return current;
    const next = normalizeSeenStages([...current, stageId]);
    this.storage.write(getStagesSeenStorageKey(charId), JSON.stringify(next));
    return next;
  }
}
