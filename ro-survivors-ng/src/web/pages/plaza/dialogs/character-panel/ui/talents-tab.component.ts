import { activeAdvancement, advancedJobNameKey } from '@game/characters';
/**
 * 角色面板 — 天賦分頁（#cp-tab-talents）。
 * 複用 web/ui/talent-tree 之 TalentTreeBoardComponent，支援一轉／二轉頁籤切換、加退點、免費重置天賦與 200 卡普拉重置二轉專精。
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
import type { AccountStash } from '@game/inventory';
import type { Character } from '@game/characters';
import { getEquipmentById } from '@game/equipment';
import { GearSlotKind, type WeaponType } from '@game/items';
import { getJob, JobId } from '@game/jobs';
import {
  equippedRuneKeys, SPEC_RESET_KAFRA_COST, TALENT_JOB_META, getJobLineage, getRemainingTalentPoints, getTalentPointsBudget,
  getTotalSpentPoints,
} from '@game/skills';
import { TalentTreeBoardComponent } from '@web/ui/talent-tree';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';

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
            <span>{{ 'job.rank.second' | translate }}</span>
            <span class="tree-lock" aria-hidden="true">🔒</span>
          </button>
        }
      </div>

      <ro-talent-tree-board
        [treeJobId]="activeJobId()"
        [currentJobId]="currentJob()"
        [jobLevel]="character().jobLevel" [runeKeys]="keys()"
        [allocations]="character().talents"
        [profile]="character()" [lockedSpec]="effectiveLockedSpec()"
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
        {{ 'talent.panel.allocationHint' | translate }}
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
            {{ 'talent.specialization.reset' | translate }}
            <span [class.ro-shortage]="stash().kafra < specResetCost">({{ specResetCost }} Kafra)</span>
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
          {{ 'talent.actions.reset' | translate }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .cp-tab-scroll {
      --ro-talent-tooltip-font-size: var(--fs-md);
    }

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
      background: linear-gradient(var(--ro-surface), light-dark(#e2e8f7, var(--ro-panel-2)));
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
      background: linear-gradient(light-dark(#edf4ff, var(--ro-surface)), light-dark(#b4caf2, var(--ro-selected)));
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
/** 顯示角色可切換的職業天賦，並回報投點及重置操作。 */
export class TalentsTabComponent {
  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();

  readonly keys = computed(() => equippedRuneKeys(this.character(), this.stash().inventory));
  readonly allocateTalent = output<string>();
  readonly deallocateTalent = output<string>();
  readonly resetTalents = output<JobId>();
  readonly resetSpec = output<void>();
  readonly chooseSpec = output<number>();

  readonly specResetCost = SPEC_RESET_KAFRA_COST;
  readonly activeJobId = signal<JobId>(JobId.Swordsman);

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

  /** 未穿戴武器時保留空值，供天賦棋盤略過類型判定。 */
  readonly equippedWeaponType = computed<WeaponType | null>(() => {
    const uid = this.character().equipped['weapon'];
    if (!uid) return null;
    const gear = this.stash().inventory.find((g) => g.uid === uid);
    return gear ? (getEquipmentById(gear.itemId)?.wtype ?? null) : null;
  });

  /** 雙持時副手是武器，不能啟用盾牌天賦。 */
  readonly hasShield = computed(() => {
    const uid = this.character().equipped['shield'];
    const gear = uid && this.stash().inventory.find(item => item.uid === uid);
    return !!gear && getEquipmentById(gear.itemId)?.slot === GearSlotKind.Shield;
  });

  /** 前職剩餘點數以轉職時的等級為準。 */
  remainingFor(jobId: JobId): number {
    const char = this.character();
    return getRemainingTalentPoints(this.currentJob(), char.jobLevel, char.talents, jobId, char);
  }

  /** 根據目前角色的職業紀錄取得預算。 */
  budgetFor(jobId: JobId): number {
    const char = this.character();
    return getTalentPointsBudget(this.currentJob(), char.jobLevel, jobId, char);
  }

  /** 只累計目前頁籤所屬節點。 */
  spentFor(jobId: JobId): number {
    return getTotalSpentPoints(this.character().talents, jobId);
  }

  /** 原職業和進階職業共用天賦樹，只有目前職業頁籤改用進階名稱。 */
  jobLabel(jobId: JobId): string {
    const route = activeAdvancement(this.character());
    if (route && jobId === this.currentJob()) return advancedJobNameKey(route);
    const job = getJob(jobId);
    return (this.character().look.gender === 'f' ? job?.femaleNameKey : undefined) ?? job?.nameKey ?? jobId;
  }
}
