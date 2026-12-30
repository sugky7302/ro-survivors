/**
 * 難度設定本機儲存庫（ro-survivors.difficulty.v1，透過 shared/lib/storage）。
 */

import { inject, Injectable } from '@angular/core';
import {
  DEFAULT_DIFFICULTY, DIFFICULTY_STORAGE_KEY, huntPreference, normalizeDifficulty, type DifficultyConfig,
} from '@game/stages';
import { LOCAL_STORAGE_PORT, readJsonRecord } from '@web/adapters/storage';

/** 管理跨場次的難度偏好。 */
@Injectable({ providedIn: 'root' })
export class DifficultyRepository {
  private readonly storage = inject(LOCAL_STORAGE_PORT);

  /** 讀取開發試玩在記憶體指定的強度。正式出征需改用 load 套用目前的難度選項。 */
  loadTrial(): DifficultyConfig {
    return normalizeDifficulty(readJsonRecord(this.storage, DIFFICULTY_STORAGE_KEY));
  }

  /** 讀取新局偏好。僅在記憶體轉換舊設定，不修改存檔或未完成的場次。 */
  load(solo: boolean = true): DifficultyConfig {
    const normalized = normalizeDifficulty(readJsonRecord(this.storage, DIFFICULTY_STORAGE_KEY), solo);
    return solo ? huntPreference(normalized) : normalized;
  }

  /** 儲存合法的出征偏好，非單機模式仍遵守較低的倍率上限。 */
  save(config: DifficultyConfig, solo: boolean = true): DifficultyConfig {
    const settings = normalizeDifficulty({ ...config }, solo);
    const normalized = solo ? huntPreference(settings) : settings;
    this.storage.write(DIFFICULTY_STORAGE_KEY, JSON.stringify(normalized));
    return normalized;
  }

  /** 重設為預設難度並寫回儲存 */
  reset(): DifficultyConfig {
    const base = normalizeDifficulty({ ...DEFAULT_DIFFICULTY, pace: 1, bank: 0, easy: 0 }, true);
    this.storage.write(DIFFICULTY_STORAGE_KEY, JSON.stringify(base));
    return base;
  }
}
