export {
  CLICK_NPC_RADIUS, CLICK_ARRIVE_RADIUS, CLICK_NPC_STOP_FACTOR, type ClickTarget,
  type ClickTargetInput, computeClickTarget, computeClickPath,
} from '@game/stages';
export { advanceClickPath } from '@shared/lib/walk-grid';
export { MOUSE_FOLLOW_INTERVAL, stepMouseFollow } from '@shared/lib/click-move';
