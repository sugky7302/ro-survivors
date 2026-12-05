import { Routes } from '@angular/router';

// 路由路徑固定，見 docs/architecture.md。頁面一律延遲載入。
export const routes: Routes = [
  { path: 'town', loadComponent: () => import('@pages/plaza').then((m) => m.TownComponent) },
  {
    path: 'talents',
    loadComponent: () =>
      import('@pages/talent-calculator').then((m) => m.TalentCalculatorPageComponent),
  },
];
