import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RoGearIconComponent } from '../gear-icon/gear-icon.component';
import { DetailFooterComponent } from '../detail-footer.component';
import { StatDeltaRowsComponent } from '../stat-delta-rows.component';
import type { QualityTooltipContent } from './overlay.types';

/** 共用品質提示的標頭、能力、逐孔圖示與裝備分數。呼叫端管理提示的開合和定位。 */
@Component({
  selector: 'ro-tooltip-content',
  imports: [DetailFooterComponent, StatDeltaRowsComponent, RoGearIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let tip = content();
    @let gearItemId = tip.body?.gearItemId;
    @if (tip.title) {
      <div class="tooltip-heading" [class.detail]="tip.body">
        @if (gearItemId != null) {
          <ro-gear-icon [itemId]="gearItemId" [quality]="tip.quality" size="small" />
        } @else if (tip.body?.icon; as icon) { <img [src]="icon" alt="" [class.quality-icon]="tip.quality != null" [attr.data-quality]="tip.quality" /> }
        <div>
          <div class="tooltip-title" [class.quality-name]="tip.quality != null" [attr.data-quality]="tip.quality">{{ tip.title }}</div>
          @if (tip.body?.subtitle; as subtitle) { <small>{{ subtitle }}</small> }
        </div>
      </div>
    }
    @if (tip.body?.lines?.length) {
      <ul class="tooltip-lines" [class.plain]="tip.body?.plainLines">
        @for (line of tip.body?.lines; track $index) { <li>{{ line }}</li> }
      </ul>
    }
    @if (tip.body?.effectRows; as rows) {
      @if (rows.length) {
        <ro-stat-delta-rows class="tooltip-effects" [rows]="rows" />
      }
    }
    @if (tip.body?.rows?.length) {
      <dl class="tooltip-rows">
        @for (row of tip.body?.rows; track $index) {
          <dt>{{ row.label }}</dt><dd>{{ row.value }}</dd>
        }
      </dl>
    }
    <ng-content />
    @if (tip.body?.detailFooter; as footer) {
      <ro-detail-footer class="tooltip-footer" [details]="footer" />
    }
  `,
  styles: `
    :host { display: block; min-inline-size: 0; overflow-wrap: anywhere; }
    .tooltip-title {
      font-weight: 900;
      color: var(--ro-blue-3);
      margin-bottom: 3px;
    }

    .tooltip-title.quality-name { color: var(--quality-text); }
    .tooltip-heading.detail { display: flex; align-items: center; gap: 8px; }
    .tooltip-heading img { inline-size: 26px; block-size: 26px; object-fit: contain; image-rendering: pixelated; }
    .tooltip-heading img.quality-icon { padding: 2px; border: 1px solid var(--quality-border); border-radius: 5px; }
    .tooltip-heading small { color: var(--item-card-muted); }
    .tooltip-lines { padding-inline-start: 18px; margin: 8px 0 0; }
    .tooltip-lines.plain { padding-inline-start: 0; list-style: none; }
    .tooltip-effects { margin-block-start: 8px; }
    .tooltip-rows { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; margin: 7px 0 0; }
    .tooltip-rows dd { margin: 0; text-align: end; font-weight: 700; }
    .tooltip-footer { margin-block-start: 8px; }
  `,
})
export class RoTooltipContentComponent {
  readonly content = input.required<Omit<QualityTooltipContent, 'title'> & { readonly title?: string }>();
}
