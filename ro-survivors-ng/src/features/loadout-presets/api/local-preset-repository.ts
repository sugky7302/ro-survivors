/**
 * 本機配裝方案儲存庫（單機版儲存於 ro-survivors.presets.v1，透過 shared/lib/storage）。
 */

import { inject, Injectable } from '@angular/core';
import { LOCAL_STORAGE_PORT, readJsonRecord } from '@shared/lib/storage';
import { isPresetWithinByteLimit } from '../model/preset.rules';
import {
  MAX_PRESET_SLOTS,
  PRESETS_STORAGE_KEY,
  type LoadoutPresetData,
  type LoadoutPresetSlot,
} from '../model/preset.types';

function emptySlots(): (LoadoutPresetSlot | null)[] {
  return Array.from({ length: MAX_PRESET_SLOTS }, () => null);
}

function isSlotValid(value: unknown): value is LoadoutPresetSlot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  const slot = obj['slot'];
  const data = obj['data'] as Record<string, unknown> | undefined;
  return (
    (slot === 0 || slot === 1 || slot === 2) &&
    typeof obj['at'] === 'number' &&
    !!data &&
    typeof data === 'object' &&
    data['v'] === 1 &&
    typeof data['j'] === 'string' &&
    Array.isArray(data['s']) &&
    data['s'].length === 6
  );
}

@Injectable({ providedIn: 'root' })
export class LocalPresetRepository {
  private readonly storage = inject(LOCAL_STORAGE_PORT);

  private readAll(): Record<string, (LoadoutPresetSlot | null)[]> {
    const raw = readJsonRecord(this.storage, PRESETS_STORAGE_KEY);
    if (!raw) return {};
    const out: Record<string, (LoadoutPresetSlot | null)[]> = {};
    for (const [charId, arr] of Object.entries(raw)) {
      if (!Array.isArray(arr)) continue;
      const slots = emptySlots();
      for (let i = 0; i < MAX_PRESET_SLOTS; i++) {
        const entry = arr[i];
        slots[i] = isSlotValid(entry) ? entry : null;
      }
      out[charId] = slots;
    }
    return out;
  }

  private writeAll(map: Record<string, (LoadoutPresetSlot | null)[]>): void {
    this.storage.write(PRESETS_STORAGE_KEY, JSON.stringify(map));
  }

  /** 讀取指定角色的 3 個方案槽位 */
  listForCharacter(charId: string): readonly (LoadoutPresetSlot | null)[] {
    return this.readAll()[charId] ?? emptySlots();
  }

  /** 儲存或覆寫指定槽位（檢查 4096 bytes 上限） */
  saveSlot(
    charId: string,
    slotIndex: 0 | 1 | 2,
    data: LoadoutPresetData,
    name: string | null = null,
    now: number = Date.now(),
  ): { readonly ok: boolean; readonly slots: readonly (LoadoutPresetSlot | null)[] } {
    const all = this.readAll();
    const slots = [...(all[charId] ?? emptySlots())];
    if (!isPresetWithinByteLimit(data)) {
      return { ok: false, slots };
    }
    const existingName = slots[slotIndex]?.name ?? null;
    slots[slotIndex] = {
      slot: slotIndex,
      name: name ?? existingName,
      at: now,
      data,
    };
    all[charId] = slots;
    this.writeAll(all);
    return { ok: true, slots };
  }

  /** 重新命名既有槽位 */
  renameSlot(
    charId: string,
    slotIndex: 0 | 1 | 2,
    name: string,
  ): readonly (LoadoutPresetSlot | null)[] {
    const all = this.readAll();
    const slots = [...(all[charId] ?? emptySlots())];
    const existing = slots[slotIndex];
    if (!existing) return slots;
    const trimmed = name.trim().slice(0, 32);
    slots[slotIndex] = { ...existing, name: trimmed || null };
    all[charId] = slots;
    this.writeAll(all);
    return slots;
  }

  /** 清空指定槽位 */
  clearSlot(charId: string, slotIndex: 0 | 1 | 2): readonly (LoadoutPresetSlot | null)[] {
    const all = this.readAll();
    const slots = [...(all[charId] ?? emptySlots())];
    slots[slotIndex] = null;
    all[charId] = slots;
    this.writeAll(all);
    return slots;
  }

  /** 刪除角色時同步清理其全部方案紀錄 */
  deleteByCharacterId(charId: string): void {
    const all = this.readAll();
    if (!(charId in all)) return;
    delete all[charId];
    this.writeAll(all);
  }
}
