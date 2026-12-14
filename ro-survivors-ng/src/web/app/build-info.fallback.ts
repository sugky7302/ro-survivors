import type { AppBuildInfo } from '@web/ui/controls';

/**
 * 尚未執行 scripts/write-build-info.mjs 產生 build-info.generated.ts 時之開發期備援值。
 * 直接執行 Angular CLI 時，若缺少產生檔，@web/app/build-info 會載入此值。
 */
export const APP_BUILD: AppBuildInfo = {
  date: '1970-01-01T00:00:00.000Z',
  commit: 'dev',
};
