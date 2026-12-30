import { ROOM_TRIAL_TOWN } from '../model/room-trial';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Output,
  ViewChild,
  input,
  inject,
  computed,
} from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';
import {
  activeAdvancement, advancedJobNameKey, BASE_LEVEL_CAP, baseExperienceToNext,
  characterJob, jobExperienceToNext, jobLevelLimit, type Character,
} from '@game/characters';
import { getJob } from '@game/jobs';
import type { PlazaNpc } from '@game/stages';
import { layoutNpcLabels, type NpcLabelCandidate, type ScreenPoint } from '@renderer';

/** 將角色經驗換算為進度條寬度，滿級時即使經驗歸零也顯示全滿。 */
function experiencePercent(current: number, needed: number, capped: boolean): number {
  return capped ? 100 : Math.min(100, Math.max(0, current / Math.max(1, needed) * 100));
}

/** 表示 NPC 頭頂在畫布中的投影，供浮動標籤定位。 */
export interface ProjectedNpcHead {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

/** 廣場 HUD：地名橫幅、NPC 浮動名稱標籤、右上角操作列與單顆 NPC 互動膠囊鈕。 */
@Component({
  selector: 'plaza-hud',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div id="lobby-ui" class="plaza-hud" [class.south-gate]="southGate()"
      (keydown.enter)="$event.stopPropagation()" (keydown.space)="$event.stopPropagation()">
      <div id="lobby-labels" #labelsContainer>
        @if (character()?.name; as name) {
          <div class="lobby-name self" data-player-label>{{ name }}</div>
        }
        @for (npc of npcs(); track npc.id) {
          <div class="lobby-name npc" [attr.data-npc-label]="npc.id">{{ npc.nameKey | translate }}
              @if (alertNpcIds().includes(npc.id)) {
                <b data-npc-alert [attr.aria-label]="'npc.mail.alert' | translate">！</b>
              }
            </div>
        }
      </div>

      @if (profile(); as player) {
        <div class="town-profile">
          <span class="town-portrait ro-player-portrait" aria-hidden="true">
            @if (portraitUrl(); as portrait) {
              <img [src]="portrait" alt="" />
            } @else {
              {{ player.initial }}
            }
          </span>
          <div class="town-identity">
            <strong>{{ player.name }}</strong>
            <span>{{ player.jobKey | translate }}</span>
          </div>
          @for (row of player.levels; track row.key) {
            <div class="town-level">
              <span>{{ row.key | translate }} {{ row.level }}</span>
              <span class="town-track"><span [style.width.%]="row.percent"></span></span>
              <span>{{ row.percent.toFixed(1) }}%</span>
            </div>
          }
        </div>
      }
      <header id="lobby-heading">
        <div id="lobby-place">
          <b>{{ (southGate() ? 'plaza.hud.southGate' : 'plaza.hud.prontera') | translate }}</b>
          @if (!southGate()) {
            <small>{{ 'plaza.hud.fountainSquare' | translate }}</small>
          }
        </div>

        <div id="lobby-actions">
          <button type="button" class="ro-btn" id="lobby-char" (click)="characterPanel.emit()">
            {{ 'global.character' | translate }} <kbd class="desktop-only">C</kbd>
          </button>
          @if (!southGate()) {
            <button type="button" class="ro-btn" id="lobby-switch" (click)="switchCharacter.emit()">
              {{ 'plaza.hud.switchCharacter' | translate }} <kbd class="desktop-only">X</kbd>
            </button>
          }
          @if (roomTrial && !southGate()) {
            <button type="button" class="ro-btn primary trial-depart" (click)="interact.emit('captain')">
              {{ 'stage.difficulty.depart' | translate }}
            </button>
          } @else {
            <button type="button" class="ro-btn" id="lobby-travel" (click)="travel.emit()">
              {{ (southGate() ? 'plaza.hud.returnToPlaza' : 'plaza.hud.goSouthGate') | translate }}
            </button>
          }
          <button
            type="button"
            class="ro-btn"
            id="lobby-options"
            [attr.aria-label]="'global.options' | translate"
            (click)="options.emit()"
          >
            ⚙ <kbd class="desktop-only">Esc</kbd>
          </button>
        </div>
      </header>

      @if (nearNpcId(); as npcId) {
        <button
          type="button"
          id="lobby-prompt"
          [attr.data-npc]="npcId"
          (click)="interact.emit(npcId)"
        >
          {{ promptLabel() | translate }} <kbd class="desktop-only">{{ 'plaza.hud.space' | translate }}</kbd>
        </button>
      }
    </div>
  `,
  styleUrl: './town-profile.css',
  styles: [
    `
      #lobby-ui {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 4;
      }
      #lobby-ui > :not(#lobby-heading),
      #lobby-heading > * {
        zoom: var(--ui);
      }
      #lobby-heading {
        display: contents;
      }
      #lobby-labels {
        position: absolute;
        inset: 0;
        overflow: hidden;
        zoom: 1 !important;
      }
      .lobby-name {
        position: absolute;
        left: 0;
        top: 0;
        white-space: nowrap;
        font-size: var(--fs-md);
        font-weight: 800;
        color: #fff;
        text-shadow:
          1px 1px 0 #000,
          -1px -1px 0 #000,
          1px -1px 0 #000,
          -1px 1px 0 #000;
        visibility: hidden;
        transform: translate(-10000px, -10000px);
        will-change: transform;
      }
      .lobby-name.npc {
        padding: 1px 8px;
        border-radius: 8px;
        color: var(--ro-blue-3);
        text-shadow: none;
        background: var(--hud-panel);
        border: 1px solid var(--ro-border);
        box-shadow: var(--hud-shadow);
      }
      #lobby-place {
        position: absolute;
        left: 50%;
        top: 12px;
        transform: translateX(-50%);
        text-align: center;
        padding: 4px 22px;
        border-radius: 14px;
        background: var(--hud-panel);
        border: 1px solid var(--ro-border);
        box-shadow: var(--hud-shadow);
      }
      #lobby-place b {
        display: block;
        font-size: var(--fs-lg);
        font-weight: 900;
        color: var(--ro-blue-3);
        letter-spacing: 1px;
      }
      #lobby-place small {
        font-size: var(--fs-sm);
        color: var(--ro-muted);
      }
      #lobby-actions {
        position: absolute;
        right: 12px;
        top: 12px;
        display: flex;
        gap: 6px;
        pointer-events: auto;
      }
      .trial-depart { min-height: 44px; min-width: 72px; }
      #lobby-actions .ro-btn {
        margin: 0;
        gap: 4px;
      }
      kbd {
        display: inline-block;
        padding: 0 5px;
        border-radius: 5px;
        font: inherit;
        font-size: var(--fs-xs);
        font-weight: 700;
        line-height: 16px;
        color: var(--ro-blue-3);
        text-shadow: none;
        letter-spacing: 0.2px;
        background: var(--ro-surface);
        border: 1px solid var(--ro-line);
        box-shadow: 0 1px 0 var(--ro-line);
      }
      #lobby-actions kbd {
        margin-left: 2px;
      }
      #lobby-prompt {
        position: absolute;
        left: 50%;
        bottom: 40px;
        transform: translateX(-50%);
        pointer-events: auto;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        font: inherit;
        font-size: var(--fs-lg);
        font-weight: 800;
        color: #fff;
        padding: 9px 22px;
        border-radius: 14px;
        background: var(--ro-title);
        border: 1px solid #2f4a8a;
        text-shadow: 1px 1px 0 #1d2d57;
        box-shadow:
          0 0 0 3px #ffffff80,
          0 6px 16px #0006;
        animation: lobby-prompt-in 0.2s ease-out;
      }
      #lobby-prompt kbd {
        margin-left: 8px;
      }
      @keyframes lobby-prompt-in {
        from {
          opacity: 0;
          transform: translate(-50%, 10px) scale(0.97);
        }
        to {
          opacity: 1;
          transform: translateX(-50%);
        }
      }
      @media (max-width: 720px), (max-height: 500px) {
        #lobby-place {
          top: 8px;
          padding: 3px 14px;
        }
        #lobby-place b {
          font-size: var(--fs-md);
        }
        #lobby-actions {
          top: auto;
          bottom: max(12px, env(safe-area-inset-bottom));
          right: auto;
          left: 50%;
          transform: translateX(-50%);
          inline-size: max-content;
          max-inline-size: calc((100% - 20px) / var(--ui));
          justify-content: center;
          flex-wrap: wrap;
        }
        #lobby-actions .ro-btn {
          white-space: nowrap;
          padding: 6px 12px;
        }
        #lobby-prompt {
          bottom: calc(max(12px, env(safe-area-inset-bottom)) + 50px);
          padding: 7px 18px;
          white-space: nowrap;
        }
      }
      @media (max-width: 720px), (max-height: 500px) {
        #lobby-ui:not(.south-gate) {
          display: flex;
          flex-direction: column-reverse;
          align-items: center;
          gap: 10px;
          padding-bottom: max(12px, env(safe-area-inset-bottom));
          box-sizing: border-box;
        }
        #lobby-ui:not(.south-gate) :is(#lobby-actions, #lobby-prompt) {
          position: static;
          transform: none;
          max-inline-size: calc(100% - 20px);
        }
        #lobby-ui:not(.south-gate) #lobby-prompt {
          animation: none;
          white-space: normal;
        }
        #lobby-actions .desktop-only,
        #lobby-prompt .desktop-only { display: none; }
      }
      @media (max-width: 600px) {
        .south-gate #lobby-heading {
          position: absolute;
          inset-block-start: max(8px, env(safe-area-inset-top));
          inset-inline: 10px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 5px 10px;
          padding: 5px 8px;
          border: 1px solid var(--ro-border);
          border-radius: 14px;
          background: var(--hud-panel);
          box-shadow: var(--hud-shadow);
        }
        .south-gate #lobby-place,
        .south-gate #lobby-actions {
          position: static;
          transform: none;
        }
        .south-gate #lobby-place {
          text-align: start;
          padding: 0;
          border: 0;
          background: none;
          box-shadow: none;
        }
        .south-gate #lobby-actions {
          margin-inline-start: auto;
          inline-size: auto;
          max-inline-size: 100%;
          justify-content: end;
        }
        .south-gate #lobby-actions .ro-btn {
          min-block-size: 36px;
        }
        .south-gate #lobby-actions .desktop-only {
          display: none;
        }
      }

    `,
  ],
})
/** 顯示城鎮角色狀態、地點與可用捷徑。試玩可直接找到遠征隊長。 */
export class PlazaHudComponent {
  protected readonly roomTrial = inject(ROOM_TRIAL_TOWN);
  readonly southGate = input(false);
  readonly npcs = input<readonly PlazaNpc[]>([]);
  /** 名稱旁顯示驚嘆號的 NPC。 */
  readonly alertNpcIds = input<readonly string[]>([]);
  readonly character = input<Character>();
  readonly portraitUrl = input('');
  protected readonly profile = computed(() => {
    const hero = this.character();
    if (!hero) return undefined;
    const advanced = activeAdvancement(hero);
    const job = getJob(hero.promotion ?? hero.job);
    const rank = characterJob(hero.job)?.rank ?? 1;
    // 舊存檔中已轉職的一轉角色無法再累積原職業經驗。
    const locked = hero.promotion && rank === 1;
    return {
      name: hero.name,
      initial: Array.from(hero.name)[0],
      jobKey: advanced ? advancedJobNameKey(advanced)
        : (hero.look.gender === 'f' ? job?.femaleNameKey : undefined) ?? job?.nameKey ?? hero.job,
      levels: [
        { key: 'plaza.hud.baseLevel', level: hero.level,
          percent: experiencePercent(hero.exp, baseExperienceToNext(hero.level), hero.level >= BASE_LEVEL_CAP) },
        ...(this.roomTrial ? [] : [{ key: 'plaza.hud.jobLevel', level: hero.jobLevel,
          percent: locked ? 0 : experiencePercent(hero.jobExp, jobExperienceToNext(hero.jobLevel, hero),
            hero.jobLevel >= jobLevelLimit(hero, rank)) }]),
      ],
    };
  });
  readonly nearNpcId = input<string | undefined>(undefined);
  readonly promptLabel = input('Hablar');

  @Output() interact = new EventEmitter<string>();
  @Output() characterPanel = new EventEmitter<void>();
  @Output() switchCharacter = new EventEmitter<void>();
  @Output() options = new EventEmitter<void>();
  @Output() travel = new EventEmitter<void>();

  @ViewChild('labelsContainer') private labelsContainer?: ElementRef<HTMLDivElement>;

  /**
   * 由遊戲迴圈在 Angular Zone 之外呼叫，直接寫入每個標籤的 DOM transform 與 visibility，
   * 不觸發 Angular 變更偵測。
   */
  updateLabelPositions(npcHeads: readonly ProjectedNpcHead[], playerPos?: ScreenPoint): void {
    const container = this.labelsContainer?.nativeElement;
    if (!container) return;

    const npcElements = new Map<string, HTMLElement>();
    for (const el of container.querySelectorAll<HTMLElement>('[data-npc-label]')) {
      const id = el.dataset['npcLabel'];
      if (id) npcElements.set(id, el);
    }

    const candidates: NpcLabelCandidate[] = [];
    for (const head of npcHeads) {
      const el = npcElements.get(head.id);
      if (!el) continue;
      candidates.push({
        id: head.id,
        x: head.x,
        y: head.y,
        width: el.offsetWidth || 72,
        height: el.offsetHeight || 20,
        visible: head.visible,
      });
    }

    const placed = layoutNpcLabels(candidates);
    for (const item of placed) {
      const el = npcElements.get(item.id);
      if (!el) continue;
      if (item.visible) {
        el.style.transform = `translate(${Math.round(item.x)}px, ${Math.round(item.y)}px) translate(-50%, -100%)`;
        el.style.visibility = 'visible';
      } else {
        el.style.visibility = 'hidden';
      }
    }

    const playerEl = container.querySelector<HTMLElement>('[data-player-label]');
    if (playerEl && playerPos) {
      if (playerPos.visible) {
        playerEl.style.transform = `translate(${Math.round(playerPos.x)}px, ${Math.round(playerPos.y)}px) translate(-50%, 0)`;
        playerEl.style.visibility = 'visible';
      } else {
        playerEl.style.visibility = 'hidden';
      }
    }
  }
}
