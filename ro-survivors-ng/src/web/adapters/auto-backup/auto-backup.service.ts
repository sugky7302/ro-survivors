/**
 * Angular 包裝：把 {@link AutoBackupController} 接到 localStorage 存檔、IndexedDB handle 與瀏覽器事件。
 * 啟動掛鉤在 app 層（`provideAppInitializer`）。
 */
import { DOCUMENT, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { isCharacterRosterV1 } from '@game/characters';
import { progressRevision, readProgressEntries } from '@web/adapters/save-game';
import {
  createSaveV1, createStandaloneSave, SAVE_CHARACTERS_KEY, serializeSaveV1, decodeRunSnapshot, RUN_SNAPSHOT_PREFIX,
} from '@game';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { AutoBackupController } from './auto-backup-controller';
import { AutoBackupStatus, type AutoBackupState } from './backup.types';
import { browserDirectoryPicker } from './directory-picker';
import { IdbBackupHandleStore } from './idb-handle-store';

declare const ngDevMode: boolean | undefined;

/** 啟動時要求瀏覽器不要把網站資料自動清掉（失敗安靜結束）。 */
export async function requestPersistentStorage(
  storage: StorageManager | undefined = typeof navigator === 'undefined' ? undefined : navigator.storage,
): Promise<boolean> {
  if (!storage || typeof storage.persist !== 'function') return false;
  try {
    if (typeof storage.persisted === 'function' && (await storage.persisted())) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}

/** 將瀏覽器儲存與頁面生命週期連接到備份排程。 */
@Injectable({ providedIn: 'root' })
export class AutoBackupService {
  private readonly document = inject(DOCUMENT);
  private readonly localStorage = inject(LOCAL_STORAGE_PORT);
  private readonly handleStore = inject(IdbBackupHandleStore);
  private readonly state = signal<AutoBackupState>({
    status: browserDirectoryPicker() ? 'unconfigured' : 'unsupported',
    folderName: null,
    lastBackupAt: null,
    lastError: null,
  });
  private controller: AutoBackupController | null = null;
  private listening = false;

  readonly view = computed(() => this.state());
  readonly supported = computed(() => this.state().status !== AutoBackupStatus.Unsupported);
  readonly needsPermission = computed(() => this.state().status === AutoBackupStatus.NeedsPermission);

  /** 監看進度變更並在服務銷毀時解除監聽。 */
  constructor() {
    // 進度被替換（任何 storage.write 之後）→ 2 秒後合併成一次備份。
    let revision = untracked(() => progressRevision());
    effect(() => {
      const next = progressRevision();
      if (next === revision) return;
      revision = next;
      untracked(() => this.controller?.scheduleSoon());
    });
  }

  /** 一般啟動時讀回備份目錄並監聽進度。直接進入開發試玩時跳過整個備份流程。 */
  async start(): Promise<void> {
    if (this.controller) return;
    if (typeof ngDevMode === 'undefined' || ngDevMode) {
      const url = new URL(this.document.URL);
      if (url.pathname.endsWith('/training-ground') && url.searchParams.get('gallop') === '1') return;
    }
    const controller = new AutoBackupController({
      storage: { keys: () => this.localStorage.keys(), read: (key) => this.localStorage.read(key) },
      handleStore: this.handleStore,
      picker: browserDirectoryPicker(),
      serializeSave: (now) => {
        const entries = new Map(readProgressEntries(this.localStorage));
        for (const [key, raw] of entries) {
          // 本機作弊續玩鍵本來就不在白名單內。匯入過舊格式時也排除帶作弊標記的快照。
          if (key.startsWith(RUN_SNAPSHOT_PREFIX) && decodeRunSnapshot(raw)?.cheat) entries.delete(key);
        }
        const source = createSaveV1(entries, now);
        const roster = source.data[SAVE_CHARACTERS_KEY];
        return isCharacterRosterV1(roster) && roster.some(({ promotionTrialClaimed }) => promotionTrialClaimed)
          ? JSON.stringify(createStandaloneSave(source), null, 2) : serializeSaveV1(source);
      },
      onChange: (next) => this.state.set(next),
    });
    this.controller = controller;
    this.attachListeners();
    await controller.start();
  }

  /** 由使用者操作開啟備份目錄選擇器。 */
  async chooseFolder(): Promise<void> {
    await this.controller?.chooseFolder();
  }

  /** 由使用者操作重新要求資料夾寫入權限。 */
  async reauthorize(): Promise<boolean> {
    return (await this.controller?.reauthorize()) ?? false;
  }

  /** 停止自動備份並解除目錄綁定。 */
  async disable(): Promise<void> {
    await this.controller?.disable();
  }

  /** 在頁面隱藏或離開時嘗試保存待寫入的進度。 */
  private attachListeners(): void {
    if (this.listening || typeof window === 'undefined') return;
    this.listening = true;
    window.addEventListener('ro-save-replaced', () => this.controller?.scheduleSoon());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void this.controller?.runNow();
    });
    window.addEventListener('pagehide', () => void this.controller?.runNow());
  }
}
