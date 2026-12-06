/**
 * 角色面板 — 天賦分頁（#cp-tab-talents）。
 * 複用 features/talent-tree 之 TalentTreeBoardComponent，支援一轉／二轉頁籤切換、加退點、免費重置天賦與 200 卡普拉重置二轉專精。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import type { AccountStash } from '@entities/account-stash';
import type { Character } from '@entities/character';
import { getEquipmentById } from '@entities/item';
import { getJob, type JobId } from '@entities/job';
import {
  SPEC_RESET_KAFRA_COST,
  TALENT_JOB_META,
  getJobLineage,
  getRemainingTalentPoints,
  getTalentPointsBudget,
  getTotalSpentPoints,
} from '@entities/talent';
import { TalentTreeBoardComponent } from '@features/talent-tree';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';

@Component({
  selector: 'ro-talents-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TalentTreeBoardComponent, RoButtonDirective, TranslatePipe],
  template: `
    <div class="cp-tab-scroll">
      <div class="job-switch tree-jobs">
        @for (jobId of lineageJobs(); track jobId) {
          <button
            type="button"
            class="pill-btn"
            [class.active]="activeJobId() === jobId"
            [attr.aria-pressed]="activeJobId() === jobId"
            (click)="activeJobId.set(jobId)"
          >
            <span>{{ jobLabel(jobId) | translate }}</span>
            <span class="pts-tag">{{ spentFor(jobId) }}/{{ budgetFor(jobId) }}</span>
          </button>
        }
        @if (showLockedPromotion()) {
          <button type="button" class="pill-btn locked" disabled>
            <span>{{ '2nd job' | translate }}</span>
            <span class="tree-lock" aria-hidden="true">🔒</span>
          </button>
        }
      </div>

      <ro-talent-tree-board
        [treeJobId]="activeJobId()"
        [currentJobId]="currentJob()"
        [jobLevel]="character().jobLevel"
        [allocations]="character().talents"
        [lockedSpec]="effectiveLockedSpec()"
        [requireSpecialization]="isSpecializationTree()"
        [equippedWeaponType]="equippedWeaponType()"
        [hasShield]="hasShield()"
        instanceId="cp-tt"
        (nodeAllocate)="allocateTalent.emit($event)"
        (nodeDeallocate)="deallocateTalent.emit($event)"
        (selectSpecialization)="chooseSpec.emit($event)"
      />
    </div>

    <div class="btn-row cp-reset-row">
      <span class="muted">
        {{ 'Clic: añadir punto · Clic derecho: quitar' | translate }}
      </span>
      <div class="cp-reset-actions">
        @if (showSpecReset()) {
          <button
            type="button"
            roButton
            size="small"
            data-testid="reset-specialization"
            (click)="resetSpec.emit()"
          >
            {{ 'Reiniciar especialización' | translate }} ({{ specResetCost }} Kafra)
          </button>
        }
        <button
          type="button"
          roButton
          size="small"
          id="cp-reset"
          data-testid="reset-talents"
          [disabled]="spentInActiveJob() === 0"
          (click)="resetTalents.emit(activeJobId())"
        >
          {{ 'Reiniciar talentos' | translate }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .job-switch {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }

    .pill-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 1px solid var(--ro-line);
      background: linear-gradient(#fff, #e2e8f7);
      color: var(--ro-text);
      font: inherit;
      font-size: var(--fs-sm);
      font-weight: 800;
      padding: 5px 12px;
      border-radius: var(--radius-btn-sm);
      box-shadow: 0 2px #bcc7e6;
      cursor: pointer;
    }

    .pill-btn.active {
      background: linear-gradient(#edf4ff, #b4caf2);
      border-color: var(--ro-blue-2);
      color: var(--ro-blue-3);
    }

    .pts-tag {
      font-size: var(--fs-xs);
      opacity: 0.85;
    }

    .tree-lock {
      font-size: var(--fs-xs);
    }

    .pill-btn:disabled {
      opacity: 0.7;
      cursor: default;
    }

    .muted {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }
  `,
})
export class TalentsTabComponent {
  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();

  readonly allocateTalent = output<string>();
  readonly deallocateTalent = output<string>();
  readonly resetTalents = output<string>();
  readonly resetSpec = output<void>();
  readonly chooseSpec = output<number>();

  readonly specResetCost = SPEC_RESET_KAFRA_COST;
  readonly activeJobId = signal<string>('swordsman');

  readonly currentJob = computed(() => this.character().promotion ?? this.character().job);
  readonly lineageJobs = computed(() => getJobLineage(this.currentJob()));
  readonly showLockedPromotion = computed(() => TALENT_JOB_META[this.currentJob()]?.rank === 1);

  constructor() {
    effect(() => {
      const lineage = this.lineageJobs();
      const cur = this.activeJobId();
      if (!lineage.includes(cur)) {
        this.activeJobId.set(this.currentJob());
      }
    });
  }

  readonly isSpecializationTree = computed(() => (TALENT_JOB_META[this.activeJobId()]?.rank ?? 1) >= 2);
  readonly effectiveLockedSpec = computed(() => this.isSpecializationTree() ? this.character().spec : undefined);

  readonly showSpecReset = computed(() => {
    const char = this.character();
    return this.isSpecializationTree() && this.activeJobId() === this.currentJob() && char.spec !== undefined;
  });

  readonly spentInActiveJob = computed(() =>
    getTotalSpentPoints(this.character().talents, this.activeJobId()),
  );

  readonly equippedWeaponType = computed<string | null>(() => {
    const uid = this.character().equipped['weapon'];
    if (!uid) return null;
    const gear = this.stash().inventory.find((g) => g.uid === uid);
    return gear ? (getEquipmentById(gear.itemId)?.wtype ?? null) : null;
  });

  readonly hasShield = computed<boolean>(() => Boolean(this.character().equipped['shield']));

  remainingFor(jobId: string): number {
    const char = this.character();
    return getRemainingTalentPoints(this.currentJob(), char.jobLevel, char.talents, jobId);
  }

  budgetFor(jobId: string): number {
    const char = this.character();
    return getTalentPointsBudget(this.currentJob(), char.jobLevel, jobId);
  }

  spentFor(jobId: string): number {
    return getTotalSpentPoints(this.character().talents, jobId);
  }

  jobLabel(jobId: string): string {
    const job = getJob(jobId as JobId);
    return (this.character().look.gender === 'f' ? job?.nameF : undefined) ?? job?.name ?? jobId;
  }
}
