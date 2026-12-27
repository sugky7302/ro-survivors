import { inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, type Route } from '@angular/router';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { APP_BUILD_INFO } from '@web/ui/controls';
import { ASSASSIN_TRIAL_PATH, AssassinTalentsTrialPage, resetAssassinTrial } from '@web/pages/assassin-talents-trial';
import { APP_BUILD } from '@web/app/build-info';
import { App } from './app';
import { routes } from './app.routes';

/** 啟動隔離的試玩應用。角色、設定與續玩進度均保留於同一分頁的記憶體。 */
export function launchAssassinTalentsTrial() {
  const values = new Map<string, string>();
  const storage: StoragePort = {
    keys: () => [...values.keys()],
    read: key => values.get(key) ?? null,
    write: (key, value) => { values.set(key, value); },
    remove: key => { values.delete(key); },
  };
  resetAssassinTrial(storage);
  const battle = routes.find(route => route.path === 'battle')!;
  const battleTrial: Route = { ...battle, path: ASSASSIN_TRIAL_PATH + '/battle', data: { assassinTrial: true } };
  return bootstrapApplication(App, {
    providers: [
      provideBrowserGlobalErrorListeners(),
      provideRouter([
        { path: ASSASSIN_TRIAL_PATH, component: AssassinTalentsTrialPage },
        battleTrial,
        { path: '**', redirectTo: ASSASSIN_TRIAL_PATH },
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
