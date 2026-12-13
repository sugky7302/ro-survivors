/**
 * 難度設定本機儲存庫（ro-survivors.difficulty.v1，透過 shared/lib/storage）。
 */

import { inject, Injectable } from '@angular/core';
import {
  DEFAULT_DIFFICULTY, DIFFICULTY_STORAGE_KEY, normalizeDifficulty, type DifficultyConfig,
} from '@game/stages';
import { LOCAL_STORAGE_PORT, readJsonRecord } from '@web/adapters/storage';

/** 管理跨場次的難度偏好。 */
@Injectable({ providedIn: 'root' })
export class DifficultyRepository {
  private readonly storage = inject(LOCAL_STORAGE_PORT);

  /** 讀取並正規化本機難度設定（單機模式預設開放 soloMax 與倍速） */
  load(solo: boolean = true): DifficultyConfig {
    const raw = readJsonRecord(this.storage, DIFFICULTY_STORAGE_KEY);
    return normalizeDifficulty(raw, solo);
  }

  /** 正規化後寫入本機儲存 */
  save(config: DifficultyConfig, solo: boolean = true): DifficultyConfig {
    const normalized = normalizeDifficulty(config as unknown as Record<string, unknown>, solo);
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
