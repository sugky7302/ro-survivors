import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

declare const ngDevMode: boolean | undefined;

// 條件直接包住動態匯入，讓正式建置在切分模組前消除整個試玩分支。
const startup = typeof ngDevMode === 'undefined' || ngDevMode
  ? /^\/dev\/official-talents(?:\/|$)/.test(location.pathname)
    ? import('./app/official-talents-trial').then(module => module.launchOfficialTalentsTrial())
    : /^\/dev\/(?:gunpowder-bash|knight-talents)(?:\/|$)/.test(location.pathname)
      ? import('./app/gunpowder-bash-trial').then(module => module.launchGunpowderBashTrial(location.pathname.startsWith('/dev/knight-talents')))
      : /^\/dev\/assassin-talents(?:\/|$)/.test(location.pathname)
        ? import('./app/assassin-talents-trial').then(module => module.launchAssassinTalentsTrial())
        : /^\/dev\/wizard-talents(?:\/|$)/.test(location.pathname)
          ? import('./app/wizard-talents-trial').then(module => module.launchWizardTalentsTrial())
          : bootstrapApplication(App, appConfig)
  : bootstrapApplication(App, appConfig);
startup.catch((err) => console.error(err));
