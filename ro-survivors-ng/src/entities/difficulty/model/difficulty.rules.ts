/**
 * 難度設定純規則函式：滑桿上限、正規化、簡易預設、Tier 3 詞條計數／位元編碼／縮放與獎勵倍率公式。
 * 來源對齊：main-B5fPZH1M.js (RT, Cu, kN, xN, Eu, BT, DT, Dr, Sn)
 */

import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_PACE_OPTIONS,
  DIFFICULTY_PICK_RANGE,
  DIFFICULTY_SLIDERS,
  EASY_DIFFICULTY_PRESET,
  MAX_SOLO_REWARD_MULT,
  TIER3_MODIFIERS,
  TIER3_MODIFIER_STEP_BONUS,
} from './data/difficulty.data';
import type {
  BinaryFlag,
  DifficultyConfig,
  DifficultyPace,
  DifficultySliderDefinition,
  DifficultySliderKey,
} from './types';

/** 取得滑桿在單機或多人模式下的最大值（對應 bundle RT） */
export function getSliderMax(slider: DifficultySliderDefinition, solo: boolean): number {
  return solo ? slider.soloMax : slider.max;
}

/** 依鍵值查詢滑桿定義 */
export function getSliderByKey(key: DifficultySliderKey): DifficultySliderDefinition | undefined {
  return DIFFICULTY_SLIDERS.find((slider) => slider.key === key);
}

/** 計算已啟用的 Tier 3 詞條數量（0..4，對應 bundle Cu） */
export function countTier3Modifiers(config: Partial<DifficultyConfig>): number {
  return (
    (config.bossUp === 1 ? 1 : 0) +
    (config.revenge === 1 ? 1 : 0) +
    (config.totem === 1 ? 1 : 0) +
    (config.caster === 1 ? 1 : 0)
  );
}

/** 將已啟用的 Tier 3 詞條編碼為 4-bit 遮罩（0..15，對應 bundle kN） */
export function encodeTier3ModifierMask(config: Partial<DifficultyConfig>): number {
  return (
    (config.bossUp === 1 ? 1 : 0) |
    (config.revenge === 1 ? 2 : 0) |
    (config.totem === 1 ? 4 : 0) |
    (config.caster === 1 ? 8 : 0)
  );
}

/** 清除全部 Tier 3 詞條旗標（對應 bundle xN） */
export function clearTier3Modifiers(config: DifficultyConfig): DifficultyConfig {
  return {
    ...config,
    bossUp: 0,
    revenge: 0,
    totem: 0,
    caster: 0,
  };
}

/** 依已啟用 Tier 3 詞條數量放大基準數值（每個詞條 +20% 並無條件進位，對應 bundle Eu） */
export function scaleByTier3Modifiers(baseValue: number, modifierCount: number): number {
  const safeCount = Math.max(0, Math.trunc(modifierCount));
  return Math.ceil(baseValue * (1 + TIER3_MODIFIER_STEP_BONUS * safeCount));
}

/** 套用簡易模式滑桿預設值並正規化 easy 旗標（對應 bundle BT） */
export function applyEasyPreset(config: DifficultyConfig): DifficultyConfig {
  return {
    ...config,
    ...EASY_DIFFICULTY_PRESET,
    easy: config.easy === 1 ? 1 : 0,
  };
}

/**
 * 計算基礎獎勵倍率（對應 bundle DT）。
 * - 5 滑桿皆為 min 時 = 1.0
 * - 5 滑桿皆達 max 時 = 2.0
 * - 單機模式 5 滑桿皆達 soloMax 時 = MAX_SOLO_REWARD_MULT (2.5)
 */
export function calculateBaseRewardMult(config: DifficultyConfig): number {
  const weightPerSlider = 1 / DIFFICULTY_SLIDERS.length;
  let mult = 1;
  for (const slider of DIFFICULTY_SLIDERS) {
    const val = config[slider.key];
    const baseSpan = slider.max - slider.min;
    if (baseSpan > 0) {
      const clampedBase = Math.max(slider.min, Math.min(val, slider.max));
      mult += (weightPerSlider * (clampedBase - slider.min)) / baseSpan;
    }
    if (val > slider.max) {
      const soloSpan = slider.soloMax - slider.max;
      if (soloSpan > 0) {
        const clampedSolo = Math.min(val, slider.soloMax);
        mult +=
          (weightPerSlider * (MAX_SOLO_REWARD_MULT - 2) * (clampedSolo - slider.max)) / soloSpan;
      }
    }
  }
  return mult;
}

/**
 * 計算套用倍速懲罰後的最終掉落倍率（對應 bundle Dr）。
 * pace = 1 -> 100%，pace = 2 -> 50%，pace = 3 -> 33.3%。
 */
export function calculateFinalDropMult(config: DifficultyConfig): number {
  const rawPace = Number(config.pace);
  const pace = DIFFICULTY_PACE_OPTIONS.includes(rawPace as DifficultyPace) ? rawPace : 1;
  return calculateBaseRewardMult(config) / pace;
}

/**
 * 正規化並夾限難度設定物件（對應 bundle Sn）。
 * - `solo = true` 時允許滑桿至 `soloMax` 且保留合法 `pace` (1/2/3)；
 * - `solo = false` 時夾限至 `max` 且 `pace` 強制為 1；
 * - 若 `easy === 1`，全部 Tier 3 詞條會自動歸零。
 */
export function normalizeDifficulty(
  raw: Partial<Record<string, unknown>> | null | undefined,
  solo: boolean = true,
): DifficultyConfig {
  const source: Record<string, unknown> = { ...DEFAULT_DIFFICULTY, ...(raw ?? {}) };
  const result: {
    count: number;
    damage: number;
    hp: number;
    speed: number;
    events: number;
    pace?: DifficultyPace;
    pick?: number;
    bank?: BinaryFlag;
    easy?: BinaryFlag;
    bossUp?: BinaryFlag;
    revenge?: BinaryFlag;
    totem?: BinaryFlag;
    caster?: BinaryFlag;
  } = {
    count: DEFAULT_DIFFICULTY.count,
    damage: DEFAULT_DIFFICULTY.damage,
    hp: DEFAULT_DIFFICULTY.hp,
    speed: DEFAULT_DIFFICULTY.speed,
    events: DEFAULT_DIFFICULTY.events,
  };

  for (const slider of DIFFICULTY_SLIDERS) {
    const n = Number(source[slider.key]);
    const upper = getSliderMax(slider, solo);
    result[slider.key] = Number.isFinite(n) ? Math.min(upper, Math.max(slider.min, n)) : slider.min;
  }

  if (source['pick'] !== undefined) {
    const pickNum = Number(source['pick']);
    result.pick = Number.isFinite(pickNum)
      ? Math.min(DIFFICULTY_PICK_RANGE.max, Math.max(DIFFICULTY_PICK_RANGE.min, pickNum))
      : DIFFICULTY_PICK_RANGE.min;
  }

  if (source['bank'] !== undefined) {
    result.bank = source['bank'] === 1 ? 1 : 0;
  }
  if (source['easy'] !== undefined) {
    result.easy = source['easy'] === 1 ? 1 : 0;
  }
  if (source['pace'] !== undefined) {
    const paceNum = Number(source['pace']);
    result.pace =
      solo && DIFFICULTY_PACE_OPTIONS.includes(paceNum as DifficultyPace)
        ? (paceNum as DifficultyPace)
        : 1;
  }

  for (const mod of TIER3_MODIFIERS) {
    if (source[mod.key] !== undefined) {
      result[mod.key] = source[mod.key] === 1 && result.easy !== 1 ? 1 : 0;
    }
  }

  return result;
}
