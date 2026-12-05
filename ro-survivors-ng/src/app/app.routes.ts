import { Routes } from '@angular/router';

// 路由路徑固定，見 docs/architecture.md。頁面一律延遲載入。
export const routes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('@pages/title').then((m) => m.TitlePageComponent) },
  {
    path: 'characters',
    loadComponent: () => import('@pages/character-select').then((m) => m.CharactersComponent),
  },
  { path: 'battle', loadComponent: () => import('@pages/battle').then((m) => m.BattlePage) },
  { path: 'town', loadComponent: () => import('@pages/plaza').then((m) => m.TownComponent) },
  {
    path: 'talents',
    loadComponent: () =>
      import('@pages/talent-calculator').then((m) => m.TalentCalculatorPageComponent),
  },
  { path: 'credits', loadComponent: () => import('@pages/credits').then((m) => m.CreditsPage) },
  { path: 'legal', loadComponent: () => import('@pages/legal').then((m) => m.LegalPage) },
  { path: '**', redirectTo: '' },
];
