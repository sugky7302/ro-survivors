import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { MageTraining } from '@game';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';

/** 使用獨立木樁展示出征計時、觸發與暫存。隨訓練場頁面銷毀全部資料。 */
@Component({
  selector: 'ro-mage-drill',
  imports: [TranslatePipe, RoButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details>
      <summary>{{ 'training.drill.title' | translate }}</summary>
      <p>{{ 'training.drill.hint' | translate }}</p>
      <div class="buttons">
        @if (view().next; as skill) {
          <button type="button" roButton variant="primary" data-action="learn" (click)="learn()">
            {{ 'training.drill.learn' | translate }} · {{ skill | translate }}
          </button>
        }
        <button type="button" roButton data-action="step" (click)="advance()">{{ 'training.drill.step' | translate }} {{ 1090 }} {{ unit }}</button>
        <button type="button" roButton data-action="save" (click)="save()">{{ 'training.drill.save' | translate }}</button>
        <button type="button" roButton data-action="restore" [disabled]="!saved()" (click)="restore()">
          {{ 'training.drill.restore' | translate }}
          @if (saved(); as checkpoint) { {{ checkpoint.battle?.elapsedMs }} {{ unit }} }
        </button>
        <button type="button" roButton (click)="reset()">{{ 'training.drill.reset' | translate }}</button>
      </div>
      <output>{{ view().elapsed }} {{ unit }} · {{ 'training.drill.queued' | translate }} {{ view().queued }}</output>
      <ul>
        @for (slot of view().slots; track slot.id) {
          <li>{{ slot.name | translate }} · {{ slot.ms }} {{ unit }}</li>
        }
      </ul>
      @if (report(); as result) {
        <b>{{ 'training.drill.hits' | translate }} {{ result.count }} · {{ 'training.drill.damage' | translate }}
          {{ result.damage }} · {{ 'training.drill.links' | translate }} {{ result.links }}</b>
        <p>{{ 'training.drill.factors' | translate }}</p>
        @for (row of result.rows; track $index) {
          <div>{{ row.at }} {{ unit }} · {{ row.name | translate }} · {{ row.factors }} → {{ row.damage }}</div>
        }
      }
    </details>
  `,
  styles: `
    details { background: var(--ro-panel); padding: 10px 14px; border-radius: 10px; margin-block: 10px; }
    summary { cursor: pointer; font-weight: 700; }
    .buttons, ul { display: flex; flex-wrap: wrap; gap: 8px; padding: 0; }
    li { list-style: none; background: var(--ro-surface); padding: 6px 10px; border-radius: 6px; }
    output { display: block; margin-top: 8px; }
  `,
})
export class MageDrillComponent {
  protected readonly unit = 'ms';
  private session = new MageTraining();
  protected readonly view = signal(this.session.view());
  protected readonly saved = signal<ReturnType<MageTraining['snapshot']> | null>(null);
  protected readonly report = signal<ReturnType<MageDrillComponent['summarize']> | null>(null);

  /** 選取下一張測試卡，已習得的技能繼續計時。 */
  protected learn(): void {
    this.session.learnNext();
    this.view.set(this.session.view());
  }

  /** 只保留本步的命中紀錄，長時間訓練不累積歷史。 */
  protected advance(): void {
    this.report.set(this.summarize(this.session.advance(1090)));
    this.view.set(this.session.view());
  }

  /** 依七乘區的顯示順序列出每次命中。 */
  private summarize(hits: ReturnType<MageTraining['advance']>) {
    return {
      count: hits.length, damage: hits.reduce((sum, hit) => sum + hit.damage, 0),
      links: hits.filter(hit => hit.linked).length,
      rows: hits.map(hit => {
        const f = hit.factors;
        const factors = f ? [f.base, f.additive, f.independent, f.critical, f.elemental, f.specialized, f.mitigation] : [];
        return {
          name: this.view().slots.find(slot => slot.id === hit.skill)?.name ?? hit.skill,
          at: Math.round(hit.atMs), factors: factors.map(value => Number(value.toFixed(3))).join(' × '), damage: hit.damage,
        };
      }),
    };
  }

  /** 暫存訓練複本，保留待處理事件但不接觸正式存檔。 */
  protected save(): void {
    this.saved.set(this.session.snapshot());
  }

  /** 回到暫存時間，清除後續步進的明細。 */
  protected restore(): void {
    const saved = this.saved();
    if (!saved) return;
    this.session = new MageTraining(saved);
    this.view.set(this.session.view());
    this.report.set(null);
  }

  /** 清除暫存與訓練紀錄，回到只有普攻的新局。 */
  protected reset(): void {
    this.session = new MageTraining();
    this.saved.set(null);
    this.report.set(null);
    this.view.set(this.session.view());
  }
}
