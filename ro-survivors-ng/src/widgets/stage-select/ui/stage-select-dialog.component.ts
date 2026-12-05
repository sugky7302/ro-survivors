/**
 * 遠征關卡選擇視窗（#stages / Expediciones）。
 * 整合 12 個關卡清單、橫幅預覽、解鎖檢核標籤、怪物／Mini／MVP 資訊卡、NEW 未讀標記、
 * 故事入口與跨角色跳過故事，以及內嵌難度設定面板（DifficultyPanelComponent）。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { Character } from '@entities/character';
import { clearTier3Modifiers, DEFAULT_DIFFICULTY, TIER3_MODIFIER_MIN_STAGE_TIER, type DifficultyConfig } from '@entities/difficulty';
import { getMonster, type MonsterDef } from '@entities/monster';
import {
  STAGES,
  evaluateStageUnlock,
  type StageDefinition,
  type StageUnlockStatus,
} from '@entities/stage';
import { DifficultyPanelComponent, DifficultyRepository } from '@features/difficulty';
import { resolveStageBannerUrl } from '@shared/lib/assets';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import { StagesSeenRepository } from '../api/stages-seen.repository';
import { applySkipStageStory, canSkipStageStory } from '../model/stage-select.rules';

export interface StageLaunchEvent {
  readonly stageId: string;
  readonly isStory: boolean;
  readonly difficulty: DifficultyConfig;
}

export interface StageStorySkippedEvent {
  readonly storyId: string;
  readonly character: Character;
}

interface StageRowVm {
  readonly index: number;
  readonly stage: StageDefinition;
  readonly unlock: StageUnlockStatus;
  readonly isNew: boolean;
}

@Component({
  selector: 'ro-stage-select-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoButtonDirective, DifficultyPanelComponent, TranslatePipe],
  template: `
    <ro-window
      class="stages-window"
      [windowTitle]="'Expediciones' | translate"
      [closable]="true"
      [closeLabel]="'Cerrar' | translate"
      (closed)="closed.emit()"
    >
      <div class="stages-body">
        <aside class="stg-side">
          <div class="stg-gs">
            <span>{{ 'Gearscore' | translate }}</span>
            <b>{{ gearScore() }}</b>
          </div>

          <div class="stg-list">
            @for (row of stageRows(); track row.stage.id) {
              <button
                type="button"
                class="stg-row"
                [class.sel]="selectedIndex() === row.index"
                [class.locked]="!row.unlock.unlocked"
                [class.cleared]="row.unlock.cleared"
                [attr.data-stage]="row.stage.id"
                (click)="selectStage(row.index)"
              >
                <div class="stg-row-top">
                  <b>{{ row.stage.name | translate }}</b>
                  <span class="tier-tag">T{{ row.stage.tier }}</span>
                  @if (row.isNew) {
                    <span class="stg-new">NEW</span>
                  }
                </div>
                <div class="stg-row-sub">
                  <span>Lv {{ row.stage.levels }}</span>
                  @if (row.stage.gsMin > 0) {
                    <span>· GS {{ row.stage.gsMin }}</span>
                  }
                  @if (row.stage.season) {
                    <span class="season-tag">★</span>
                  }
                </div>
              </button>
            }
          </div>
        </aside>

        <section class="stg-detail">
          @if (selectedRow(); as row) {
            <div class="banner-box">
              @for (stage of [row.stage]; track stage.id) {
                <img [src]="bannerUrl(stage.id)" alt="" (error)="onBannerError($event)" />
              }
              <div class="banner-overlay">
                <h3>{{ row.stage.name | translate }}</h3>
                <span>{{ row.stage.place | translate }} · Lv {{ row.stage.levels }} · Tier {{ row.stage.tier }}</span>
              </div>
            </div>

            <div class="req-strip">
              @if (row.unlock.needMvpStage; as prev) {
                <span class="req-chip" [class.ok]="row.unlock.mvpOk" [class.bad]="!row.unlock.mvpOk">
                  {{ row.unlock.mvpOk ? '✓' : '✗' }} MVP: {{ prev.mvp.id }}
                </span>
              }
              <span class="req-chip" [class.ok]="row.unlock.gsOk" [class.bad]="!row.unlock.gsOk">
                {{ row.unlock.gsOk ? '✓' : '✗' }} GS ≥ {{ row.stage.gsMin }}
              </span>
              @if (row.stage.jobLvMin) {
                <span class="req-chip" [class.ok]="row.unlock.jobOk" [class.bad]="!row.unlock.jobOk">
                  {{ row.unlock.jobOk ? '✓' : '✗' }} Job Lv ≥ {{ row.stage.jobLvMin }}
                </span>
              }
              @if (row.stage.story) {
                <span class="req-chip" [class.ok]="row.unlock.storyOk" [class.bad]="!row.unlock.storyOk">
                  {{ row.unlock.storyOk ? '✓' : '✗' }} {{ 'Historia' | translate }}
                </span>
              }
            </div>

            <div class="mobs-box">
              <div class="mob-group">
                <span class="mob-lbl">Mobs</span>
                <div class="mob-chips">
                  @for (mobId of row.stage.monsters; track mobId) {
                    <button
                      type="button"
                      class="mob-chip"
                      (mouseenter)="hoveredMob.set(monsterOf(mobId))"
                      (click)="hoveredMob.set(monsterOf(mobId))"
                    >
                      {{ monsterName(mobId) }}
                    </button>
                  }
                </div>
              </div>
              <div class="mob-group">
                <span class="mob-lbl">{{ 'Mini / MVP' | translate }}</span>
                <div class="mob-chips">
                  @for (mini of row.stage.minis; track mini.id) {
                    <button
                      type="button"
                      class="mob-chip mini"
                      (mouseenter)="hoveredMob.set(monsterOf(mini.id))"
                      (click)="hoveredMob.set(monsterOf(mini.id))"
                    >
                      {{ monsterName(mini.id) }}
                    </button>
                  }
                  <button
                    type="button"
                    class="mob-chip mvp"
                    (mouseenter)="hoveredMob.set(monsterOf(row.stage.mvp.id))"
                    (click)="hoveredMob.set(monsterOf(row.stage.mvp.id))"
                  >
                    ★ {{ monsterName(row.stage.mvp.id) }}
                  </button>
                </div>
              </div>

              @if (hoveredMob(); as mob) {
                <div class="mob-preview">
                  <b>{{ mob.name }}</b>
                  <span>Lv {{ mob.level }} · HP {{ mob.hp }} · DMG {{ mob.damage }} · EXP {{ mob.exp }}</span>
                </div>
              }
            </div>

            <ro-difficulty-panel
              [(config)]="difficulty"
              [stageTier]="row.stage.tier"
              [solo]="true"
            />
          }
        </section>
      </div>

      <div roWindowFooter class="btn-row pad">
        <button type="button" roButton (click)="closed.emit()">
          {{ 'Cerrar' | translate }}
        </button>
        <span class="spacer"></span>
        @if (canSkipStory()) {
          <button type="button" roButton data-action="skip-story" (click)="onSkipStory()">
            {{ 'Saltar historia' | translate }}
          </button>
        }
        @if (selectedRow()?.stage?.story || selectedRow()?.stage?.storyOnly) {
          <button
            type="button"
            roButton
            [disabled]="!selectedRow()?.unlock?.unlocked || selectedRow()?.unlock?.closed"
            (click)="onLaunch(true)"
          >
            {{ 'Historia' | translate }}
          </button>
        }
        <button
          type="button"
          roButton
          variant="primary"
          data-action="depart"
          [disabled]="!canStartNormal()"
          (click)="onLaunch(false)"
        >
          {{ 'Partir' | translate }}
        </button>
      </div>
    </ro-window>
  `,
  styles: `
    .stages-window {
      width: min(920px, calc(100vw - 24px));
      max-height: calc(100dvh - 28px);
    }

    .stages-body {
      display: grid;
      grid-template-columns: 260px 1fr;
      gap: 12px;
      min-height: 440px;
    }

    .stg-side {
      display: flex;
      flex-direction: column;
      gap: 8px;
      border-right: 1px solid var(--ro-line);
      padding-right: 10px;
    }

    .stg-gs {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 10px;
      border-radius: 10px;
      background: #eef3ff;
      border: 1px solid #c5d4f5;
      font-size: var(--fs-xs);
    }

    .stg-gs b {
      font-size: var(--fs-md);
      color: var(--ro-blue-3);
    }

    .stg-list {
      display: flex;
      flex-direction: column;
      gap: 5px;
      max-height: 420px;
      overflow-y: auto;
    }

    .stg-row {
      padding: 7px 9px;
      border-radius: 10px;
      border: 1px solid var(--ro-line);
      background: #fff;
      text-align: left;
      font: inherit;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .stg-row.sel,
    .stg-row:hover {
      border-color: var(--ro-blue-2);
      background: #eef3ff;
    }

    .stg-row.locked {
      opacity: 0.62;
    }

    .stg-row-top {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: var(--fs-xs);
      color: var(--ro-blue-3);
    }

    .stg-row-top b {
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .tier-tag {
      font-size: 10px;
      font-weight: 900;
      padding: 0 5px;
      border-radius: 6px;
      background: var(--ro-panel-2);
      color: var(--ro-muted);
    }

    .stg-new {
      font-size: 9px;
      font-weight: 900;
      padding: 1px 5px;
      border-radius: 999px;
      background: var(--ro-red);
      color: #fff;
    }

    .stg-row-sub {
      font-size: 11px;
      color: var(--ro-muted);
      display: flex;
      gap: 4px;
    }

    .season-tag {
      color: var(--ro-gold);
    }

    .stg-detail {
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 480px;
      overflow-y: auto;
    }

    .banner-box {
      position: relative;
      height: 112px;
      border-radius: 12px;
      overflow: hidden;
      background: linear-gradient(135deg, #2d4789, #5a7bc5);
      border: 1px solid var(--ro-border);
    }

    .banner-box img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .banner-overlay {
      position: absolute;
      inset: 0;
      padding: 10px 14px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      background: linear-gradient(180deg, transparent 20%, rgba(20, 30, 56, 0.8));
      color: #fff;
    }

    .banner-overlay h3 {
      margin: 0;
      font-size: var(--fs-lg);
      font-weight: 900;
    }

    .banner-overlay span {
      font-size: var(--fs-xs);
      opacity: 0.9;
    }

    .req-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .req-chip {
      font-size: var(--fs-xs);
      font-weight: 800;
      padding: 3px 9px;
      border-radius: 999px;
      border: 1px solid var(--ro-line);
    }

    .req-chip.ok {
      background: #e7f6eb;
      border-color: #95cf9f;
      color: #1f6b33;
    }

    .req-chip.bad {
      background: #fff0f0;
      border-color: #e6a8a8;
      color: #a62626;
    }

    .mobs-box {
      padding: 8px 10px;
      border-radius: 10px;
      background: #fff;
      border: 1px solid var(--ro-line);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .mob-group {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .mob-lbl {
      font-size: 11px;
      font-weight: 900;
      color: var(--ro-muted);
      min-width: 60px;
    }

    .mob-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .mob-chip {
      border: 1px solid var(--ro-line);
      background: var(--ro-panel);
      color: var(--ro-text);
      font: inherit;
      font-size: 11px;
      font-weight: 800;
      padding: 2px 8px;
      border-radius: 999px;
      cursor: pointer;
    }

    .mob-chip.mini {
      border-color: #d7b774;
      background: #fff8e8;
    }

    .mob-chip.mvp {
      border-color: #df9191;
      background: #fff0f0;
      color: #a62626;
    }

    .mob-preview {
      display: flex;
      justify-content: space-between;
      padding: 5px 8px;
      border-radius: 8px;
      background: var(--ro-panel-2);
      font-size: var(--fs-xs);
    }

    @media (max-width: 740px) {
      .stages-body {
        grid-template-columns: 1fr;
      }

      .stg-side {
        border-right: 0;
        border-bottom: 1px solid var(--ro-line);
        padding-right: 0;
        padding-bottom: 8px;
      }
    }
  `,
})
export class StageSelectDialogComponent {
  private readonly diffRepo = inject(DifficultyRepository);
  private readonly seenRepo = inject(StagesSeenRepository);

  readonly character = input.required<Character>();
  readonly gearScore = input<number>(0);
  readonly otherCharacters = input<readonly Pick<Character, 'id' | 'stagesCleared' | 'promotion'>[]>([]);

  readonly launched = output<StageLaunchEvent>();
  readonly storySkipped = output<StageStorySkippedEvent>();
  readonly closed = output<void>();

  readonly selectedIndex = signal<number>(0);
  readonly seenStages = signal<readonly string[]>([]);
  readonly difficulty = signal<DifficultyConfig>({ ...DEFAULT_DIFFICULTY, pace: 1, bank: 0, easy: 0 });
  readonly hoveredMob = signal<MonsterDef | null>(null);

  constructor() {
    this.difficulty.set(this.diffRepo.load(true));
    effect(() => {
      const charId = this.character().id;
      this.seenStages.set(this.seenRepo.readSeen(charId));
    });
  }

  readonly stageRows = computed<readonly StageRowVm[]>(() => {
    const char = this.character();
    const gs = this.gearScore();
    const seen = new Set(this.seenStages());
    return STAGES.map((stage, index) => {
      const unlock = evaluateStageUnlock(
        {
          jobLevel: char.jobLevel,
          gearScore: gs,
          mvpsDefeated: char.mvpsDefeated,
          stagesCleared: char.stagesCleared,
          promotion: char.promotion,
        },
        index,
      )!;
      const isNew = unlock.unlocked && index > 0 && !stage.season && !seen.has(stage.id);
      return { index, stage, unlock, isNew };
    });
  });

  readonly selectedRow = computed<StageRowVm | null>(
    () => this.stageRows()[this.selectedIndex()] ?? this.stageRows()[0] ?? null,
  );

  readonly canSkipStory = computed(() => {
    const row = this.selectedRow();
    if (!row || !row.unlock.unlocked || row.unlock.closed) return false;
    return canSkipStageStory(row.stage.story ?? (row.stage.storyOnly ? row.stage.id : undefined), this.character(), this.otherCharacters());
  });

  readonly canStartNormal = computed(() => {
    const row = this.selectedRow();
    if (!row) return false;
    return row.unlock.unlocked && row.unlock.storyOk && !row.unlock.closed && !row.stage.storyOnly;
  });

  selectStage(index: number): void {
    this.selectedIndex.set(index);
    this.hoveredMob.set(null);
    const row = this.stageRows()[index];
    if (row && row.unlock.unlocked) {
      this.seenStages.set(this.seenRepo.markSeen(this.character().id, row.stage.id));
    }
  }

  bannerUrl(stageId: string): string {
    return resolveStageBannerUrl(stageId);
  }

  onBannerError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img) img.style.display = 'none';
  }

  monsterOf(mobId: string): MonsterDef | null {
    return getMonster(mobId) ?? null;
  }

  monsterName(mobId: string): string {
    return getMonster(mobId)?.name ?? mobId;
  }

  onSkipStory(): void {
    if (!this.canSkipStory()) return;
    const stage = this.selectedRow()?.stage;
    const storyId = stage?.story ?? (stage?.storyOnly ? stage.id : undefined);
    if (!storyId) return;
    const updated = applySkipStageStory(this.character(), storyId);
    this.storySkipped.emit({ storyId, character: updated });
  }

  onLaunch(isStory: boolean): void {
    const row = this.selectedRow();
    if (!row || !row.unlock.unlocked || row.unlock.closed) return;
    if (isStory ? !(row.stage.story || row.stage.storyOnly) : !this.canStartNormal()) return;
    const preferences = this.difficulty();
    const pending = row.stage.tier >= TIER3_MODIFIER_MIN_STAGE_TIER ? preferences : clearTier3Modifiers(preferences);
    const savedDiff = this.diffRepo.save(pending, true);
    this.difficulty.set(savedDiff);
    const stageId = isStory && row.stage.story ? row.stage.story : row.stage.id;
    this.launched.emit({ stageId, isStory, difficulty: savedDiff });
  }
}
