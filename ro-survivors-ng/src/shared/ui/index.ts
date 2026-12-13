/**
 * shared/ui 公開 API（視窗、按鈕、頁籤、品牌標誌、版本資訊與通用覆蓋層宿主）。
 */
export { RoBrandComponent, RoBrandVariant } from './brand/ro-brand.component';
export {
  APP_BUILD_INFO,
  DEFAULT_APP_BUILD_INFO,
  formatAppVersion,
  type AppBuildInfo,
} from '@web/ui/controls';
export { RoWindowComponent } from './ro-window';
export {
  RoButtonDirective,
  RoButtonSize,
  RoButtonVariant,
} from './ro-button';
export { RoTabsComponent, type RoTabItem } from './ro-tabs';
export { DetailFooterComponent, type DetailFooter } from '@web/ui/controls';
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
  ToastTone,
  type TooltipRequest,
} from './overlay';
export { RoExpeditionWindowComponent } from './ro-expedition-window/ro-expedition-window.component';
export { RoSpritePreviewComponent } from './ro-sprite-preview/ro-sprite-preview.component';
export { layoutRoTooltip, placeRoTooltip, type TooltipAnchorRect } from '@web/ui/controls';

export { RoQualityTooltipDirective } from '@web/ui/controls';
export type { QualityTooltipContent, TooltipDetails } from './overlay';

export { StatDeltaRowsComponent, type StatDeltaRow } from '@web/ui/controls';

export { RoTooltipContentComponent } from '@web/ui/controls';

export { RoGearIconComponent, GearIconSize } from '@web/ui/controls';
export { RoGearSocketRowComponent, type DetailIconRow } from '@web/ui/controls';
