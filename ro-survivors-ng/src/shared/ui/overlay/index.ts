export type {
  DialogAction,
  DialogRequest,
  LoadingState,
  ToastItem,
  ToastRequest,
  ToastTone,
  TooltipRequest,
} from './overlay.types';

export {
  DEFAULT_TOAST_DURATION_MS,
  MAX_UI_SCALE,
  MIN_UI_SCALE,
  OverlayService,
  applyTouchMode,
  applyUiScale,
  clampTooltipPosition,
  type ActiveDialogEntry,
} from './overlay-state';

export { OverlayHostComponent } from './overlay-host.component';
export type { QualityTooltipContent, TooltipDetails } from './overlay.types';
