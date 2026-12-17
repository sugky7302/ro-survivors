import { validTalentLoadout, activeAdvancement, advancedJobNameKey } from '@game/characters';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import type { Character } from '@game/characters';
import { getEquipmentById } from '@game/equipment';
import type { AccountStash } from '@game/inventory';
import { GearSlotKind, type WeaponType } from '@game/items';
import { getJob, JobId } from '@game/jobs';
import {
  getJobLineage, getRemainingTalentPoints, getTalentPointsBudget,
  getTotalSpentPoints,
  TALENT_JOB_META
} from '@game/skills';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';
import { TalentTreeBoardComponent } from '@web/ui/talent-tree';

@Component({
  selector: 'ro-talents-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TalentTreeBoardComponent, RoButtonDirective, TranslatePipe],
  template: `
    <div class="cp-tab-scroll">
      <div class="job-switch loadouts">
        <input #name maxlength="32" [placeholder]="'character.talentLoadout.name' | translate"
          [attr.aria-label]="'character.talentLoadout.name' | translate" (input)="draftName.set(name.value.trim())" />
        <button type="button" roButton size="small" [disabled]="!draftName()"
          (click)="saveLoadout.emit(draftName()); selected.set(draftName()); name.value = ''; draftName.set('')">
          {{ (exists() ? 'character.talentLoadout.overwrite' : 'character.talentLoadout.save') | translate }}
        </button>
        @if (character().talentLoadouts?.length) {
          <select #choice [attr.aria-label]="'character.talentLoadout.title' | translate"
            [value]="selected()" (change)="selected.set(choice.value)">
            <option value="">{{ 'character.talentLoadout.title' | translate }}</option>
            @for (item of character().talentLoadouts; track item.name) {
              <option [value]="item.name" [selected]="item.name === selected()">{{ item.name }}</option>
            }
          </select>
          <button type="button" roButton size="small" [disabled]="!usable()"
            (click)="applyLoadout.emit(selected())">{{ 'character.talentLoadout.apply' | translate }}</button>
          <button type="button" roButton size="small" [disabled]="!selection()"
            (click)="deleteLoadout.emit(selected())">{{ 'character.talentLoadout.delete' | translate }}</button>
          @if (selection() && !usable()) { <span>{{ 'character.talentLoadout.invalid' | translate }}</span> }
        }
      </div>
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
        [jobLevel]="character().jobLevel"
        [allocations]="character().talents"
        [profile]="character()"
        [equippedWeaponType]="equippedWeaponType()"
        [hasShield]="hasShield()"
        (nodeAllocate)="allocateTalent.emit($event)"
        (nodeDeallocate)="deallocateTalent.emit($event)"
      />
    </div>

    <div class="btn-row cp-reset-row">
      <span class="muted">
        {{ 'talent.panel.allocationHint' | translate }}
      </span>
      <div class="cp-reset-actions">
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
    .job-switch {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }

    .loadouts input, .loadouts select {
      flex: 1 1 130px;
      min-width: 0;
      padding: 6px;
      font: inherit;
      color: var(--ro-text);
      background: var(--ro-surface);
      border: 1px solid var(--ro-line);
      border-radius: var(--radius-btn-sm);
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

  readonly saveLoadout = output<string>();
  readonly applyLoadout = output<string>();
  readonly deleteLoadout = output<string>();
  readonly draftName = signal('');
  readonly selected = signal('');
  readonly exists = computed(() => this.character().talentLoadouts?.some(item => item.name === this.draftName()));
  readonly selection = computed(() => this.character().talentLoadouts?.find(item => item.name === this.selected()));
  readonly usable = computed(() => {
    const item = this.selection();
    return !!item && validTalentLoadout(this.character(), item);
  });

  readonly allocateTalent = output<string>();
  readonly deallocateTalent = output<string>();
  readonly resetTalents = output<JobId>();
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

  readonly spentInActiveJob = computed(() =>
    getTotalSpentPoints(this.character().talents, this.activeJobId()),
  );

  /** 未穿戴武器時保留空值，讓卡片標示缺少裝備。 */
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

  /** 原職業和進階職業共用天賦池，只有目前職業頁籤改用進階名稱。 */
  jobLabel(jobId: JobId): string {
    const route = activeAdvancement(this.character());
    if (route && jobId === this.currentJob()) return advancedJobNameKey(route);
    const job = getJob(jobId);
    return (this.character().look.gender === 'f' ? job?.femaleNameKey : undefined) ?? job?.nameKey ?? jobId;
  }
}
