import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';
import type { BattleHudView } from '../model/battle-hud.view';

/** 戰鬥 HUD：生命、經驗、等級、時間、擊殺、連擊與技能冷卻。 */
@Component({
  selector: 'battle-hud',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hud" data-testid="battle-hud">
      <div class="hud-bars">
        <!-- 原作 \`classList.toggle("low",k<25)\`：HP 低於 25% 時 HP 條脈動。 -->
        <div class="hp-bar" data-testid="hud-hp" [class.low]="hpPct() < 25"><i [style.width.%]="hpPct()"></i></div>
        <div class="exp-bar" data-testid="hud-exp"><i [style.width.%]="expPct()"></i></div>
      </div>
      <div class="hud-chips">
        <span>{{ 'Nv en partida' | translate }} {{ view().level }}</span>
        <span>{{ 'Tiempo' | translate }} {{ clock() }}</span>
        <span>{{ 'Monstruos' | translate }} {{ view().kills }}</span>
        <span>{{ 'Combo' | translate }} {{ view().combo }}</span>
      </div>
      @if (view().banking) {
        <button type="button" class="bank-btn" data-testid="hud-bank" [disabled]="view().bankCount === 0" (click)="bank.emit()">
          {{ 'Subidas' | translate }} <b>{{ view().bankCount }}</b> <kbd>B</kbd>
        </button>
      }
      <div class="hud-skills">
        @for (skill of view().skills; track skill.id) {
          <span class="skill-cd" [title]="skill.nameKey | translate" [attr.data-testid]="'cd-' + skill.id">
            <i [style.height.%]="cdPct(skill)"></i>
          </span>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .hud { display: flex; flex-direction: column; gap: 4px; color: #fff; font-weight: 700; }
      .hud-bars { display: flex; flex-direction: column; gap: 2px; width: 180px; }
      .hp-bar, .exp-bar { position: relative; height: 10px; background: rgba(0,0,0,.4); border-radius: 5px; overflow: hidden; }
      .hp-bar i { position: absolute; inset: 0; background: #4cea62; }
      .exp-bar i { position: absolute; inset: 0; background: #4c8aff; }
      .hp-bar.low i { animation: hp-low 0.7s ease-in-out infinite alternate; }
      @keyframes hp-low { to { filter: brightness(1.35); } }
      .bank-btn { align-self: flex-start; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; font-variant-numeric: tabular-nums; pointer-events: auto; }
      .bank-btn b { min-width: 1.2em; text-align: center; }
      .hud-chips { display: flex; gap: 10px; font-size: 12px; }
      .hud-skills { display: flex; gap: 4px; }
      .skill-cd { position: relative; width: 28px; height: 28px; border-radius: 50%; background: rgba(0,0,0,.4); overflow: hidden; }
      .skill-cd i { position: absolute; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,.7); }
    `,
  ],
})
export class BattleHudComponent {
  readonly view = input.required<BattleHudView>();
  /** 按下累積升級按鈕（原作 `pressBank`）。 */
  readonly bank = output<void>();

  protected hpPct(): number {
    const v = this.view();
    return v.maxHp > 0 ? Math.max(0, Math.min(100, (v.hp / v.maxHp) * 100)) : 0;
  }

  protected expPct(): number {
    const v = this.view();
    return v.expNext > 0 ? Math.max(0, Math.min(100, (v.exp / v.expNext) * 100)) : 0;
  }

  protected cdPct(skill: { cooldownMs: number; maxCooldownMs: number }): number {
    return skill.maxCooldownMs > 0 ? Math.max(0, Math.min(100, (skill.cooldownMs / skill.maxCooldownMs) * 100)) : 0;
  }

  protected clock(): string {
    const total = Math.floor(this.view().elapsedMs / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }
}
