import { describe, expect, it, vi } from 'vitest';
import { AutoBackupController, BACKUP_DEBOUNCE_MS, BACKUP_POLL_MS } from './auto-backup-controller';
import { BACKUP_LATEST_FILE } from './backup.rules';
import type {
  AutoBackupState, BackupDirectoryHandlePort, BackupFileHandlePort, BackupHandleStorePort,
  DirectoryPickerPort,
} from './backup.types';
import { requestPersistentStorage } from './auto-backup.service';

/** 假的檔案（記錄最後寫入內容）。 */
class FakeFile {
  text: string | null = null;
  /** 將測試檔案連結到指定的模擬資料夾。 */
  constructor(readonly name: string, private readonly folder: FakeFolder) {}
  /** 將測試文字保存到所屬資料夾。 */
  async writeText(text: string): Promise<void> {
    this.folder.maybeThrow();
    this.text = text;
  }
}

/** 假的資料夾（記憶體檔案表）。 */
class FakeFolder implements BackupDirectoryHandlePort {
  readonly files = new Map<string, FakeFile>();
  permission: PermissionState = 'granted';
  failWrite = false;
  requestResult: PermissionState = 'granted';

  /** 建立可模擬權限變化的備份目錄。 */
  constructor(readonly name = 'Mis copias') {}

  /** 在測試指定的操作模擬讀寫失敗。 */
  maybeThrow(): void {
    if (this.failWrite) throw new DOMException('La carpeta no existe', 'NotFoundError');
  }

  /** 讀取模擬權限，不觸發授權流程。 */
  async queryPermission(): Promise<PermissionState> {
    return this.permission;
  }

  /** 模擬使用者回應授權提示。 */
  async requestPermission(): Promise<PermissionState> {
    this.permission = this.requestResult;
    return this.permission;
  }

  /** 取得可寫入模擬資料夾的檔案。 */
  async getFileHandle(name: string): Promise<BackupFileHandlePort> {
    this.maybeThrow();
    let file = this.files.get(name);
    if (!file) {
      file = new FakeFile(name, this);
      this.files.set(name, file);
    }
    return file;
  }

  /** 移除測試備份供清理規則驗證。 */
  async removeFileHandle(name: string): Promise<void> {
    this.files.delete(name);
  }

  /** 列出模擬資料夾中可供清理的檔名。 */
  async listFileNames(): Promise<readonly string[]> {
    return [...this.files.keys()];
  }
}

/** 用記憶體取代瀏覽器的資料夾記錄。 */
class FakeStore implements BackupHandleStorePort {
  handle: BackupDirectoryHandlePort | null = null;
  cleared = 0;
  /** 傳回先前選定的測試資料夾。 */
  async read(): Promise<BackupDirectoryHandlePort | null> {
    return this.handle;
  }
  /** 保存測試資料夾供下次啟動讀取。 */
  async write(handle: BackupDirectoryHandlePort): Promise<void> {
    this.handle = handle;
  }
  /** 模擬使用者清除備份位置。 */
  async clear(): Promise<void> {
    this.cleared += 1;
    this.handle = null;
  }
}

/** 將備份控制器與測試用時鐘及目錄集中管理。 */
interface Harness {
  controller: AutoBackupController;
  folder: FakeFolder;
  store: FakeStore;
  states: AutoBackupState[];
  timers: { run: () => void }[];
  intervals: { run: () => void }[];
  setContent: (text: string) => void;
  advanceTo: (date: Date) => void;
  now: Date;
}

/** 建立隔離的備份環境以驗證計時與權限。 */
function setup(
  options: { permission?: PermissionState; withHandle?: boolean; picker?: boolean; content?: string } = {},
): Harness {
  const folder = new FakeFolder();
  folder.permission = options.permission ?? 'granted';
  const store = new FakeStore();
  if (options.withHandle) store.handle = folder;
  const states: AutoBackupState[] = [];
  const timers: { run: () => void }[] = [];
  const intervals: { run: () => void }[] = [];
  let content = options.content ?? '{"v":1}';
  const now = new Date(2026, 11, 8, 10, 0, 0);
  const picker: DirectoryPickerPort | null = options.picker === false
    ? null
    : { showDirectoryPicker: async () => folder };
  let clock = now;
  const controller = new AutoBackupController({
    storage: { keys: () => [], read: () => null },
    handleStore: store,
    picker,
    serializeSave: () => content,
    now: () => clock,
    onChange: (state) => states.push(state),
    setTimeoutFn: (handler) => {
      const entry = { run: handler };
      timers.push(entry);
      return entry;
    },
    clearTimeoutFn: (handle) => {
      const index = timers.indexOf(handle as { run: () => void });
      if (index >= 0) timers.splice(index, 1);
    },
    setIntervalFn: (handler) => {
      const entry = { run: handler };
      intervals.push(entry);
      return entry;
    },
    clearIntervalFn: (handle) => {
      const index = intervals.indexOf(handle as { run: () => void });
      if (index >= 0) intervals.splice(index, 1);
    },
  });
  return {
    controller,
    folder,
    store,
    states,
    timers,
    intervals,
    setContent: (text) => {
      content = text;
    },
    advanceTo: (date) => {
      clock = date;
    },
    now,
  };
}

describe('自動備份控制器', () => {
  it('沒有支援的 picker 時狀態為 unsupported', async () => {
    const h = setup({ picker: false });
    await h.controller.start();
    expect(h.controller.getState().status).toBe('unsupported');
  });

  it('尚未選擇資料夾時狀態為 unconfigured', async () => {
    const h = setup();
    await h.controller.start();
    expect(h.controller.getState().status).toBe('unconfigured');
  });

  it('選擇資料夾後寫入 latest 與當日檔，內容是同一份存檔', async () => {
    const h = setup({ content: '{"save":true}' });
    await h.controller.start();
    await h.controller.chooseFolder();
    expect(h.controller.getState().status).toBe('enabled');
    expect(h.controller.getState().folderName).toBe('Mis copias');
    expect(h.folder.files.get(BACKUP_LATEST_FILE)?.text).toBe('{"save":true}');
    expect(h.folder.files.get('ro-survivors-save-2026-12-08.json')?.text).toBe('{"save":true}');
    expect(h.store.handle).toBe(h.folder);
  });

  it('同一天第二次備份只覆寫 latest，不重寫每日檔', async () => {
    const h = setup({ content: 'v1' });
    await h.controller.start();
    await h.controller.chooseFolder();
    h.setContent('v2');
    await h.controller.runBackup();
    expect(h.folder.files.get(BACKUP_LATEST_FILE)?.text).toBe('v2');
    // 每日檔內容仍是當天第一次備份的內容。
    expect(h.folder.files.get('ro-survivors-save-2026-12-08.json')?.text).toBe('v1');
  });

  it('內容未變時不寫檔', async () => {
    const h = setup({ content: 'same' });
    await h.controller.start();
    await h.controller.chooseFolder();
    h.folder.files.get(BACKUP_LATEST_FILE)!.text = 'marcador';
    await h.controller.runBackup();
    expect(h.folder.files.get(BACKUP_LATEST_FILE)?.text).toBe('marcador');
  });

  it('每日檔超過 7 天會刪除，latest 保留', async () => {
    const h = setup({ content: 'x' });
    await h.controller.start();
    // 先在 12-01 選擇資料夾（寫入 12-01 的每日檔）。
    h.advanceTo(new Date(2026, 11, 1, 9, 0, 0));
    await h.controller.chooseFolder();
    // 再補上更早的每日檔（模擬過去幾天的備份）。
    for (const day of ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30']) {
      await h.folder.getFileHandle(`ro-survivors-save-${day}.json`);
    }
    // 12-08 再備份：寫入新的每日檔，並刪掉超過「最近 7 天」的舊檔。
    h.advanceTo(new Date(2026, 11, 8, 9, 0, 0));
    h.setContent('y');
    await h.controller.runBackup();
    expect(h.folder.files.has('ro-survivors-save-2026-12-08.json')).toBe(true);
    expect(h.folder.files.has(BACKUP_LATEST_FILE)).toBe(true);
    expect(h.folder.files.has('ro-survivors-save-2026-11-24.json')).toBe(false);
    expect(h.folder.files.has('ro-survivors-save-2026-11-25.json')).toBe(false);
    expect(h.folder.files.has('ro-survivors-save-2026-11-26.json')).toBe(true);
  });

  it('權限不是 granted 時不寫檔，狀態為 needs-permission', async () => {
    const h = setup({ permission: 'prompt', withHandle: true, content: 'x' });
    await h.controller.start();
    expect(h.controller.getState().status).toBe('needs-permission');
    await h.controller.runBackup();
    expect(h.folder.files.size).toBe(0);
    expect(h.controller.getState().status).toBe('needs-permission');
  });

  it('重新授權成功後會立即備份', async () => {
    const h = setup({ permission: 'prompt', withHandle: true, content: 'x' });
    await h.controller.start();
    h.folder.requestResult = 'granted';
    const ok = await h.controller.reauthorize();
    expect(ok).toBe(true);
    expect(h.controller.getState().status).toBe('enabled');
    expect(h.folder.files.get(BACKUP_LATEST_FILE)?.text).toBe('x');
  });

  it('寫入失敗（資料夾被刪除、權限撤銷）時狀態改為需要重新授權', async () => {
    const h = setup({ content: 'x' });
    await h.controller.start();
    await h.controller.chooseFolder();
    h.folder.failWrite = true;
    h.setContent('y');
    await h.controller.runBackup();
    expect(h.controller.getState().status).toBe('needs-permission');
    expect(h.controller.getState().lastError).toContain('La carpeta no existe');
  });

  it('停用後清除 handle 與排程，狀態回到未設定', async () => {
    const h = setup({ content: 'x' });
    await h.controller.start();
    await h.controller.chooseFolder();
    await h.controller.disable();
    expect(h.store.cleared).toBe(1);
    expect(h.controller.getState().status).toBe('unconfigured');
  });

  it('存檔變更後 2 秒合併成一次備份', async () => {
    const h = setup({ content: 'a' });
    await h.controller.start();
    await h.controller.chooseFolder();
    expect(BACKUP_DEBOUNCE_MS).toBe(2000);
    h.setContent('b');
    h.controller.scheduleSoon();
    h.controller.scheduleSoon();
    h.controller.scheduleSoon();
    expect(h.timers.length).toBe(1);
    h.timers[0]!.run();
    // runBackup 有數個 await（權限查詢、寫檔、列出檔名），用 waitFor 等它完成。
    await vi.waitFor(() => expect(h.folder.files.get(BACKUP_LATEST_FILE)?.text).toBe('b'));
  });

  it('每 60 秒輪詢一次', async () => {
    const h = setup({ content: 'a', withHandle: true });
    await h.controller.start();
    expect(BACKUP_POLL_MS).toBe(60_000);
    expect(h.intervals.length).toBe(1);
  });
});

describe('requestPersistentStorage', () => {
  it('persisted() 已是 true 時不再呼叫 persist()', async () => {
    let persistCalls = 0;
    const storage = {
      persisted: async () => true,
      persist: async () => {
        persistCalls += 1;
        return true;
      },
    } as unknown as StorageManager;
    expect(await requestPersistentStorage(storage)).toBe(true);
    expect(persistCalls).toBe(0);
  });

  it('persisted() 為 false 時呼叫 persist()', async () => {
    let persistCalls = 0;
    const storage = {
      persisted: async () => false,
      persist: async () => {
        persistCalls += 1;
        return true;
      },
    } as unknown as StorageManager;
    expect(await requestPersistentStorage(storage)).toBe(true);
    expect(persistCalls).toBe(1);
  });

  it('瀏覽器不支援時安靜回傳 false', async () => {
    expect(await requestPersistentStorage(undefined)).toBe(false);
    expect(await requestPersistentStorage({} as StorageManager)).toBe(false);
  });
});
