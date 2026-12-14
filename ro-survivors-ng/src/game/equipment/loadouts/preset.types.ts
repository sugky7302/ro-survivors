/**
 * 角色配裝與育成方案（loadout-presets）型別與常數定義。
 * 沿用單機版 v1 方案格式與角色識別碼。
 */

import type { Character } from '../../characters/character.types';
import type { WornCosmetics } from '../../cosmetics/cosmetics.types';
import type { AccountStash } from '../../inventory/account-stash';

/** 儲存與畫面共用同一組索引，前三格沿用原編號。 */
export const PRESET_SLOT_INDICES = [0, 1, 2, 3, 4] as const;
/** 單一角色方案在本機存檔中的零起算位置。 */
export type PresetSlotIndex = (typeof PRESET_SLOT_INDICES)[number];
export const MAX_PRESET_SLOTS = PRESET_SLOT_INDICES.length;

/** 排除小數、字串及超出容量的外部槽位值。 */
export function isPresetSlotIndex(value: unknown): value is PresetSlotIndex {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < MAX_PRESET_SLOTS;
}

/** 單筆方案的 JSON 字串長度上限。 */
export const PRESET_MAX_BYTES = 4096;

/** 本機方案儲存鍵（單機版替代原線上 presets/* API） */
export const PRESETS_STORAGE_KEY = 'ro-survivors.presets.v1';

/** 方案快照資料（對齊原作 v9 回傳之 v: 1 精簡結構） */
export interface LoadoutPresetData {
  readonly expedition?: import('./expedition').ExpeditionSelection;
  readonly v: 1;
  readonly j: string;
  readonly s: readonly [number, number, number, number, number, number];
  readonly t: Readonly<Record<string, number>>;
  readonly sp?: number;
  readonly sp2?: number;
  readonly e: Readonly<Record<string, readonly [string, number]>>;
  readonly c?: Readonly<Record<string, readonly (number | null)[]>>;
  readonly d: number;
  readonly p: string;
  readonly w?: Readonly<Record<string, number>>;
}

/** 單一方案槽位 */
export interface LoadoutPresetSlot {
  readonly slot: PresetSlotIndex;
  readonly name: string | null;
  readonly at: number;
  readonly data: LoadoutPresetData;
}

/** 各角色的固定長度方案清單，空格保留 null。 */
export type PresetsByCharacter = Readonly<Record<string, readonly (LoadoutPresetSlot | null)[]>>;

/** 套用方案時的外部上下文（他角裝備與寵物／染料驗證） */
export interface ApplyPresetContext {
  readonly banishUnlocked?: boolean;
  /** 查找方案警告所用的多層裝備與卡片翻譯 key。 */
  readonly translateKey?: (key: string) => string;
  readonly translateName?: (key: string) => string;
  /** 套用方案時組裝備名稱的語系（預設 es，與原作 WY 一致）。 */
  readonly locale?: 'es' | 'en' | 'zh-TW' | 'pt-BR' | 'ja';
  /** 同帳號下其他角色已穿戴的裝備參考（避免搶穿他角裝備） */
  readonly otherCharacters?: readonly {
    readonly id: string;
    readonly name: string;
    readonly equipped: Readonly<Record<string, string>>;
  }[];
  /** 已擁有的寵物 ID 集合（未提供時視為皆允許） */
  readonly ownedPets?: ReadonlySet<string>;
  /** 驗證指定服裝染料是否合法的函式（未提供時皆視為合法） */
  readonly isValidClothDye?: (cloth: number) => boolean;
}

/** 套用方案後的警告項目（含 i18n 鍵與替換參數，交由介面以 TranslateService 顯示） */
export interface PresetWarning {
  readonly key: string;
  readonly args?: Readonly<Record<string, string | number>>;
}

/** 套用方案純函式回傳結果 */
export interface ApplyPresetResult {
  readonly character: Character;
  readonly stash: AccountStash;
  readonly wornCosmetics: WornCosmetics;
  readonly warnings: readonly PresetWarning[];
}
