import type { Routes } from '@angular/router';
import { TownComponent } from './ui/town.component';

/**
 * 普隆德拉廣場路由。由 app.routes.ts 組裝（`...PLAZA_ROUTES`）。
 * 路由 'town'。
 */
export const PLAZA_ROUTES: Routes = [{ path: 'town', component: TownComponent }];
