/**
 * shared/ui 公開 API（視窗、按鈕、頁籤、品牌標誌、版本資訊與通用覆蓋層宿主）。
 */
export { RoBrandComponent, type RoBrandVariant } from './brand/ro-brand.component';
export {
  APP_BUILD_INFO,
  DEFAULT_APP_BUILD_INFO,
  formatAppVersion,
  type AppBuildInfo,
} from './app-version';
export { RoWindowComponent } from './ro-window';
export {
  RoButtonDirective,
  type RoButtonSize,
  type RoButtonVariant,
} from './ro-button';
export { RoTabsComponent, type RoTabItem } from './ro-tabs';
export { DetailFooterComponent, type DetailFooter } from './detail-footer.component';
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
export { RoExpeditionWindowComponent } from './ro-expedition-window/ro-expedition-window.component';
export { RoSpritePreviewComponent } from './ro-sprite-preview/ro-sprite-preview.component';
export { layoutRoTooltip, placeRoTooltip, type TooltipAnchorRect } from './overlay/tooltip-placement';

export { RoQualityTooltipDirective } from './overlay/quality-tooltip.directive';
export type { QualityTooltipContent, TooltipDetails } from './overlay';

export { StatDeltaRowsComponent, type StatDeltaRow } from './stat-delta-rows.component';

export { RoTooltipContentComponent } from './overlay/tooltip-content.component';

export { RoGearIconComponent, type GearIconSize } from './gear-icon/gear-icon.component';
export { RoGearSocketRowComponent, type DetailIconRow } from './gear-socket-row/gear-socket-row.component';
