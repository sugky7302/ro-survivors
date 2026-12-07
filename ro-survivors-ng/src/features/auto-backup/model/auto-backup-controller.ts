/**
 * 自動備份的核心邏輯（不依賴 Angular，方便單元測試）。
 *
 * 使用者 2026-12-08 的規格：
 * - 有資料夾 handle 且權限 `granted` 才寫檔。
 * - 寫 `ro-survivors-save-latest.json`（每次覆寫）與 `ro-survivors-save-YYYY-MM-DD.json`（每天一份，保留 7 天）。
 * - `ro-save-replaced`／進度變更後延遲 2 秒合併成一次；每 60 秒檢查內容是否改變；`visibilitychange`（hidden）
 *   與 `pagehide` 立即嘗試。
 * - 權限不是 `granted` 時不自動彈窗；寫入失敗（撤銷權限、資料夾被刪）→ 狀態改為需要重新授權。
 */
import {
  BACKUP_LATEST_FILE,
  dailyBackupFileName,
  expiredDailyBackups,
  shouldWriteBackup,
} from './backup.rules';
import type {
  AutoBackupState,
  AutoBackupStatus,
  BackupDirectoryHandlePort,
  BackupHandleStorePort,
  DirectoryPickerPort,
} from './backup.types';

export const BACKUP_DEBOUNCE_MS = 2_000;
export const BACKUP_POLL_MS = 60_000;

export interface AutoBackupOptions {
  readonly storage: { keys(): readonly string[]; read(key: string): string | null };
  readonly handleStore: BackupHandleStorePort;
  readonly picker: DirectoryPickerPort | null;
  /** 產生要寫入的序列化存檔（與手動匯出相同格式）。 */
  readonly serializeSave: (now: Date) => string;
  readonly now?: () => Date;
  readonly onChange?: (state: AutoBackupState) => void;
  readonly setTimeoutFn?: (handler: () => void, ms: number) => unknown;
  readonly clearTimeoutFn?: (handle: unknown) => void;
  readonly setIntervalFn?: (handler: () => void, ms: number) => unknown;
  readonly clearIntervalFn?: (handle: unknown) => void;
}

function initialState(status: AutoBackupStatus): AutoBackupState {
  return { status, folderName: null, lastBackupAt: null, lastError: null };
}

export class AutoBackupController {
  private state: AutoBackupState;
  private handle: BackupDirectoryHandlePort | null = null;
  private lastSerialized: string | null = null;
  private debounce: unknown = null;
  private poll: unknown = null;
  private started = false;

  private readonly now: () => Date;
  private readonly setT: (handler: () => void, ms: number) => unknown;
  private readonly clearT: (handle: unknown) => void;
  private readonly setI: (handler: () => void, ms: number) => unknown;
  private readonly clearI: (handle: unknown) => void;

  constructor(private readonly options: AutoBackupOptions) {
    this.now = options.now ?? (() => new Date());
    this.setT = options.setTimeoutFn ?? ((handler, ms) => setTimeout(handler, ms));
    this.clearT = options.clearTimeoutFn ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
    this.setI = options.setIntervalFn ?? ((handler, ms) => setInterval(handler, ms));
    this.clearI = options.clearIntervalFn ?? ((handle) => clearInterval(handle as ReturnType<typeof setInterval>));
    this.state = initialState(options.picker ? 'unconfigured' : 'unsupported');
  }

  getState(): AutoBackupState {
    return this.state;
  }

  get supported(): boolean {
    return this.options.picker !== null;
  }

  /** 讀回已存的資料夾並開始排程（App 啟動時呼叫一次）。 */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    if (!this.options.picker) {
      this.update(initialState('unsupported'));
      return;
    }
    const handle = await this.options.handleStore.read();
    if (!handle) {
      this.update(initialState('unconfigured'));
      return;
    }
    this.handle = handle;
    const permission = await this.safeQueryPermission(handle);
    this.update({
      ...this.state,
      status: permission === 'granted' ? 'enabled' : 'needs-permission',
      folderName: handle.name,
    });
    this.schedulePolling();
  }

  /** 使用者按下「選擇備份資料夾」。 */
  async chooseFolder(): Promise<void> {
    const picker = this.options.picker;
    if (!picker) return;
    try {
      const handle = await picker.showDirectoryPicker({ mode: 'readwrite', id: 'ro-survivors-backup' });
      this.handle = handle;
      await this.options.handleStore.write(handle);
      const permission = await this.safeQueryPermission(handle);
      if (permission !== 'granted') {
        this.update({
          ...this.state,
          status: 'needs-permission',
          folderName: handle.name,
          lastError: null,
        });
        return;
      }
      this.update({ ...this.state, status: 'enabled', folderName: handle.name, lastError: null });
      this.lastSerialized = null;
      this.schedulePolling();
      await this.runBackup();
    } catch (error) {
      // 使用者取消選擇不算錯誤。
      if (isAbortError(error)) return;
      this.update({ ...this.state, status: 'needs-permission', lastError: messageOf(error) });
    }
  }

  /** 使用者按下「重新啟用自動備份」（需要手勢，所以只在使用者動作時呼叫）。 */
  async reauthorize(): Promise<boolean> {
    const handle = this.handle ?? (await this.options.handleStore.read());
    if (!handle) {
      this.update({ ...initialState('unconfigured') });
      return false;
    }
    this.handle = handle;
    try {
      const permission = await handle.requestPermission();
      if (permission !== 'granted') {
        this.update({ ...this.state, status: 'needs-permission', folderName: handle.name });
        return false;
      }
      this.update({ ...this.state, status: 'enabled', folderName: handle.name, lastError: null });
      this.schedulePolling();
      await this.runBackup();
      return true;
    } catch (error) {
      this.update({ ...this.state, status: 'needs-permission', lastError: messageOf(error) });
      return false;
    }
  }

  /** 使用者按下「停用自動備份」。 */
  async disable(): Promise<void> {
    this.stopTimer('debounce');
    this.stopTimer('poll');
    this.handle = null;
    this.lastSerialized = null;
    await this.options.handleStore.clear();
    this.update(initialState('unconfigured'));
  }

  /** 存檔被替換或進度改動後呼叫：2 秒內合併成一次備份。 */
  scheduleSoon(): void {
    if (!this.handle) return;
    if (this.debounce !== null) this.clearT(this.debounce);
    this.debounce = this.setT(() => {
      this.debounce = null;
      void this.runBackup();
    }, BACKUP_DEBOUNCE_MS);
  }

  /** 立即嘗試備份（頁面隱藏或關閉時）。 */
  runNow(): Promise<void> {
    if (!this.handle) return Promise.resolve();
    return this.runBackup();
  }

  /** 執行一次備份；內容未變就不寫。 */
  async runBackup(): Promise<void> {
    const handle = this.handle;
    if (!handle) return;
    const permission = await this.safeQueryPermission(handle);
    if (permission !== 'granted') {
      this.update({ ...this.state, status: 'needs-permission', folderName: handle.name });
      return;
    }
    let serialized: string;
    try {
      serialized = this.options.serializeSave(this.now());
    } catch (error) {
      this.update({ ...this.state, lastError: messageOf(error) });
      return;
    }
    if (!shouldWriteBackup(serialized, this.lastSerialized)) return;
    try {
      await this.writeFile(handle, BACKUP_LATEST_FILE, serialized);
      const daily = dailyBackupFileName(this.now());
      const existing = await this.listNames(handle);
      if (!existing.includes(daily)) {
        await this.writeFile(handle, daily, serialized);
        await this.prune(handle);
      }
      this.lastSerialized = serialized;
      this.update({
        ...this.state,
        status: 'enabled',
        folderName: handle.name,
        lastBackupAt: this.now().toISOString(),
        lastError: null,
      });
    } catch (error) {
      this.update({ ...this.state, status: 'needs-permission', lastError: messageOf(error) });
    }
  }

  /** 停止所有排程（離開頁面或測試收尾）。 */
  dispose(): void {
    this.stopTimer('debounce');
    this.stopTimer('poll');
    this.started = false;
  }

  private schedulePolling(): void {
    if (this.poll !== null) return;
    this.poll = this.setI(() => {
      void this.runBackup();
    }, BACKUP_POLL_MS);
  }

  private stopTimer(kind: 'debounce' | 'poll'): void {
    if (kind === 'debounce' && this.debounce !== null) {
      this.clearT(this.debounce);
      this.debounce = null;
    }
    if (kind === 'poll' && this.poll !== null) {
      this.clearI(this.poll);
      this.poll = null;
    }
  }

  private async writeFile(
    handle: BackupDirectoryHandlePort,
    name: string,
    text: string,
  ): Promise<void> {
    const file = await handle.getFileHandle(name);
    await file.writeText(text);
  }

  private async listNames(handle: BackupDirectoryHandlePort): Promise<readonly string[]> {
    try {
      return await handle.listFileNames();
    } catch {
      return [];
    }
  }

  private async prune(handle: BackupDirectoryHandlePort): Promise<void> {
    const names = await this.listNames(handle);
    for (const name of expiredDailyBackups(names, this.now())) {
      await handle.removeFileHandle(name);
    }
  }

  private async safeQueryPermission(handle: BackupDirectoryHandlePort): Promise<PermissionState> {
    try {
      return await handle.queryPermission();
    } catch {
      return 'prompt';
    }
  }

  private update(next: AutoBackupState): void {
    this.state = next;
    this.options.onChange?.(next);
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
    || (error instanceof Error && error.name === 'AbortError');
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
