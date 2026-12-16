import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PREFERENCES, FRAME_RATES, normalizePreferences, resetSettingsTab, resolveFpsLimit,
} from './preferences';

describe('本機遊戲偏好', () => {
  it('合併舊欄位並保留合法值，將危險範圍外的值限制在有效區間', () => {
    const input = {
      master: -1,
      music: 0.4,
      ambient: 2,
      uiScale: 1.35,
      gamepad: false,
      chatGeneral: true,
      resolution: 'medium',
    };
    expect(normalizePreferences(input)).toEqual({
      ...DEFAULT_PREFERENCES,
      master: 0,
      music: 0.4,
      ambient: 1,
      uiScale: 1.35,
      gamepad: false,
    });
    expect(normalizePreferences({ fxOpacity: 0, fpsLimit: 31 }).fxOpacity).toBe(0.1);
    expect(normalizePreferences({ fxOpacity: 0, fpsLimit: 31 }).fpsLimit).toBe(60);
  });

  it('分頁重設只還原所屬欄位', () => {
    expect(resetSettingsTab('controls')).toEqual({ gamepad: true });
    expect(resetSettingsTab('lang')).toEqual({});
    const preferences = normalizePreferences({ muted: true, gamepad: false, uiScale: 1.35 });
    expect(normalizePreferences({ ...preferences, ...resetSettingsTab('sound') })).toMatchObject({
      uiScale: 1.35,
      gamepad: false,
      muted: false,
    });
  });

  it('三個打擊回饋開關預設開啟，保留關閉狀態並從各自分頁重設', () => {
    const disabled = { cumulativeHitPitch: false, criticalScreenShake: false, criticalVibration: false };
    expect(normalizePreferences(disabled)).toMatchObject(disabled);
    expect(normalizePreferences()).toMatchObject({
      cumulativeHitPitch: true, criticalScreenShake: true, criticalVibration: true,
    });
    expect(resetSettingsTab('sound')).toMatchObject({ cumulativeHitPitch: true });
    expect(resetSettingsTab('sound')).not.toHaveProperty('criticalVibration');
    expect(resetSettingsTab('game')).toMatchObject({ criticalScreenShake: true, criticalVibration: true });
    expect(resetSettingsTab('game')).not.toHaveProperty('cumulativeHitPitch');
  });

  it('讀取原始數字偏好，並在欄位缺少或無效時使用縮寫', () => {
    expect(normalizePreferences().damageNumberScale).toBe(1.2);
    expect(normalizePreferences({ damageNumberScale: 9 }).damageNumberScale).toBe(1.2);
    expect(normalizePreferences().numberDisplay).toBe('compact');
    expect(normalizePreferences({ numberDisplay: 'raw' }).numberDisplay).toBe('raw');
    expect(normalizePreferences({ numberDisplay: 'unknown' }).numberDisplay).toBe('compact');
  });

  it('依原作開關換算 FPS 上限，停用時回傳不限速', () => {
    expect(resolveFpsLimit(DEFAULT_PREFERENCES)).toBe(0);
    for (const fpsLimit of FRAME_RATES) {
      expect(resolveFpsLimit({ fpsCap: false, fpsLimit })).toBe(0);
      expect(resolveFpsLimit({ fpsCap: true, fpsLimit })).toBe(fpsLimit);
    }
  });

  it('expandedContent 預設開啟、舊存檔缺少該欄位時視為開啟，並可由遊戲分頁重設還原', () => {
    expect(DEFAULT_PREFERENCES.expandedContent).toBe(true);
    expect(normalizePreferences({ damageNumbers: false }).expandedContent).toBe(true);
    expect(normalizePreferences({ expandedContent: false }).expandedContent).toBe(false);
    expect(normalizePreferences({ expandedContent: 'no' }).expandedContent).toBe(true);
    expect(resetSettingsTab('game').expandedContent).toBe(true);
  });
});
