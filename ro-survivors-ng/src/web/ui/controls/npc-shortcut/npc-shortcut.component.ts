import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective } from '../ro-button/ro-button.directive';

const NPC_SHORTCUT_NAME_KEYS = {
  petkeeper: 'npc.names.petkeeper',
  chronicle: 'npc.names.chronicle',
} as const;

/** 目前在角色或百科提供捷徑的城鎮 NPC 識別字。 */
type NpcShortcutId = keyof typeof NPC_SHORTCUT_NAME_KEYS;

/** 請求城鎮開啟服務，並在關閉服務後將焦點交還觸發按鈕。 */
export interface NpcShortcutRequest {
  readonly id: NpcShortcutId;
  readonly trigger: HTMLButtonElement;
}

/** 顯示城鎮服務捷徑。未傳入城鎮的 NPC 時，入口會停用並說明原因。 */
@Component({
  selector: 'ro-npc-shortcut',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, TranslatePipe],
  template: `
    @let reason = unavailableReason();
    <button #trigger type="button" roButton size="small" [disabled]="!!reason"
      [attr.aria-description]="reason ? (reason | translate) : null"
      (click)="requestService(trigger)">
      {{ 'npc.shortcuts.open' | translate: { name: (npcNameKey() | translate) } }}
      <span aria-hidden="true">→</span>
    </button>
    @if (reason) {
      <small>{{ reason | translate }}</small>
    }
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 6px 8px; flex-wrap: wrap; }
    small { color: var(--ro-muted); font-size: var(--fs-xs); }
  `,
})
export class NpcShortcutComponent {
  readonly npcId = input.required<NpcShortcutId>();
  readonly availableNpcIds = input<ReadonlySet<string>>();
  readonly serviceRequested = output<NpcShortcutRequest>();

  protected readonly npcNameKey = computed(() => NPC_SHORTCUT_NAME_KEYS[this.npcId()]);
  protected readonly unavailableReason = computed(() => {
    const ids = this.availableNpcIds();
    if (!ids) return 'npc.shortcuts.townOnly';
    return ids.has(this.npcId()) ? null : 'npc.shortcuts.unavailableHere';
  });

  /** 只送出目前可用的服務請求。城鎮會在開啟前再核對據點。 */
  protected requestService(trigger: HTMLButtonElement): void {
    if (this.unavailableReason()) return;
    this.serviceRequested.emit({ id: this.npcId(), trigger });
  }
}
