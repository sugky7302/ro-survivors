/**
 * 角色配裝與育成方案（loadout-presets）型別與常數定義。
 * 對應原作 main-B5fPZH1M.js：I$ = 3、v9()、w9()、4096 bytes 上限。
 */

import type { Character } from '../../characters/character.types';
import type { WornCosmetics } from '../../cosmetics/cosmetics.types';
import type { AccountStash } from '../../inventory/account-stash';

/** 每名角色最多可儲存的方案槽位數（對應 bundle I$ = 3） */
export const MAX_PRESET_SLOTS = 3;

/** 單筆方案的 JSON 字串長度上限。 */
export const PRESET_MAX_BYTES = 4096;

/** 本機方案儲存鍵（單機版替代原線上 presets/* API） */
export const PRESETS_STORAGE_KEY = 'ro-survivors.presets.v1';

/** 方案快照資料（對齊原作 v9 回傳之 v: 1 精簡結構） */
export interface LoadoutPresetData {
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
  readonly slot: 0 | 1 | 2;
  readonly name: string | null;
  readonly at: number;
  readonly data: LoadoutPresetData;
}

/** 全角色方案映射表（charId -> 3 格陣列） */
export type PresetsByCharacter = Readonly<Record<string, readonly (LoadoutPresetSlot | null)[]>>;

/** 套用方案時的外部上下文（他角裝備與寵物／染料驗證） */
export interface ApplyPresetContext {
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
