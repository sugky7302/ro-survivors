import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, input } from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';

/** 廣場 HUD：大廳操作列、NPC 靠近提示與小地圖。 */
@Component({
  selector: 'plaza-hud',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="plaza-hud">
      <div class="lobby-actions">
        <button type="button" class="ro-btn" (click)="characterPanel.emit()">{{ 'Personaje' | translate }}</button>
        <button type="button" class="ro-btn" (click)="switchCharacter.emit()">{{ 'Cambiar personaje' | translate }}</button>
        <button type="button" class="ro-btn" (click)="options.emit()">{{ 'Opciones' | translate }}</button>
      </div>
      @if (nearNpcId(); as npcId) {
        <div class="lobby-prompt">
          <span>{{ promptLabel | translate }}</span>
          <button type="button" class="ro-btn" [attr.data-npc]="npcId" (click)="interact.emit(npcId)">{{ 'Hablar' | translate }}</button>
        </div>
      }
      @if (minimap(); as map) {
        <div class="minimap">
          <img [src]="map" alt="" />
        </div>
      }
    </div>
  `,
  styles: [
    `
      .plaza-hud {
        position: absolute;
        inset: 0;
        pointer-events: none;
      }
      .lobby-actions {
        position: absolute;
        bottom: 12px;
        left: 12px;
        display: flex;
        gap: 8px;
        pointer-events: auto;
      }
      .lobby-prompt {
        position: absolute;
        bottom: 64px;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 12px;
        background: rgba(36, 65, 142, 0.9);
        color: #fff;
        border-radius: 999px;
        pointer-events: auto;
      }
      .minimap {
        position: absolute;
        top: 12px;
        right: 12px;
        width: 128px;
        height: 128px;
        border: 1px solid var(--ro-border, #6b7ba8);
        border-radius: 8px;
        overflow: hidden;
        background: #dfe8f8;
      }
      .minimap img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        image-rendering: pixelated;
      }
    `,
  ],
})
export class PlazaHudComponent {
  readonly nearNpcId = input<string | undefined>(undefined);
  readonly minimap = input<string | undefined>(undefined);

  @Input() promptLabel = 'Hablar';
  @Output() interact = new EventEmitter<string>();
  @Output() characterPanel = new EventEmitter<void>();
  @Output() switchCharacter = new EventEmitter<void>();
  @Output() options = new EventEmitter<void>();
}
