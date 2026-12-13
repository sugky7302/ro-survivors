import { computed, inject, Injectable } from '@angular/core';
import { normalizePreferences, PlayerPreferencesRepository, SETTINGS_KEY } from '@web/adapters/player-settings';
import { readJsonRecord, type StoragePort } from '@web/adapters/storage';

/**
 * 讀取目前「擴充內容」開關狀態之公開服務（供介面元件與後續戰鬥頁傳遞給模擬器）。
 * 遊戲設定預設開啟；舊存檔或缺少 `expandedContent` 欄位時視為開啟。
 */
@Injectable({ providedIn: 'root' })
export class ExpandedContentSetting {
  private readonly repository = inject(PlayerPreferencesRepository);

  readonly enabled = computed(() => this.repository.preferences().expandedContent);

  /** 讀取目前是否開放擴充內容。 */
  isEnabled(): boolean {
    return this.enabled();
  }

  /** 更新擴充內容開關供後續進場使用。 */
  setEnabled(enabled: boolean): void {
    this.repository.patch({ expandedContent: enabled });
  }
}

/**
 * 直接從 `StoragePort` 讀取目前的 `expandedContent` 設定值（非 DI 場景用）。
 * 舊存檔缺少該欄位或無法解析時預設回傳 `true`。
 */
export function readExpandedContentSetting(storage: StoragePort): boolean {
  try {
    return normalizePreferences(readJsonRecord(storage, SETTINGS_KEY) ?? {}).expandedContent;
  } catch {
    return true;
  }
}
