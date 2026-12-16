import { inject } from '@angular/core';
import { type ResolveFn, type Routes } from '@angular/router';
import { TranslateService, type TranslationDomain } from '@web/adapters/locale';

/** 等待路由所需的語系領域。 */
function preloadTranslations(...domains: TranslationDomain[]): ResolveFn<void> {
  return () => inject(TranslateService).preloadDomains(domains);
}

// 路由路徑固定，見 docs/architecture.md。頁面一律延遲載入。
export const routes: Routes = [
  { path: '', pathMatch: 'full', resolve: { translations: preloadTranslations('title') }, loadComponent: () => import('@web/pages/title').then((m) => m.TitlePageComponent) },
  {
    path: 'characters',
    resolve: { translations: preloadTranslations('character', 'settings', 'skill', 'title', 'job', 'equipment', 'attribute') },
    loadComponent: () => import('@web/pages/character-select').then((m) => m.CharactersComponent),
  },
  { path: 'battle', resolve: { translations: preloadTranslations('battle', 'hud', 'skill', 'monster', 'settings', 'equipment', 'card', 'chat') }, loadComponent: () => import('@web/pages/battle').then((m) => m.BattlePage) },
  // 城鎮會開角色視窗（卡片、背包等分頁），所以一併預先載入 character 領域。
  { path: 'town', resolve: { translations: preloadTranslations('plaza', 'npc', 'pet', 'skill', 'character', 'settings') }, loadComponent: () => import('@web/pages/plaza').then((m) => m.TownComponent) },
  {
    path: 'training-ground',
    resolve: { translations: preloadTranslations('training', 'job', 'skill', 'talent', 'attribute', 'monster', 'equipment', 'card', 'battle', 'hud', 'chat') },
    loadComponent: () => import('@web/pages/training-ground').then((m) => m.TrainingGroundPage),
  },
  {
    path: 'boss-practice',
    resolve: { translations: preloadTranslations('training', 'job', 'skill', 'talent', 'attribute', 'monster', 'equipment', 'card', 'battle', 'hud', 'chat') },
    loadComponent: () => import('@web/pages/boss-practice').then((m) => m.BossPracticePage),
  },
  {
    path: 'talents',
    resolve: { translations: preloadTranslations('talent', 'job', 'skill') },
    loadComponent: () =>
      import('@web/pages/talent-calculator').then((m) => m.TalentCalculatorPageComponent),
  },
  { path: 'credits', resolve: { translations: preloadTranslations('title') }, loadComponent: () => import('@web/pages/credits').then((m) => m.CreditsPage) },
  { path: 'legal', resolve: { translations: preloadTranslations('title') }, loadComponent: () => import('@web/pages/legal').then((m) => m.LegalPage) },
  { path: '**', redirectTo: '' },
];
