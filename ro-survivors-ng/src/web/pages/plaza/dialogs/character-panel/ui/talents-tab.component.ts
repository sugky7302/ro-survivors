import { validTalentLoadout, activeAdvancement, advancedJobNameKey } from '@game/characters';
import {
  ChangeDetectionStrategy,
  inject,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import type { Character } from '@game/characters';
import { getEquipmentById } from '@game/equipment';
import type { AccountStash } from '@game/inventory';
import { GearSlotKind, type WeaponType } from '@game/items';
import { getJob, getSecondJobs, type JobId } from '@game/jobs';
import {
  getJobLineage, getRemainingTalentPoints, getTalentPointsBudget,
  getTotalSpentPoints,
  TALENT_JOB_META
} from '@game/skills';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { NpcShortcutComponent, RoButtonDirective, type NpcShortcutRequest } from '@web/ui/controls';
import { TalentTreeBoardComponent } from '@web/ui/talent-tree';

/** 顯示角色職業的天賦配置，並轉送配點、配置及查詢操作。 */
@Component({
  selector: 'ro-talents-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TalentTreeBoardComponent, RoButtonDirective, TranslatePipe, NpcShortcutComponent],
  template: `
    @let active = activeJobId();
    @let label = (jobLabel(active) | translate);
    <div class="job-toolbar">
      <select #job data-testid="talent-job" [attr.aria-label]="'talent.panel.selectJob' | translate"
        (change)="selectJob(job.value)">
        @for (jobId of lineageJobs(); track jobId) {
          <option [value]="jobId" [selected]="active === jobId">{{ jobLabel(jobId) | translate }}</option>
        }
        @if (showLockedPromotion()) {
          <option disabled>{{ (hasPromotion() ? 'talent.panel.promotionLocked' : 'talent.panel.noPromotion') | translate }}</option>
        }
      </select>
      <strong class="job-available" aria-live="polite">
        {{ 'talent.panel.available' | translate: { n: remainingFor(active) } }}
      </strong>
      <button type="button" roButton size="small" data-testid="toggle-talent-loadouts"
        [attr.aria-expanded]="loadoutsOpen()" (click)="loadoutsOpen.set(!loadoutsOpen())">
        {{ 'character.talentLoadout.title' | translate }}
        @if (currentLoadout(); as name) { <span class="loadout-name">{{ name }}</span> }
        <span aria-hidden="true">▾</span>
      </button>
      <button type="button" roButton size="small" variant="danger"
        data-testid="reset-talents" [disabled]="spentFor(active) === 0"
        [attr.aria-label]="'talent.panel.resetJob' | translate: { job: label }"
        (click)="resetTalents.emit(active)">
        <span class="reset-wide">{{ 'talent.panel.resetJob' | translate: { job: label } }}</span>
        <span class="reset-compact">{{ 'talent.actions.confirmReset' | translate }}</span>
      </button>
      <div class="job-detail">
        {{ 'talent.panel.spent' | translate: { job: label, spent: spentFor(active), budget: budgetFor(active) } }}
        <span class="job-prior-compact">{{ priorSpent() }}</span>
      </div>
      @if (dirtyLoadout()) {
        <p class="job-note loadout-dirty" role="status">{{ 'character.talentLoadout.unsaved' | translate }}</p>
      }
      @if (canBrowseJob()) {
        <button class="job-browse" type="button" roButton size="small" (click)="browseJob.emit(active)">
          {{ 'wiki.flow.findJob' | translate }} →
        </button>
      }
      <ro-npc-shortcut class="job-npc-shortcut" npcId="chronicle" [availableNpcIds]="availableNpcIds()"
        (serviceRequested)="npcServiceRequested.emit($event)" />
      <span class="job-expedition">{{ 'talent.panel.expeditionHint' | translate }}</span>
    </div>
    @if (loadoutsOpen()) {
      <div class="loadouts">
        <form (submit)="$event.preventDefault(); storeLoadout()">
          <input #name maxlength="32" [value]="draftName()" [placeholder]="'character.talentLoadout.name' | translate"
            [attr.aria-label]="'character.talentLoadout.name' | translate" (input)="draftName.set(name.value)" />
          <button type="submit" roButton size="small" [disabled]="!draftName().trim()">
            {{ (exists() ? 'character.talentLoadout.overwrite' : 'character.talentLoadout.save') | translate }}
          </button>
        </form>
        @if (character().talentLoadouts?.length) {
          <div class="loadout-actions">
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
          </div>
          @if (selection() && !usable()) {
            <p class="job-note" role="status">{{ 'character.talentLoadout.invalid' | translate }}</p>
          }
        }
      </div>
    }
    @if (showLockedPromotion() && hasPromotion()) {
      <p class="job-note">{{ 'talent.panel.promotionHint' | translate }}</p>
    }

    <ro-talent-tree-board class="job-board" appearance="character"
      [treeJobId]="active"
      [currentJobId]="currentJob()"
      [jobLevel]="character().jobLevel"
      [allocations]="character().talents"
      [profile]="character()"
      [equippedWeaponType]="equippedWeaponType()"
      [hasShield]="hasShield()"
      (nodeAllocate)="allocateTalent.emit($event)"
      (nodeDeallocate)="deallocateTalent.emit($event)"
    >
      @if (canBrowseJob()) {
        <span talentBoardAction>
          <button type="button" roButton size="small" (click)="browseJob.emit(active)">
            {{ 'wiki.flow.findJob' | translate }} →
          </button>
        </span>
      }
      <div talentBoardFooter class="job-footer">
        <strong class="job-footer-wide">{{ 'talent.panel.editHint' | translate }}</strong>
        <span class="job-footer-wide job-footer-prior">{{ priorSpent() }}</span>
        <strong class="job-footer-compact">{{ 'talent.panel.onlyJob' | translate: { job: label } }}</strong>
        <span class="job-footer-compact">{{ 'talent.pool.hint' | translate }}</span>
      </div>
    </ro-talent-tree-board>
  `,
  styles: `
    :host { gap: 8px; }
    .job-toolbar, .loadouts form, .loadout-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    select, input {
      min-width: 0;
      min-height: 36px;
      padding: 5px 8px;
      font: inherit;
      color: var(--ro-text);
      background: var(--ro-surface);
      border: 1px solid var(--ro-line);
      border-radius: var(--radius-btn-sm);
    }
    .job-toolbar > select { max-width: min(40%, 18rem); }
    .job-available, .job-detail { color: var(--ro-blue-3); font-size: var(--fs-sm); }
    .job-toolbar > select { order:-3; }
    .job-detail { order:-2; }
    .job-available { order:-1; }
    .job-toolbar > button, .job-toolbar > select { min-width: 0; min-height: 29px; }
    .job-toolbar > select { background:var(--ro-panel-2); color:var(--ro-blue-3); font-weight:700; }
    .job-expedition { font-size:var(--fs-xs); color:var(--ro-muted); }
    .job-prior-compact, .job-footer-compact { display:none; }
    .job-toolbar > .danger {
      color: light-dark(#973b41, #ffc2c2);
      border-color: light-dark(#edcbca, #a76266);
      background: light-dark(#fff0ef, #593539);
      text-shadow: none;
    }
    .loadout-name { margin-inline: 4px; overflow-wrap: anywhere; }
    .loadouts {
      display: grid;
      gap: 6px;
      padding: 8px;
      border: 1px solid var(--ro-line);
      background: var(--ro-panel-2);
      border-radius: 10px;
    }
    .job-note { margin:0; font-size:var(--fs-xs); color:var(--ro-muted); }
    .job-footer { flex:1 1 auto; display:flex; gap:8px; }
    .job-footer-prior { margin-inline-start:auto; color:var(--ro-muted); }
    .job-board { flex: 1 1 0; min-height: 0; }
    .reset-compact { display: none; }
    @media (max-width: 600px) {
      .job-toolbar { gap: 5px; }
      .job-detail, .loadout-dirty { order: 1; flex-basis: 100%; color: var(--ro-muted); }
      .job-npc-shortcut { order: 2; }
      .reset-compact { display:inline; }
      .reset-wide, .job-expedition, .job-footer-wide, .job-browse { display:none; }
      .job-prior-compact { display:inline; }
      .job-prior-compact:not(:empty)::before { content:' · '; }
      .job-footer { display:grid; gap:2px; }
      .job-footer-compact { display:block; }
    }
    @media (max-height: 530px) {
      .job-board { flex: 1 1 auto; }
    }
  `,
})
/** 顯示角色可切換的職業天賦，並回報投點及重置操作。 */
export class TalentsTabComponent {
  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly initialJob = input<JobId>();
  readonly canBrowseJob = input(false);
  readonly availableNpcIds = input<ReadonlySet<string>>();
  readonly npcServiceRequested = output<NpcShortcutRequest>();
  readonly browseJob = output<JobId>();

  readonly saveLoadout = output<string>();
  readonly applyLoadout = output<string>();
  readonly deleteLoadout = output<string>();
  readonly loadoutsOpen = linkedSignal(() => { this.characterId(); return false; });
  readonly draftName = linkedSignal(() => { this.characterId(); return ''; });
  readonly selected = linkedSignal(() => { this.characterId(); return ''; });
  readonly exists = computed(() => this.character().talentLoadouts?.some(item => item.name === this.draftName().trim()));
  readonly matchingLoadout = computed(() => {
    const { talentLoadouts, talents } = this.character();
    const entries = Object.entries(talents);
    const matches = talentLoadouts?.filter(item =>
      Object.keys(item.talents).length === entries.length && entries.every(([id, points]) => item.talents[id] === points),
    );
    return matches?.find(item => item.name === this.selected())?.name ?? matches?.[0]?.name;
  });
  /** 配點有變更時記住這次開窗中最後相符的配置。 */
  readonly currentLoadout = linkedSignal({
    source: () => ({ id: this.characterId(), matching: this.matchingLoadout(), loadouts: this.character().talentLoadouts }),
    computation: ({ id, matching, loadouts }, previous): string | undefined =>
      matching ?? (previous?.source.id === id ? loadouts?.find(item => item.name === previous?.value)?.name : undefined),
  });
  readonly dirtyLoadout = computed(() =>
    !this.matchingLoadout() && (!!this.currentLoadout() || Object.keys(this.character().talents).length > 0),
  );
  readonly selection = computed(() => this.character().talentLoadouts?.find(item => item.name === this.selected()));
  readonly usable = computed(() => {
    const item = this.selection();
    return !!item && validTalentLoadout(this.character(), item);
  });

  readonly allocateTalent = output<string>();
  readonly deallocateTalent = output<string>();
  readonly resetTalents = output<JobId>();
  private readonly characterId = computed(() => this.character().id);
  readonly currentJob = computed(() => this.character().promotion ?? this.character().job);
  /** 換角或轉職時預選現職。同一角色的配點更新會保留手動選擇。 */
  readonly activeJobId = linkedSignal({
    source: () => ({ id: this.characterId(), job: this.currentJob(), chosen: this.initialJob() }),
    computation: ({ job, chosen }) => chosen && getJobLineage(job).includes(chosen) ? chosen : job,
  });
  readonly lineageJobs = computed(() => getJobLineage(this.currentJob()));
  readonly hasPromotion = computed(() => getSecondJobs(this.currentJob()).length > 0);
  private readonly i18n = inject(TranslateService);
  readonly priorSpent = computed(() => this.lineageJobs()
    .filter(job => job !== this.activeJobId())
    .map(job => this.i18n.t('talent.panel.spent', {
      job: this.i18n.t(this.jobLabel(job)), spent: this.spentFor(job), budget: this.budgetFor(job),
    })).join(' · '));
  readonly showLockedPromotion = computed(() => TALENT_JOB_META[this.currentJob()]?.rank === 1);

  /** 僅可切換角色實際擁有的天賦池。 */
  selectJob(value: string): void {
    const job = this.lineageJobs().find(id => id === value);
    if (job) this.activeJobId.set(job);
  }

  /** 儲存完整職系目前的配點，留下所選配置供套用或刪除。 */
  storeLoadout(): void {
    const name = this.draftName().trim();
    if (!name) return;
    this.saveLoadout.emit(name);
    this.selected.set(name);
    this.draftName.set('');
  }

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
