import { InjectionToken } from '@angular/core';

/**
 * 應用程式版本建置資訊（對齊原作 main-B5fPZH1M.js 的 Z$ / RM）。
 * 實際版本字串於 app.config.ts 注入，避免寫死於頁面或選項元件。
 */
export interface AppBuildInfo {
  readonly date: string;
  readonly commit: string;
}

export const DEFAULT_APP_BUILD_INFO: AppBuildInfo = {
  date: '1970-01-01T00:00:00.000Z',
  commit: 'dev',
};

export const APP_BUILD_INFO = new InjectionToken<AppBuildInfo>('APP_BUILD_INFO', {
  providedIn: 'root',
  factory: () => DEFAULT_APP_BUILD_INFO,
});

/** 標題頁 #sp-version 格式（原作：`v${date.slice(0,10).replaceAll("-",".")} · ${commit}`）。 */
export function formatSplashVersion(info: AppBuildInfo): string {
  return `v${info.date.slice(0, 10).replaceAll('-', '.')} · ${info.commit}`;
}

/** 選項視窗 #opt-version 內容（原作：短日期時間 · commit）。 */
export function formatOptionsVersion(info: AppBuildInfo, locale: string): string {
  const formatted = new Date(info.date).toLocaleString(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  return `${formatted} · ${info.commit}`;
}
