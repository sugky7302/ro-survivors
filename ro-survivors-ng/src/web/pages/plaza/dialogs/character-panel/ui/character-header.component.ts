import { ROOM_TRIAL_TOWN } from '../../../model/room-trial';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoTabsComponent, type RoTabItem } from '@web/ui/controls';
import type { CharacterPanelTab } from '../model/character-panel.types';

/** 共用角色摘要與可用分頁，所有導覽要求都交由外層處理插卡狀態與換頁。 */
@Component({
  selector: 'ro-character-header',
  imports: [TranslatePipe, RoTabsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="ro-title">
      <span class="ro-title-text">{{ title() }}</span>
      <div class="cp-header">
        @if (statPointsLeft() > 0) {
          <button type="button" class="points-pill" data-points="stats" (click)="tabChange.emit('stats')">
            {{ 'character.panel.statsLeft' | translate: { n: statPointsLeft() } }}
          </button>
        }
        @if (!roomTrial && talentPointsLeft() > 0) {
          <button type="button" class="points-pill" data-points="talents" (click)="tabChange.emit('talents')">
            {{ 'character.panel.talentsLeft' | translate: { n: talentPointsLeft() } }}
          </button>
        }
        <span class="cp-wallet">{{ inventoryBalance() }}</span>
        <span class="gs-total">{{ 'character.panel.gs' | translate: { n: totalGearScore() } }}</span>
      </div>
      <ng-content select="[characterHeaderAction]" />
    </header>
    <ro-tabs class="cp-tabrow" appearance="raised" [tabs]="tabItems()" [activeId]="activeTab()"
      (activeIdChange)="selectTab($event)" />
  `,
  styleUrl: './character-header.component.css',
})
export class CharacterHeaderComponent {
  protected readonly roomTrial = inject(ROOM_TRIAL_TOWN);
  private readonly i18n = inject(TranslateService);
  readonly title = input.required<string>();
  readonly activeTab = input.required<CharacterPanelTab>();
  readonly statPointsLeft = input.required<number>();
  readonly talentPointsLeft = input.required<number>();
  readonly kafra = input.required<number>();
  readonly totalGearScore = input.required<number>();
  readonly hasNewEquip = input.required<boolean>();
  readonly tabChange = output<CharacterPanelTab>();

  protected readonly inventoryBalance = computed(() =>
    this.i18n.t('character.panel.wallet', { n: this.kafra().toLocaleString(this.i18n.locale()) }),
  );

  readonly tabItems = computed<readonly (RoTabItem & { id: CharacterPanelTab })[]>(() => {
    const hasNew = this.hasNewEquip();
    return [
      { id: 'equip', label: this.i18n.translate('character.tabs.equipment'), hasNew },
      ...(this.roomTrial ? [] : [{ id: 'expedition' as const, label: this.i18n.translate('character.tabs.expedition') }]),
      { id: 'inv', label: this.i18n.translate('character.tabs.inventory'), hasNew },
      { id: 'cards', label: this.i18n.translate('character.tabs.cards') },
      { id: 'pets', label: this.i18n.translate('character.tabs.pets') },
      { id: 'cos', label: this.i18n.translate('character.tabs.cosmetics') },
      { id: 'stats', label: this.i18n.translate('character.tabs.status') },
      ...(this.roomTrial ? [] : [{ id: 'talents' as const, label: this.i18n.translate('character.tabs.job') }]),
    ];
  });

  /** 僅轉送目前顯示的角色分頁，避免將通用頁籤的任意字串寫入角色狀態。 */
  protected selectTab(id: string): void {
    const tab = this.tabItems().find(item => item.id === id);
    if (tab) this.tabChange.emit(tab.id);
  }
}
