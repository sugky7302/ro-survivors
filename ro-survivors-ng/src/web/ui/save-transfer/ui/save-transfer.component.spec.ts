import { SaveHistory } from '@web/adapters/save-transfer';
import { TestBed } from '@angular/core/testing';
import { MAX_SAVE_BYTES, SAVE_CHARACTERS_KEY } from '@game';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SaveTransferComponent } from './save-transfer.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

const accountKey = 'ro-survivors.account.v1';
const settingsKey = 'ro-survivors:settings';
const hero = { id: 'hero', name: 'Old Hero', job: 'swordsman', slot: 2, record: {},
  look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 } };
const incoming = { ...hero, id: 'new', name: 'New Hero', slot: 5 };

/** 建立包含共用倉庫的相容存檔，供匯入測試使用。 */
function archive(characters: readonly (typeof hero)[]) {
  return JSON.stringify({ format: 'ro-survivors-save', version: 1, exportedAt: '2026-12-01T00:00:00Z',
    data: { [SAVE_CHARACTERS_KEY]: characters, [accountKey]: { kafra: 888 } } });
}

describe('存檔傳輸視窗', () => {
  const dialog = HTMLDialogElement.prototype;
  const show = Object.getOwnPropertyDescriptor(dialog, 'showModal');
  const close = Object.getOwnPropertyDescriptor(dialog, 'close');
  beforeEach(() => {
    Object.defineProperty(dialog, 'showModal', { configurable: true, value() { this.open = true; } });
    Object.defineProperty(dialog, 'close', { configurable: true, value() { this.open = false; } });
  });
  afterEach(() => {
    for (const [key, descriptor] of [['showModal', show], ['close', close]] as const) {
      if (descriptor) Object.defineProperty(dialog, key, descriptor);
      else Reflect.deleteProperty(dialog, key);
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** 使用獨立儲存替身，在指定寫入點模擬取代失敗。 */
  async function setup(failReplacement = false) {
    const values = new Map<string, string>([
      [SAVE_CHARACTERS_KEY, JSON.stringify([hero])], [accountKey, '{"kafra":44}'], [settingsKey, '{"lang":"zh-TW","master":0.35}'],
    ]);
    const backup = vi.fn(() => 'blob:memory-backup');
    vi.stubGlobal('URL', class extends URL { static override createObjectURL = backup; static override revokeObjectURL = vi.fn(); });
    const downloaded = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const write = vi.fn((key: string, value: string) => {
      if (failReplacement && key === accountKey && value === '{"kafra":888}') throw new Error('模擬儲存失敗');
      values.set(key, value);
    });
    const remove = vi.fn((key: string) => values.delete(key));
    TestBed.configureTestingModule({ providers: [
      { provide: SaveHistory, useValue: { recent: vi.fn().mockResolvedValue([]) } },
      { provide: LOCAL_STORAGE_PORT, useValue: {
        keys: () => [...values.keys()], read: (key: string) => values.get(key) ?? null, write, remove,
      } },
    ] });
    await TestBed.inject(TranslateService).preloadDomains(['character', 'job', 'equipment']);
    const fixture = TestBed.createComponent(SaveTransferComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const imported = vi.fn();
    fixture.componentInstance.imported.subscribe(imported);
    const pick = (file: { size: number; text: () => Promise<string> }) => {
      const input = root.querySelector<HTMLInputElement>('input[type="file"]')!;
      Object.defineProperty(input, 'files', { configurable: true, value: [file] });
      input.dispatchEvent(new Event('change', { bubbles: true }));
      fixture.detectChanges();
    };
    const awaitText = (selector: string, message: string) => vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector(selector)?.textContent).toContain(message);
    });
    return { fixture, root, values, write, remove, backup, downloaded, pick, imported, awaitText };
  }

  it.each(['cancel', 'changed', 'failure', 'success'])('轉換預覽、備份與寫入順序 %s', async mode => {
    const { fixture, root, values, write, downloaded, imported } = await setup();
    const original = JSON.stringify({ jewels: { 'g.str.2': 3 }, dust: 250 });
    values.set(accountKey, original);
    root.querySelector<HTMLButtonElement>('[data-migrate]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[data-migration-preview]')).not.toBeNull();
    expect(root.textContent).toContain('str +9');
    expect(write).not.toHaveBeenCalled();
    if (mode === 'cancel') {
      root.querySelector<HTMLButtonElement>('dialog .btn-row button')!.click();
      expect(values.get(accountKey)).toBe(original);
      expect(downloaded).not.toHaveBeenCalled();
      return;
    }
    if (mode === 'changed') values.set(accountKey, '{}');
    if (mode === 'failure') {
      // 模擬入帳失敗。原始資料仍可寫回。
      write.mockImplementation((key, value) => {
        if (key === accountKey && value.includes('affixShards')) throw new Error('空間不足。');
        values.set(key, value);
      });
    }
    root.querySelector<HTMLButtonElement>('[data-confirm]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    if (mode === 'success') {
      expect(imported).toHaveBeenCalledOnce();
      expect(JSON.parse(values.get(accountKey)!)).toMatchObject({ affixShards: { str: 9, luk: 2 }, dust: 50 });
    } else {
      expect(imported).not.toHaveBeenCalled();
      expect(values.get(accountKey)).toBe(mode === 'changed' ? '{}' : original);
    }
    if (mode === 'changed') expect(downloaded).not.toHaveBeenCalled();
    else expect(downloaded.mock.invocationCallOrder[0]).toBeLessThan(write.mock.invocationCallOrder[0]!);
  });

  it.each([
    ['檔案大於 16 MiB', MAX_SAVE_BYTES + 1, () => archive([incoming])],
    ['重複角色 ID', 1024, () => archive([incoming, { ...incoming, slot: 0 }])],
    ['重複角色欄位', 1024, () => archive([incoming, { ...incoming, id: 'different' }])],
  ] as const)('B4 檔案選擇拒絕%s，且不寫入或備份', async (_label, size, data) => {
    const { pick, awaitText, write, remove, imported, root, backup } = await setup();
    const text = vi.fn(async () => data());
    pick({ size, text });
    await awaitText('dialog[open] [role="status"]', '請選擇相容的 RO Survivors JSON 存檔');
    if (size > MAX_SAVE_BYTES) expect(text).not.toHaveBeenCalled();
    expect(root.querySelector('dialog[open] button.primary')).toBeNull();
    expect(write).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(backup).not.toHaveBeenCalled();
    expect(imported).not.toHaveBeenCalled();
  });

  it('A5 匯入預覽列出檔案內各部位裝備', async () => {
    const { root, pick, awaitText } = await setup();
    const mage = {
      ...hero, id: 'mage', name: 'Wizard', job: 'mage', slot: 0,
      equipped: { weapon: 'u1', armor: 'u2' },
      inventory: [{ uid: 'u1', itemId: 1601, cards: [] }, { uid: 'u2', itemId: 2301, cards: [] }],
    };
    pick({ size: 1024, text: async () => archive([mage]) });
    await awaitText('dialog[open] details summary', 'Wizard');
    const details = [...root.querySelectorAll('dialog[open] details')];
    expect(details).toHaveLength(1);
    const lines = [...details[0].querySelectorAll('li')].map((item) => item.textContent?.trim());
    expect(lines).toContain('武器 · 手杖');
    expect(lines).toContain('護甲 · 棉襯衫');
  });

  it('B4 匯入前先備份，替換失敗時回滾全部舊值並顯示錯誤', async () => {
    const { root, values, fixture, pick, awaitText, write, remove, downloaded, imported } = await setup(true);
    const before = Object.fromEntries(values);
    pick({ size: 1024, text: async () => archive([incoming]) });
    await awaitText('dialog[open] summary', 'New Hero');
    expect(write).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    root.querySelector<HTMLButtonElement>('dialog[open] button.primary')!.click();
    fixture.detectChanges();
    await awaitText('dialog[open] [role="status"]', '無法匯入存檔');
    expect(downloaded).toHaveBeenCalledOnce();
    expect(downloaded.mock.invocationCallOrder[0]).toBeLessThan(remove.mock.invocationCallOrder[0]);
    expect(Object.fromEntries(values)).toEqual(before);
    expect(imported).not.toHaveBeenCalled();
    expect(root.querySelector<HTMLAnchorElement>('dialog[open] a')?.download).toMatch(/^ro-survivors-backup-/);
  });
});
