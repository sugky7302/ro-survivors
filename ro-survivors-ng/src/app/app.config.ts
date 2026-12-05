import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@shared/lib/i18n';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // 啟動前先載入玩家設定的語系，避免畫面先以預設語系閃現。
    provideAppInitializer(() => inject(TranslateService).initialize()),
  ],
};
