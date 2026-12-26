import { RoItemIconDirective } from '@web/ui/controls';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, TemplateRef, computed, input, output, viewChild, viewChildren } from '@angular/core';
import { SkillTooltipDirective } from '@web/ui/skill';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective, RoQualityTooltipDirective } from '@web/ui/controls';
import type { RunItemHudView, RunItemSlotHudView, SkillCooldownView } from '../model/battle-hud.view';
import { cooldownProgress, isCooldownReady, type CooldownSample } from '../model/cooldown-progress';

/** 戰鬥底部技能列與局內道具列子元件（對齊原作 `#skillbar` 與 `#runitems`）。 */
@Component({
  selector: 'battle-hud-bottom-bar',
  imports: [RoItemIconDirective, NgTemplateOutlet, TranslatePipe, SkillTooltipDirective, RoQualityTooltipDirective, RoButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './battle-hud-bottom-bar.component.css',
  template: `
    @if (compact() && itemCount().max) {
      <button roButton type="button" class="hud-items-toggle" data-battle-panel="items"
        [attr.aria-expanded]="itemsOpen()" [attr.aria-controls]="itemsOpen() ? 'battle-hud-drawer' : null"
        (click)="toggleItems.emit()">
        {{ 'hud.drawer.items' | translate }} <b>{{ itemCount().used }}/{{ itemCount().max }}</b>
      </button>
    }
    <div id="skillbar" [class.compact-skillbar]="compact()" class="skillbar" [style.--skill-count]="maxSkills() + 1" data-testid="hud-skillbar">
      @for (skill of skills(); track skill.id) {
        <div class="skill-slot" [class.basic]="skill.isBasic" [class.passive]="skill.isPassive"
          [class.fast]="!skill.isPassive && !skill.retrying && skill.maxCooldownMs < 250"
          [class.ready]="isSkillReady(skill)" tabindex="0" [attr.aria-label]="skill.nameKey | translate"
          [roSkillTooltip]="skill.tooltip ?? { id: skill.id, nameKey: skill.nameKey, icon: skill.icon, level: skill.level }"
          [tooltipOpenOnClick]="true" tooltipPlacement="above" [attr.data-testid]="'cd-' + skill.id">
          @if (skill.icon) {
            <img [roItemIcon]="skill.icon" [alt]="skill.nameKey | translate" />
          } @else {
            <b class="skill-name">{{ skill.nameKey | translate }}</b>
          }
          @if (!skill.isPassive && skill.maxCooldownMs >= 250) {
            <i #sweep class="cd" [attr.data-cd]="skill.id"></i>
            @if (skill.cooldownMs >= 950) {
              <span class="cdt">{{ cdSeconds(skill) }}</span>
            }
          }
          @if (skill.level != null) {
            <span class="lvl" [class.level-formula]="skill.levelFormula">{{ skill.levelFormula ?? skill.level }}</span>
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

    @if (!compact()) { <ng-container [ngTemplateOutlet]="itemSlots" /> }
    <ng-template #itemSlots>
    @let fixedSlots = visibleRunItemSlots();
    @if (fixedSlots) {
      @if (fixedSlots.length) {
        <div id="runitems" class="runitems" [class.drawer-items]="compact()" data-testid="hud-runitems">
          @for (slot of fixedSlots; track slot.slot) {
            @let label = slot.nameKey | translate: slot.nameArgs;
            @switch (slot.state) {
              @case ('filled') {
                <div class="run-slot" [class]="slot.qualityCls" [attr.data-item]="slot.slot"
                  [attr.data-slot]="slot.slot" [attr.aria-label]="label" tabindex="0"
                  [roQualityTooltip]="slot.tooltip ?? { title: label, quality: slot.quality ?? 0 }">
                  @if (slot.tooltip?.body?.icon || slot.icon; as icon) { <img [roItemIcon]="icon" alt="" /> }
                  <span class="lvl">+{{ slot.level }}</span>
                </div>
              }
              @case ('empty') {
                <div class="run-slot empty" [attr.data-slot]="slot.slot" [title]="label"><span>+</span></div>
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
      <div id="runitems" class="runitems" [class.drawer-items]="compact()" data-testid="hud-runitems">
        @for (item of runItems()!; track item.id) {
          <div class="run-slot" [attr.data-item]="item.id" tabindex="0"
            [attr.aria-label]="item.id | translate" [roQualityTooltip]="item.tooltip ?? { title: item.id | translate }">
            <img [roItemIcon]="item.icon" alt="" />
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
    </ng-template>
  `,
})
export class BattleHudBottomBarComponent {
  readonly skills = input.required<readonly SkillCooldownView[]>();
  readonly maxSkills = input<number>(4);
  readonly runItemSlotViews = input<readonly RunItemSlotHudView[] | undefined>(undefined);
  readonly runItems = input<readonly RunItemHudView[] | undefined>(undefined);
  readonly runItemMaxSlots = input<number>(0);

  /** 窄版使用精簡技能列並將道具移至按需開啟的抽屜。 */
  readonly compact = input(false);
  readonly itemsOpen = input(false);
  readonly toggleItems = output<void>();
  readonly runStats = output<void>();
  /** 道具清單未展開時不建立檢視。 */
  readonly items = viewChild<TemplateRef<unknown>>('itemSlots');

  protected readonly itemCount = computed(() => {
    const slots = this.visibleRunItemSlots();
    return {
      used: slots?.filter(slot => slot.state === 'filled').length ?? this.runItems()?.length ?? 0,
      max: slots?.filter(slot => slot.state !== 'locked').length ?? this.runItemMaxSlots(),
    };
  });

  protected readonly visibleRunItemSlots = computed(() =>
    this.runItemSlotViews()?.filter((slot) => slot.state !== 'hidden'),
  );

  /** 底部技能列未填滿的空格索引（原作 `_C()` 補齊至 `maxSkills` 的 `+` 格）。 */
  protected readonly emptySkillSlots = computed(() => {
    const nonBasicCount = this.skills().filter((s) => !s.isBasic).length;
    return Array.from({ length: Math.max(0, this.maxSkills() - nonBasicCount) }, (_, i) => i);
  });

  /** 在道具欄未填滿時保留空格位置。 */
  protected emptyRunSlots(): number[] {
    const filled = this.runItems()?.length ?? 0;
    return Array.from({ length: Math.max(0, this.runItemMaxSlots() - filled) }, (_, i) => i);
  }

  private readonly sweeps = viewChildren<ElementRef<HTMLElement>>('sweep');
  // 技能列依 id 追蹤。只有節點增減或換位時重建索引，避免每幀逐格查詢 DOM。
  private readonly sweepById = computed(() => {
    const index = new Map<string, HTMLElement>();
    for (const { nativeElement } of this.sweeps()) {
      const id = nativeElement.dataset['cd'];
      if (id) index.set(id, nativeElement);
    }
    return index;
  });

  /** 重試中的技能可用，無須顯示施放遮罩。 */
  protected isSkillReady(skill: SkillCooldownView): boolean {
    return isCooldownReady(skill);
  }

  /** 每幀直接更新技能冷卻遮罩，不必等候下一次 HUD 發佈。 */
  paintCooldowns(skills: readonly CooldownSample[]): void {
    const index = this.sweepById();
    for (const skill of skills) {
      const el = index.get(skill.id);
      if (!el) continue;
      const value = cooldownProgress(skill).toFixed(4);
      if (el.style.getPropertyValue('--p') !== value) el.style.setProperty('--p', value);
    }
  }

  /** 將剩餘冷卻轉為顯示秒數。 */
  protected cdSeconds(skill: { cooldownMs: number }): string {
    return `${Math.ceil(skill.cooldownMs / 1000)}`;
  }
}
