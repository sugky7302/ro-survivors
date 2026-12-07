import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { TranslateService } from '@shared/lib/i18n';
import { APP_BUILD_INFO } from '@shared/ui';
import { MenuAudio } from '@features/settings';
import { AutoBackupService, requestPersistentStorage } from '@features/auto-backup';
import { APP_BUILD } from '@app/build-info';
import { bootstrapPwa } from './pwa/bootstrap-pwa';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: APP_BUILD_INFO, useValue: APP_BUILD },
    provideAppInitializer(bootstrapPwa),
    provideAppInitializer(() => {
      const audio = inject(MenuAudio);
      const route = inject(Router);
      audio.useTrack('title');
      route.events.subscribe((event) => {
        if (!(event instanceof NavigationEnd)) return;
        const page = event.urlAfterRedirects.split(/[?#]/)[0];
        audio.useTrack(page === '/town' ? 'prontera' : page === '/' || page === '/characters' ? 'title' : null);
      });
    }),
    // 啟動前先載入玩家設定的語系，避免畫面先以預設語系閃現。
    provideAppInitializer(() => inject(TranslateService).initialize()),
    // 原作沒有的新功能：要求永久儲存（不清除 localStorage）並啟動自動備份排程。
    provideAppInitializer(() => {
      // inject() 必須在同步的注入內容中取得（await 之後就沒有注入內容了）。
      const backup = inject(AutoBackupService);
      void requestPersistentStorage().then(() => backup.start());
    }),
  ],
};
