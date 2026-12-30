import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { TranslateService } from '@web/adapters/locale';
import { APP_BUILD_INFO } from '@web/ui/controls';
import { MenuAudio } from '@web/adapters/settings';
import { AutoBackupService, requestPersistentStorage } from '@web/adapters/auto-backup';
import { APP_BUILD } from '@web/app/build-info';
import { bootstrapPwa } from './pwa/bootstrap-pwa';
import { ROOM_TRIAL } from '@web/shared/room-trial';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: APP_BUILD_INFO, useValue: APP_BUILD },
    provideAppInitializer(() => ROOM_TRIAL ? undefined : bootstrapPwa()),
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
    // 啟動前只預載全域語系檔，並保留尚未遷移的舊翻譯。
    provideAppInitializer(() => inject(TranslateService).initialize()),
    // 原作沒有的新功能：要求永久儲存（不清除 localStorage）並啟動自動備份排程。
    provideAppInitializer(() => {
      // inject() 必須在同步的注入內容中取得（await 之後就沒有注入內容了）。
      if (ROOM_TRIAL) return;
      const backup = inject(AutoBackupService);
      void requestPersistentStorage().then(() => backup.start());
    }),
  ],
};
