import { inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';
import { APP_BUILD_INFO } from '@web/ui/controls';
import { WIZARD_TRIAL_PATH, WizardTalentsTrialPage } from '@web/pages/wizard-talents-trial';
import { APP_BUILD } from '@web/app/build-info';
import { App } from './app';
import { routes } from './app.routes';

/** 獨立啟動開發試玩，讓正式角色儲存及備份排程留在一般應用。 */
export function launchWizardTalentsTrial() {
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
        { path: WIZARD_TRIAL_PATH, component: WizardTalentsTrialPage },
        { ...battle, path: WIZARD_TRIAL_PATH + '/battle', data: { wizardTalentsTrial: true } },
        { path: '**', redirectTo: WIZARD_TRIAL_PATH },
      ]),
      { provide: APP_BUILD_INFO, useValue: APP_BUILD },
      { provide: LOCAL_STORAGE_PORT, useValue: storage },
      provideAppInitializer(async () => {
        const translate = inject(TranslateService);
        await translate.initialize();
        await translate.preloadDomains(['talent', 'title', 'battle']);
      }),
    ],
  });
}
