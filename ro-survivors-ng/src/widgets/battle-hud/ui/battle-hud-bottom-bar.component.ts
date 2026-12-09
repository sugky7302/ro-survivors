import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output } from '@angular/core';
import { SkillTooltipDirective } from '@entities/skill';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoQualityTooltipDirective } from '@shared/ui';
import type {
  RunItemHudView,
  RunItemSlotHudView,
  SkillCooldownView,
} from '../model/battle-hud.view';
import { cooldownProgress, isCooldownReady, type CooldownSample } from '../model/cooldown-progress';

/** 戰鬥底部技能列與局內道具列子元件（對齊原作 `#skillbar` 與 `#runitems`）。 */
@Component({
  selector: 'battle-hud-bottom-bar',
  imports: [TranslatePipe, SkillTooltipDirective, RoQualityTooltipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './battle-hud-bottom-bar.component.css',
  template: `
    <div id="skillbar" class="skillbar" data-testid="hud-skillbar">
      @for (skill of skills(); track skill.id) {
        <div class="skill-slot" [class.basic]="skill.isBasic" [class.passive]="skill.isPassive"
          [class.ready]="isSkillReady(skill)" tabindex="0" [attr.aria-label]="skill.nameKey | translate"
          [roSkillTooltip]="skill.tooltip ?? { id: skill.id, nameKey: skill.nameKey, icon: skill.icon, level: skill.level }"
          tooltipPlacement="above" [attr.data-testid]="'cd-' + skill.id">
          @if (skill.icon) {
            <img [src]="skill.icon" [alt]="skill.nameKey | translate" />
          } @else {
            <b class="skill-name">{{ skill.nameKey | translate }}</b>
          }
          @if (!skill.isPassive) {
            <i class="cd" [attr.data-cd]="skill.id"></i>
            @if (skill.cooldownMs >= 950) {
              <span class="cdt">{{ cdSeconds(skill) }}</span>
            }
          }
          @if (skill.level != null) {
            <span class="lvl" [class.level-formula]="skill.levelFormula">{{ skill.levelFormula ?? skill.level }}</span>
          }
          @if (skill.soulCharge) {
            <span class="soul-charge" [attr.data-soul-charge]="skill.id"
              [attr.aria-label]="'hud.skills.soulCharge' | translate: { n: skill.soulCharge }"
              [title]="'hud.skills.soulCharge' | translate: { n: skill.soulCharge }">{{ skill.soulCharge }}</span>
          }
        </div>
        @if (skill.isBasic) {
          <div class="slot-sep" aria-hidden="true"></div>
        }
      }
      @for (idx of emptySkillSlots(); track idx) {
        <div class="skill-slot empty" data-testid="skill-empty" [title]="'hud.skills.emptySlot' | translate"><span>+</span></div>
      }
    </div>

    @let fixedSlots = visibleRunItemSlots();
    @if (fixedSlots) {
      @if (fixedSlots.length) {
        <div id="runitems" class="runitems" data-testid="hud-runitems">
          @for (slot of fixedSlots; track slot.slot) {
            @let label = slot.nameKey | translate: slot.nameArgs;
            @switch (slot.state) {
              @case ('filled') {
                <div class="run-slot" [class]="slot.qualityCls" [attr.data-item]="slot.slot"
                  [attr.data-slot]="slot.slot" [attr.aria-label]="label" tabindex="0"
                  [roQualityTooltip]="slot.tooltip ?? { title: label, quality: slot.quality ?? 0 }">
                  @if (slot.tooltip?.body?.icon || slot.icon; as icon) { <img [src]="icon" alt="" /> }
                  <span class="lvl">+{{ slot.level }}</span>
                </div>
              }
              @case ('empty') {
                <div class="run-slot empty" [attr.data-slot]="slot.slot" [title]="label"><span>+</span></div>
              }
              @case ('pending') {
                <button class="run-slot empty pending" type="button" [attr.data-slot]="slot.slot"
                  [title]="label" [attr.aria-label]="label" (click)="pickDeity.emit()"><span>!</span></button>
              }
              @case ('locked') {
                <div class="run-slot empty locked" [attr.data-slot]="slot.slot" [title]="label"><span>🔒</span></div>
              }
            }
          }
          <button type="button" id="run-stats-btn" class="run-stats-btn" data-testid="hud-run-stats"
            [title]="('hud.controls.runStats' | translate) + ' (C)'"
            [attr.aria-label]="'hud.controls.runStats' | translate"
            (click)="runStats.emit()">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="2" y="3" width="12" height="2" rx="1"/><rect x="2" y="7" width="9" height="2" rx="1"/><rect x="2" y="11" width="11" height="2" rx="1"/></svg>
          </button>
        </div>
      }
    } @else if ((runItems()?.length ?? 0) > 0) {
      <div id="runitems" class="runitems" data-testid="hud-runitems">
        @for (item of runItems()!; track item.id) {
          <div class="run-slot" [attr.data-item]="item.id" tabindex="0"
            [attr.aria-label]="item.id | translate" [roQualityTooltip]="item.tooltip ?? { title: item.id | translate }">
            <img [src]="item.icon" alt="" />
            @if (item.level > 0) {
              <span class="lvl">+{{ item.level }}</span>
            }
          </div>
        }
        @for (i of emptyRunSlots(); track i) {
          <div class="run-slot empty"><span>+</span></div>
        }
      </div>
    }
  `,
})
export class BattleHudBottomBarComponent {
  readonly skills = input.required<readonly SkillCooldownView[]>();
  readonly maxSkills = input<number>(4);
  readonly runItemSlotViews = input<readonly RunItemSlotHudView[] | undefined>(undefined);
  readonly runItems = input<readonly RunItemHudView[] | undefined>(undefined);
  readonly runItemMaxSlots = input<number>(0);

  readonly pickDeity = output<void>();
  readonly runStats = output<void>();

  protected readonly visibleRunItemSlots = computed(() =>
    this.runItemSlotViews()?.filter((slot) => slot.state !== 'hidden'),
  );

  /** 底部技能列未填滿的空格索引（原作 `_C()` 補齊至 `maxSkills` 的 `+` 格）。 */
  protected readonly emptySkillSlots = computed(() => {
    const nonBasicCount = this.skills().filter((s) => !s.isBasic).length;
    return Array.from({ length: Math.max(0, this.maxSkills() - nonBasicCount) }, (_, i) => i);
  });

  protected emptyRunSlots(): number[] {
    const filled = this.runItems()?.length ?? 0;
    return Array.from({ length: Math.max(0, this.runItemMaxSlots() - filled) }, (_, i) => i);
  }

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected isSkillReady(skill: { isBasic?: boolean; cooldownMs: number }): boolean {
    return isCooldownReady(skill);
  }

  /**
   * Draws the cooldown sweeps straight to the DOM. The battle page calls this every frame,
   * so the sweep turns smoothly at the display rate while the rest of the HUD refreshes every 100 ms.
   */
  paintCooldowns(skills: readonly CooldownSample[]): void {
    const root = this.host.nativeElement;
    for (const skill of skills) {
      const el = root.querySelector<HTMLElement>(`.cd[data-cd="${CSS.escape(skill.id)}"]`);
      if (!el) continue;
      const value = cooldownProgress(skill).toFixed(4);
      if (el.style.getPropertyValue('--p') !== value) el.style.setProperty('--p', value);
    }
  }

  protected cdSeconds(skill: { cooldownMs: number }): string {
    return `${Math.ceil(skill.cooldownMs / 1000)}`;
  }
}
