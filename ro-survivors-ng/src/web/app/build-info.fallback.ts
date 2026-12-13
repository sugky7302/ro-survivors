import type { AppBuildInfo } from '@web/ui/controls';

/**
 * 尚未執行 scripts/write-build-info.mjs 產生 build-info.generated.ts 時之開發期備援值。
 * Web 啟動入口在正式切換版本產生檔前使用此值。
 */
export const APP_BUILD: AppBuildInfo = {
  date: '1970-01-01T00:00:00.000Z',
  commit: 'dev',
};
