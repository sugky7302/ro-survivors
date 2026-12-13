import { ChangeDetectionStrategy, Component, ElementRef, input, viewChild } from '@angular/core';

/** 共用戰場畫布。由頁面控制場景就緒後的顯示時機。 */
@Component({
  selector: 'battle-arena-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas class="battle-canvas" [style.visibility]="visible() ? null : 'hidden'"></canvas>
    <canvas #monsterHpCanvas class="monster-hp-overlay" aria-hidden="true"
      [style.visibility]="visible() ? null : 'hidden'"></canvas>
    <span #multiCastNotice class="battle-multi-cast" aria-hidden="true" hidden></span>
  `,
  styles: `
    :host { display: block; width: 100%; height: 100%; }
    .battle-canvas { width: 100%; height: 100%; display: block; }
    .monster-hp-overlay { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    .battle-multi-cast {
      position: absolute; top: 0; left: 0; pointer-events: none; white-space: nowrap;
      color: var(--quality-rare); font-size: var(--fs-lg, 18px); font-weight: 900; line-height: 1.25;
      text-shadow: 0 0 2px var(--quality-surface), 0 1px 3px var(--quality-surface);
    }
    .battle-multi-cast[data-count='4'] { color: var(--quality-epic); }
  `,
})
export class BattleArenaCanvasComponent {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly monsterHpCanvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('monsterHpCanvas');
  private readonly multiCastNoticeRef = viewChild.required<ElementRef<HTMLElement>>('multiCastNotice');

  readonly visible = input(false);

  /** 只在檢視完成初始化後提供元素。呼叫端負責釋放場景。 */
  elements() {
    return {
      canvas: this.canvasRef().nativeElement,
      monsterHpCanvas: this.monsterHpCanvasRef().nativeElement,
      multiCastNotice: this.multiCastNoticeRef().nativeElement,
    };
  }
}
