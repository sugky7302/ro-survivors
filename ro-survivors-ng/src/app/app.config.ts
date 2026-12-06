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
  ],
};
