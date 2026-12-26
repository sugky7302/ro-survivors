import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

declare const ngDevMode: boolean | undefined;

// Angular 的正式建置將 ngDevMode 定義為 false，連同此分支移除試玩入口與其模組。
const startup = (typeof ngDevMode === 'undefined' || ngDevMode) &&
  /^\/dev\/gunpowder-bash(?:\/|$)/.test(location.pathname)
  ? import('./app/gunpowder-bash-trial').then(module => module.launchGunpowderBashTrial())
  : (typeof ngDevMode === 'undefined' || ngDevMode) && /^\/dev\/assassin-talents(?:\/|$)/.test(location.pathname)
    ? import('./app/assassin-talents-trial').then(module => module.launchAssassinTalentsTrial())
    : bootstrapApplication(App, appConfig);
startup.catch((err) => console.error(err));
