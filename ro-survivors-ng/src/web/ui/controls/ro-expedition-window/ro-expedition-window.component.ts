import { ChangeDetectionStrategy, Component, ViewEncapsulation, input, output } from '@angular/core';
import { RoWindowComponent } from '../ro-window/ro-window.component';

/** 提供遠征類對話框共用的標題、內容與關閉操作。 */
@Component({
  selector: 'ro-expedition-window',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [RoWindowComponent],
  template: `
    <ro-window class="stages-window" [windowTitle]="heading()" [closable]="true"
      [closeLabel]="closeLabel()" (closed)="closed.emit()">
      <div class="stages-body">
        <aside class="stg-side"><ng-content select="[expeditionSide]" /></aside>
        <section class="stg-detail"><ng-content select="[expeditionDetail]" /></section>
      </div>
      <div roWindowFooter class="btn-row pad expedition-footer">
        <ng-content select="[expeditionFooter]" />
      </div>
    </ro-window>
  `,
  styleUrl: './ro-expedition-window.component.css',
})
export class RoExpeditionWindowComponent {
  readonly heading = input.required<string>();
  readonly closeLabel = input.required<string>();
  readonly closed = output<void>();
}
