import { DEFAULT_AUDIO_CONFIG, type AudioConfig } from '@web/adapters/audio';
import type { NumberDisplay } from '@web/shared/number-format';

export const SETTINGS_KEY = 'ro-survivors:settings';

export const DAMAGE_NUMBER_SCALES = [0.8, 1.2, 1.5, 1.8] as const;
export const UI_SCALES = [0, 0.8, 0.9, 1, 1.15, 1.35, 1.55] as const;
export const FRAME_RATES = [30, 60, 120] as const;
export const COLOR_THEMES = ['system', 'light', 'dark'] as const;
/** 外觀偏好。system 會在系統配色改變時即時更新。 */
export type ColorTheme = (typeof COLOR_THEMES)[number];

export const QUALITY_OPTIONS = ['high', 'mid', 'low'] as const;

/** 表示設定畫面可選的品質等級。 */
type Quality = (typeof QUALITY_OPTIONS)[number];
/** 本機遊戲偏好。缺少的欄位由 normalizePreferences 補上預設值。 */
export interface PlayerPreferences extends AudioConfig {
  readonly colorTheme: ColorTheme;
  readonly damageNumberScale: (typeof DAMAGE_NUMBER_SCALES)[number];
  readonly damageNumbers: boolean;
  readonly straightNumbers: boolean;
  /** 多段技能只顯示頭頂的累加統計，不再逐擊各跳一個數字（減少畫面雜亂）。 */
  readonly comboSummaryOnly: boolean;
  readonly numberDisplay: NumberDisplay;
  readonly screenShake: boolean;
  readonly cumulativeHitPitch: boolean;
  readonly criticalScreenShake: boolean;
  readonly criticalVibration: boolean;
  readonly autoPause: boolean;
  /** 局外設定：戰鬥中升級時自動選卡（優先重點技能，否則隨機）。 */
  readonly autoPickCards: boolean;
  /** 局外設定：自動選取相容的寶箱獎勵，需要替換時仍手動選擇。 */
  readonly autoOpenChests: boolean;
  /** 局外設定：掉落只顯示簡短通知，獎勵照常入袋。 */
  readonly compactDrops: boolean;
  readonly uiScale: (typeof UI_SCALES)[number];
  readonly fxOpacity: number;
  readonly fxQuality: Quality;
  readonly resolution: Quality;
  readonly fpsCap: boolean;
  readonly fpsLimit: (typeof FRAME_RATES)[number];
  readonly weatherFx: boolean;
  readonly gamepad: boolean;
  readonly cheatsEnabled: boolean;
  /** 擴充內容開關（遊戲設定預設開啟，舊存檔缺欄位時視為開啟；模擬器仍預設關閉）。 */
  readonly expandedContent: boolean;
}

// 來源：build/soul_linker-JI7_ZzFw.js 的 Vv，以及 build/main-B5fPZH1M.js 的 LA。
export const DEFAULT_PREFERENCES: PlayerPreferences = {
  ...DEFAULT_AUDIO_CONFIG,
  colorTheme: 'system',
  damageNumberScale: 1.2,
  damageNumbers: true,
  straightNumbers: false,
  comboSummaryOnly: false,
  numberDisplay: 'compact',
  screenShake: true,
  cumulativeHitPitch: true,
  criticalScreenShake: true,
  criticalVibration: true,
  autoPause: true,
  autoPickCards: false,
  autoOpenChests: false,
  compactDrops: false,
  uiScale: 0,
  fxOpacity: 1,
  fxQuality: 'high',
  resolution: 'high',
  fpsCap: false,
  fpsLimit: 60,
  weatherFx: true,
  gamepad: true,
  cheatsEnabled: true,
  expandedContent: true,
};

/** 原作廣場與戰鬥共用上限。0 代表使用瀏覽器的渲染頻率。 */
export function resolveFpsLimit(preferences: Pick<PlayerPreferences, 'fpsCap' | 'fpsLimit'>): number {
  return preferences.fpsCap ? preferences.fpsLimit : 0;
}

const RESET_FIELDS = {
  sound: ['master', 'music', 'sfx', 'ambient', 'ui', 'muted', 'muteHidden', 'cumulativeHitPitch'],
  graphics: ['colorTheme', 'fxOpacity', 'fxQuality', 'resolution', 'fpsCap', 'fpsLimit', 'weatherFx'],
  game: [
    'damageNumbers', 'damageNumberScale', 'straightNumbers', 'comboSummaryOnly', 'numberDisplay', 'screenShake', 'criticalScreenShake',
    'criticalVibration',
    'autoPause', 'autoPickCards', 'autoOpenChests', 'compactDrops', 'uiScale', 'expandedContent', 'cheatsEnabled',
  ],
  controls: ['gamepad'],
  lang: [],
} as const satisfies Record<string, readonly (keyof PlayerPreferences)[]>;
/** 限定可分別重設的設定分頁。 */
export type SettingsTab = keyof typeof RESET_FIELDS;

/** 套用指定分頁的預設值並保留其他選項。 */
export function resetSettingsTab(tab: SettingsTab): Partial<PlayerPreferences> {
  return Object.fromEntries(RESET_FIELDS[tab].map((key) => [key, DEFAULT_PREFERENCES[key]]));
}

/** 保留可辨識的偏好，並用預設值補齊舊存檔或無效欄位。 */
export function normalizePreferences(
  data: Readonly<Record<string, unknown>> = {},
): PlayerPreferences {
  const defaults = DEFAULT_PREFERENCES;
  const number = (key: keyof PlayerPreferences, min: number, max: number): number => {
    const value = data[key];
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.min(max, Math.max(min, value))
      : Number(defaults[key]);
  };
  const bool = (key: keyof PlayerPreferences): boolean =>
    typeof data[key] === 'boolean' ? Boolean(data[key]) : Boolean(defaults[key]);
  const select = <T>(key: keyof PlayerPreferences, options: readonly T[], fallback: T): T =>
    options.find((value) => value === data[key]) ?? fallback;
  return {
    master: number('master', 0, 1),
    music: number('music', 0, 1),
    sfx: number('sfx', 0, 1),
    ambient: number('ambient', 0, 1),
    ui: number('ui', 0, 1),
    muted: bool('muted'),
    muteHidden: bool('muteHidden'),
    colorTheme: select('colorTheme', COLOR_THEMES, defaults.colorTheme),
    damageNumberScale: select('damageNumberScale', DAMAGE_NUMBER_SCALES, defaults.damageNumberScale),
    damageNumbers: bool('damageNumbers'),
    straightNumbers: bool('straightNumbers'),
    comboSummaryOnly: bool('comboSummaryOnly'),
    numberDisplay: select('numberDisplay', ['compact', 'raw'], defaults.numberDisplay),
    screenShake: bool('screenShake'),
    cumulativeHitPitch: bool('cumulativeHitPitch'),
    criticalScreenShake: bool('criticalScreenShake'),
    criticalVibration: bool('criticalVibration'),
    autoPause: bool('autoPause'),
    autoPickCards: bool('autoPickCards'),
    autoOpenChests: bool('autoOpenChests'),
    compactDrops: bool('compactDrops'),
    uiScale: select('uiScale', UI_SCALES, 0),
    fxOpacity: number('fxOpacity', 0.1, 1),
    fxQuality: select('fxQuality', QUALITY_OPTIONS, 'high'),
    resolution: select('resolution', QUALITY_OPTIONS, 'high'),
    fpsCap: bool('fpsCap'),
    fpsLimit: select('fpsLimit', FRAME_RATES, 60),
    weatherFx: bool('weatherFx'),
    gamepad: bool('gamepad'),
    cheatsEnabled: bool('cheatsEnabled'),
    expandedContent: bool('expandedContent'),
  };
}
