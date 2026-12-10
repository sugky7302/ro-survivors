import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { DifficultyPace } from '@entities/difficulty';
import { TranslatePipe } from '@shared/lib/i18n';
import type { BattleShortcutToggle } from '../model/battle-shortcuts';

const TOGGLES = [
  { id: 'compact', label: 'battle.shortcuts.skip', hint: 'battle.shortcuts.showDropsAsBriefNoticesKeepEveryReward' },
  { id: 'autoPick', label: 'battle.shortcuts.cards', hint: 'battle.shortcuts.preferFocusedSkillsOtherwiseChooseAtRandom' },
  { id: 'autoChest', label: 'battle.shortcuts.chest', hint: 'battle.shortcuts.chooseCompatibleRewardsSelectReplacementsByHand' },
  { id: 'autoDeity', label: 'battle.shortcuts.deity', hint: 'battle.shortcuts.preferMostUpgradedDeitySkill' },
] as const;

/** 顯示一般單機關卡的倍速及自動操作。父頁面管理本機設定與戰鬥快照。 */
@Component({
  selector: 'battle-shortcuts',
  imports: [TranslatePipe],
  templateUrl: './battle-shortcuts.component.html',
  styleUrl: './battle-shortcuts.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown)': 'keepActivationKey($event)' },
})
export class BattleShortcutsComponent {
  readonly speed = input.required<DifficultyPace>();
  readonly toggles = input.required<Readonly<Record<BattleShortcutToggle, boolean>>>();
  readonly disabled = input(false);
  readonly speedChanged = output<void>();
  readonly toggled = output<BattleShortcutToggle>();
  protected readonly rows = TOGGLES;

  /** 讓 Enter 與空白鍵觸發原生按鈕啟用，避免同時被戰鬥輸入攔截。 */
  protected keepActivationKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
  }
}
