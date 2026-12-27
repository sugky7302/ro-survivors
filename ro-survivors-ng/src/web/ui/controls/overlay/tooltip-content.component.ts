import { RoItemIconDirective } from '../item-icon.directive';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RoGearIconComponent } from '../gear-icon/gear-icon.component';
import { DetailFooterComponent } from '../detail-footer.component';
import { StatDeltaRowsComponent } from '../stat-delta-rows.component';
import type { QualityTooltipContent } from './overlay.types';

/** 共用品質提示的標頭、能力、逐孔圖示與裝備分數。呼叫端管理提示的開合和定位。 */
@Component({
  selector: 'ro-tooltip-content',
  imports: [RoItemIconDirective, DetailFooterComponent, StatDeltaRowsComponent, RoGearIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let tip = content();
    @let gearItemId = tip.body?.gearItemId;
    @let footer = tip.body?.detailFooter;
    @let gearScore = tip.title && gearItemId != null ? footer?.badge : undefined;
    @if (tip.title) {
      <div class="tooltip-heading" [class.detail]="tip.body">
        @if (gearItemId != null) {
          <ro-gear-icon [itemId]="gearItemId" [quality]="tip.quality" size="small" />
        } @else if (tip.body?.icon; as icon) { <img [roItemIcon]="icon" [roRunItemId]="tip.body?.runItemId" alt="" [class.quality-icon]="tip.quality != null" [attr.data-quality]="tip.quality" /> }
        <div [class.gear-heading]="gearScore">
          <div class="tooltip-title" [class.quality-name]="tip.quality != null" [attr.data-quality]="tip.quality">{{ tip.title }}@if (tip.body?.quantity != null) {<span class="tooltip-qty">×{{ tip.body?.quantity }}</span>}</div>
          @if (gearScore) { <span class="detail-badge">{{ gearScore }}</span> }
          @if (tip.body?.subtitle; as subtitle) { <small>{{ subtitle }}</small> }
        </div>
      </div>
    }
    @if (tip.body?.lines?.length) {
      <ul class="tooltip-lines" [class.plain]="tip.body?.plainLines">
        @for (line of tip.body?.lines; track $index) {
          <li>@for (part of segments(line); track $index) {@if (part.kind === 'npc') {<a class="npc-link">{{ part.text }}</a>} @else if (part.kind === 'num') {<b class="num">{{ part.text }}</b>} @else {{{ part.text }}}}</li>
        }
      </ul>
    }
    @if (tip.body?.note; as note) {
      <p class="tooltip-note">{{ note }}</p>
    }
    @if (tip.body?.descriptions?.length) {
      <dl class="tooltip-descriptions">
        @for (row of tip.body?.descriptions; track $index) {
          <div [class.emphasized]="row.emphasized">
            <dt>{{ row.label }}</dt>
            <dd>{{ row.description }}</dd>
          </div>
        }
      </dl>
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
    @if (footer && (!gearScore || footer.rows.length)) {
      <ro-detail-footer class="tooltip-footer" [details]="gearScore ? { rows: footer.rows } : footer" />
    }
    @if (tip.body?.restriction; as restriction) {
      <p class="tooltip-restriction">{{ restriction }}</p>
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
    .gear-heading {
      display: grid;
      flex: 1;
      min-inline-size: 0;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      column-gap: 6px;
    }
    .gear-heading .tooltip-title,
    .gear-heading small { grid-column: 1; }
    .gear-heading .detail-badge {
      grid-column: 2;
      grid-row: 1 / span 2;
      padding: 2px 8px;
      border-radius: 9px;
      background: var(--ro-selected);
      color: var(--ro-blue-2);
      font-size: var(--fs-md);
      font-weight: 700;
      white-space: nowrap;
    }
    .tooltip-heading.detail { display: flex; align-items: center; gap: 8px; }
    .tooltip-heading img { inline-size: 26px; block-size: 26px; object-fit: contain; image-rendering: pixelated; }
    .tooltip-heading img.quality-icon { padding: 2px; border: 1px solid var(--quality-border); border-radius: 5px; }
    .tooltip-heading small { color: var(--item-card-muted); }
    /* 說明文字中的 NPC 名稱，以 [[名稱]] 標記，外觀同網頁連結。 */
    .npc-link { color: light-dark(#1a56db, #7aa7ff); text-decoration: underline; cursor: help; }
    .tooltip-qty { margin-inline-start: 6px; font-size: 0.85em; font-weight: 900; color: var(--item-card-muted); }
    .num { font-weight: 900; color: light-dark(#0f172a, #f8fafc); }
    .tooltip-lines { padding-inline-start: 18px; margin: 8px 0 0; }
    .tooltip-lines.plain { padding-inline-start: 0; list-style: none; }
    .tooltip-restriction { margin: 8px 0 0; color: light-dark(#c62828, #ff8a80); font-weight: 800; }
    .tooltip-note { margin: 6px 0 0; color: var(--item-card-muted); font-size: 0.9em; }
    .tooltip-descriptions {
      display: grid;
      max-inline-size: 40ch;
      gap: 4px;
      margin: 8px 0 0;
      line-height: 1.4;
    }
    .tooltip-descriptions > div {
      min-inline-size: 0;
      padding: 4px 8px;
      border-inline-start: 1px solid var(--ro-line);
    }
    .tooltip-descriptions .emphasized {
      border-inline-start: 3px solid var(--quality-border, var(--ro-blue-2));
      padding-inline-start: 6px;
      background: var(--ro-panel-2);
    }
    .tooltip-descriptions dt { font-weight: 700; }
    .tooltip-descriptions .emphasized dt { color: var(--quality-text, var(--ro-blue-3)); }
    .tooltip-descriptions dd { margin: 0; }
    .tooltip-effects { margin-block-start: 8px; }
    .tooltip-rows { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; margin: 7px 0 0; }
    .tooltip-rows dd { margin: 0; text-align: end; font-weight: 700; }
    .tooltip-footer { margin-block-start: 8px; }
  `,
})
export class RoTooltipContentComponent {
  /** 把 [[NPC 名]] 與 **數字** 標記拆成片段，其餘為一般文字。 */
  protected segments(line: string): readonly { readonly text: string; readonly kind: 'text' | 'npc' | 'num' }[] {
    return line.split(/(\[\[.+?\]\]|\*\*.+?\*\*)/).filter(Boolean).map((raw) =>
      raw.startsWith('[[') ? { text: raw.slice(2, -2), kind: 'npc' as const }
        : raw.startsWith('**') ? { text: raw.slice(2, -2), kind: 'num' as const }
          : { text: raw, kind: 'text' as const });
  }

  readonly content = input.required<Omit<QualityTooltipContent, 'title'> & { readonly title?: string }>();
}
