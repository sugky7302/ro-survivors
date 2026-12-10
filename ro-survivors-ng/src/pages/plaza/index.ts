export { TownRouteComponent as TownComponent } from './ui/town-route.component';
export { PlazaHudComponent } from './ui/plaza-hud.component';
export { PLAZA_ROUTES } from './plaza.routes';
export { TownEngine, applyMovement, clampToPlaza, nearestNpc, plazaCenter, resolveWalkable } from './model/town-engine';
export type { PlazaPoint, TownCameraState } from './model/town-engine';
export {
  NPC_CLICK_DISTANCE,
  NPC_INTERACTION_DISTANCE,
  PLAZA_MAP_ID,
  PLAZA_NPCS,
  PLAZA_START,
  plazaNpc,
} from './model/npc-registry';
export type { PlazaNpc } from './model/npc-registry';
