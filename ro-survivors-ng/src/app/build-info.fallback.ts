import type { AppBuildInfo } from '@shared/ui';

/**
 * 尚未執行 scripts/write-build-info.mjs 產生 build-info.generated.ts 時之開發期備援值。
 * 由 tsconfig.json 的 @app/build-info 路徑備援載入，確保乾淨工作樹直接執行 ng test 與架構檢查也能通過。
 */
export const APP_BUILD: AppBuildInfo = {
  date: '1970-01-01T00:00:00.000Z',
  commit: 'dev',
};
