import { inject, Injectable } from '@angular/core';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import {
  isPresetWithinByteLimit, MAX_PRESET_SLOTS, PRESETS_STORAGE_KEY, type LoadoutPresetData,
  isPresetSlotIndex, type PresetSlotIndex, type LoadoutPresetSlot,
} from '@game/equipment';

/** 建立固定長度的空槽，讓缺少存檔的角色也能依序顯示所有方案。 */
function emptySlots(): (LoadoutPresetSlot | null)[] {
  return Array.from({ length: MAX_PRESET_SLOTS }, () => null);
}

/** 確認資料可逐欄檢查，排除陣列及空值。 */
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** 先核對顯示與套用會讀取的欄位，舊版可省略名稱及第二專精。 */
function isSlotValid(value: unknown): value is LoadoutPresetSlot {
  if (!record(value) || !isPresetSlotIndex(value['slot']) || !Number.isFinite(value['at']) ||
      (value['name'] != null && typeof value['name'] !== 'string')) return false;
  const data = value['data'];
  if (!record(data) || data['v'] !== 1 || typeof data['j'] !== 'string' ||
      !Array.isArray(data['s']) || data['s'].length !== 6 || !data['s'].every(Number.isSafeInteger) ||
      !record(data['t']) || !Object.values(data['t']).every(Number.isSafeInteger) ||
      !record(data['e']) || !Object.values(data['e']).every(pair =>
        Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string' && Number.isSafeInteger(pair[1]))) return false;
  const cards = data['c'];
  if (cards !== undefined && (!record(cards) || !Object.values(cards).every(list =>
      Array.isArray(list) && list.every(id => id === null || Number.isSafeInteger(id))))) return false;
  const worn = data['w'];
  if (worn !== undefined && (!record(worn) || !Object.values(worn).every(Number.isSafeInteger))) return false;
  if (!Number.isSafeInteger(data['d']) || typeof data['p'] !== 'string') return false;
  return ['sp', 'sp2'].every(key => {
    const spec = data[key];
    return spec === undefined || spec === 0 || spec === 1 || spec === 2;
  });
}

/** 接受固定長度及省略空格的舊清單，依明載的 slot 還原位置。 */
function unpack(list: unknown): (LoadoutPresetSlot | null)[] {
  const slots = emptySlots();
  if (Array.isArray(list)) {
    for (const entry of list) {
      if (isSlotValid(entry)) slots[entry.slot] = { ...entry, name: entry.name ?? null };
    }
  }
  return slots;
}

/** 管理帳號內各角色的配裝方案。各角色共用一個儲存鍵。 */
@Injectable({ providedIn: 'root' })
export class LocalPresetRepository {
  private readonly storage = inject(LOCAL_STORAGE_PORT);

  /** 若整份存檔無法解析，拒絕任何寫入。更新單一角色時保留其他角色的原始資料。 */
  private readAll(): Record<string, unknown> {
    const raw = this.storage.read(PRESETS_STORAGE_KEY);
    if (raw === null) return Object.create(null);
    const data: unknown = JSON.parse(raw);
    if (!record(data)) throw new Error('無法讀取配裝方案。');
    return Object.assign(Object.create(null), data);
  }

  /** 一次寫回所有角色的方案。儲存失敗時向呼叫端傳遞錯誤。 */
  private writeAll(map: Record<string, unknown>): void {
    if (Object.keys(map).length) this.storage.write(PRESETS_STORAGE_KEY, JSON.stringify(map));
    else this.storage.remove(PRESETS_STORAGE_KEY);
  }

  /** 讀取指定角色的全部方案，不在讀取時改寫舊資料。 */
  listForCharacter(charId: string): readonly (LoadoutPresetSlot | null)[] {
    return unpack(this.readAll()[charId]);
  }

  /** 保留原名稱並覆寫指定方案。超過 4096 個 UTF-16 碼元時保留原資料。 */
  saveSlot(
    charId: string,
    slotIndex: PresetSlotIndex,
    data: LoadoutPresetData,
    name: string | null = null,
    now: number = Date.now(),
  ): { readonly ok: boolean; readonly slots: readonly (LoadoutPresetSlot | null)[] } {
    const all = this.readAll();
    if (!isPresetSlotIndex(slotIndex)) throw new RangeError('配裝方案欄位超出範圍。');
    const slots = unpack(all[charId]);
    if (!isPresetWithinByteLimit(data)) {
      return { ok: false, slots };
    }
    const existingName = slots[slotIndex]?.name ?? null;
    const next = {
      slot: slotIndex,
      name: name ?? existingName,
      at: now,
      data,
    };
    if (!isSlotValid(next)) throw new TypeError('配裝方案格式錯誤。');
    slots[slotIndex] = next;
    all[charId] = slots;
    this.writeAll(all);
    return { ok: true, slots };
  }

  /** 重新命名既有槽位。 */
  renameSlot(
    charId: string,
    slotIndex: PresetSlotIndex,
    name: string,
  ): readonly (LoadoutPresetSlot | null)[] {
    const all = this.readAll();
    if (!isPresetSlotIndex(slotIndex)) throw new RangeError('配裝方案欄位超出範圍。');
    const slots = unpack(all[charId]);
    const existing = slots[slotIndex];
    if (!existing) throw new Error('找不到要改名的配裝方案。');
    const trimmed = name.trim().slice(0, 32);
    slots[slotIndex] = { ...existing, name: trimmed || null };
    all[charId] = slots;
    this.writeAll(all);
    return slots;
  }

  /** 清空指定槽位。 */
  clearSlot(charId: string, slotIndex: PresetSlotIndex): readonly (LoadoutPresetSlot | null)[] {
    const all = this.readAll();
    if (!isPresetSlotIndex(slotIndex)) throw new RangeError('配裝方案欄位超出範圍。');
    const slots = unpack(all[charId]);
    if (!slots[slotIndex]) return slots;
    slots[slotIndex] = null;
    if (slots.some(Boolean)) all[charId] = slots;
    else delete all[charId];
    this.writeAll(all);
    return slots;
  }

  /** 刪除角色時同步清理其全部方案紀錄。 */
  deleteByCharacterId(charId: string): void {
    const all = this.readAll();
    if (!(charId in all)) return;
    delete all[charId];
    this.writeAll(all);
  }
}
