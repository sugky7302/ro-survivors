import { InjectionToken } from '@angular/core';

/**
 * 建置時從重寫分支歷史解析的版本與提交識別碼。
 * 脫離應用程式注入環境時使用開發版值。
 */
export interface AppBuildInfo {
  readonly version?: string;
  /** 直接啟動開發環境時可讀取舊備援格式。版本標籤使用開發版號。 */
  readonly date?: string;
  readonly commit: string;
}

const DEVELOPMENT_VERSION = '0.1.0';

export const DEFAULT_APP_BUILD_INFO: AppBuildInfo = {
  version: DEVELOPMENT_VERSION,
  commit: 'dev',
};

export const APP_BUILD_INFO = new InjectionToken<AppBuildInfo>('APP_BUILD_INFO', {
  providedIn: 'root',
  factory: () => DEFAULT_APP_BUILD_INFO,
});

/** 格式化標題畫面、設定與聊天紀錄共用的版本標籤。 */
export function formatAppVersion(info: AppBuildInfo): string {
  return `v${info.version ?? DEVELOPMENT_VERSION} · ${info.commit}`;
}
