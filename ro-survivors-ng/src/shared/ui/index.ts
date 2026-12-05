/**
 * shared/ui 公開 API（視窗、按鈕、頁籤、通用覆蓋層宿主與介面縮放工具）。
 */
export { RoWindowComponent } from './ro-window';
export {
  RoButtonDirective,
  type RoButtonSize,
  type RoButtonVariant,
} from './ro-button';
export { RoTabsComponent, type RoTabItem } from './ro-tabs';
export {
  DEFAULT_TOAST_DURATION_MS,
  MAX_UI_SCALE,
  MIN_UI_SCALE,
  OverlayHostComponent,
  OverlayService,
  applyTouchMode,
  applyUiScale,
  clampTooltipPosition,
  type ActiveDialogEntry,
  type DialogAction,
  type DialogRequest,
  type LoadingState,
  type ToastItem,
  type ToastRequest,
  type ToastTone,
  type TooltipRequest,
} from './overlay';
