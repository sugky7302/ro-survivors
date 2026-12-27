import { inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, type Route } from '@angular/router';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { APP_BUILD_INFO } from '@web/ui/controls';
import { GunpowderBashTrialPage, resetTrial, START_PATH } from '@web/pages/gunpowder-bash-trial';
import { APP_BUILD } from '@web/app/build-info';
import { App } from './app';
import { routes } from './app.routes';

/** 只在開發模式的試玩網址啟動。正式應用的備份、帳號儲存與 PWA 啟動程序不會載入。 */
export function launchGunpowderBashTrial() {
  const values = new Map<string, string>();
  const storage: StoragePort = {
    keys: () => [...values.keys()],
    read: key => values.get(key) ?? null,
    write: (key, value) => { values.set(key, value); },
    remove: key => { values.delete(key); },
  };
  resetTrial(storage);
  const battle = routes.find(route => route.path === 'battle')!;
  const battleTrial: Route = { ...battle, path: START_PATH + '/battle', data: { gunpowderBashTrial: true } };
  return bootstrapApplication(App, {
    providers: [
      provideBrowserGlobalErrorListeners(),
      provideRouter([
        { path: START_PATH, component: GunpowderBashTrialPage },
        battleTrial,
        { path: '**', redirectTo: START_PATH },
      ]),
      { provide: APP_BUILD_INFO, useValue: APP_BUILD },
      { provide: LOCAL_STORAGE_PORT, useValue: storage },
      provideAppInitializer(async () => {
        const translate = inject(TranslateService);
        await translate.initialize();
        await translate.preloadDomains(['talent', 'title']);
      }),
    ],
  });
}
