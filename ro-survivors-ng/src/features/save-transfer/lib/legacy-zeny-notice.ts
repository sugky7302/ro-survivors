import { inject } from '@angular/core';
import { takeLegacyZenyNotice } from '@entities/account-stash';
import { TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { OverlayService } from '@shared/ui';

/** 取得可在遊戲入口及匯入後呼叫的通知函式。提示確認與貨幣遷移共用帳號資料。 */
export function injectLegacyZenyNotice(): () => void {
  const storage = inject(LOCAL_STORAGE_PORT);
  const i18n = inject(TranslateService);
  const overlay = inject(OverlayService);
  return () => {
    try {
      const notice = takeLegacyZenyNotice(storage);
      if (notice) overlay.showToast({
        text: i18n.translate('global.legacyZenyConverted', {
          zeny: notice.zeny.toLocaleString(i18n.locale()),
          kafra: notice.kafra.toLocaleString(i18n.locale()),
        }),
        durationMs: 10_000,
      });
    } catch {
      // 通知確認失敗時由下次進入重試，原有存檔錯誤仍由各入口處理。
    }
  };
}
