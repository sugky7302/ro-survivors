import { inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { APP_BUILD } from '@web/app/build-info';
import { OFFICIAL_TRIAL_PATH, OfficialTalentsTrialBattle, OfficialTalentsTrialPage, spawnOfficialTrialMonsters } from '@web/pages/official-talents-trial';
import { APP_BUILD_INFO } from '@web/ui/controls';
import { App } from './app';
import { routes } from './app.routes';

/** 只在開發入口啟動。整個試玩應用不執行正式應用的存檔與備份初始化。 */
export function launchOfficialTalentsTrial() {
  const values = new Map<string, string>();
  const storage: StoragePort = {
    keys: () => [...values.keys()],
    read: key => values.get(key) ?? null,
    write: (key, value) => { values.set(key, value); },
    remove: key => { values.delete(key); },
  };
  const battle = routes.find(route => route.path === 'battle')!;
  return bootstrapApplication(App, {
    providers: [
      provideBrowserGlobalErrorListeners(),
      provideRouter([
        { path: OFFICIAL_TRIAL_PATH, component: OfficialTalentsTrialPage },
        {
          path: OFFICIAL_TRIAL_PATH + '/battle', component: OfficialTalentsTrialBattle,
          children: [{ ...battle, path: '', data: { prepareTrialBattle: spawnOfficialTrialMonsters } }],
        },
        { path: '**', redirectTo: OFFICIAL_TRIAL_PATH },
      ]),
      { provide: APP_BUILD_INFO, useValue: APP_BUILD },
      { provide: LOCAL_STORAGE_PORT, useValue: storage },
      provideAppInitializer(async () => {
        const translate = inject(TranslateService);
        await translate.initialize();
        await translate.preloadDomains(['talent', 'title', 'job']);
      }),
    ],
  });
}
