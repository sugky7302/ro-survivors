import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { type AdvancedProfile } from '@game/characters';
import type { WeaponType } from '@game/items';
import type { JobId } from '@game/jobs';
import {
  RUNE_TALENTS,
  canAllocateTalent,
  canBuyRuneTalent,
  canDeallocateTalent,
  characterTalents,
  getBranchSpentPoints, getJobBranches,
  talentBranchKey,
  talentCardText,
  talentCost,
  type TalentAllocationMap,
} from '@game/skills';
import { AssetManifestService, resolveManifestIconUrl } from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';

export const TalentBoardMode = {
  Add: 'add',
  Remove: 'remove',
} as const;

/** 決定天賦節點操作要投入點數或退回點數。 */
export type TalentBoardMode = (typeof TalentBoardMode)[keyof typeof TalentBoardMode];

@Component({
  selector: 'ro-talent-tree-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RoButtonDirective],
  template: `
    <div class="intro"><b>{{ 'talent.pool.title' | translate }}</b>{{ 'talent.pool.hint' | translate }}</div>
    @for (entry of rareNodes(); track entry.id) {
      <div class="rare-node">
        <span>{{ entry.name | translate }} · {{ entry.cost }}</span>
        <button type="button" roButton size="small" [disabled]="!entry.active && !entry.available"
          (click)="entry.active ? nodeDeallocate.emit(entry.id) : nodeAllocate.emit(entry.id)">
          {{ (entry.active ? 'talent.rune.refund' : entry.hasKey ? 'talent.rune.buy' : 'talent.rune.lock') | translate }}
        </button>
      </div>
    }
    <div class="trees">
      @for (tree of branchVms(); track tree.branch.index) {
        <section class="tree"
          [attr.data-branch]="tree.branch.index">
          <header class="tree-head">
            @if (branchIconUrl(tree.branch.icon); as iconUrl) {
              <img [src]="iconUrl" alt="" />
            }
            <span>{{ branchKey(treeJobId(), tree.branch, 'name') | translate }}</span>
            <span class="pts">
              {{ tree.spent }}
            </span>
          </header>

          @if (tree.branch.descKey) {
            <div class="tree-desc">{{ branchKey(treeJobId(), tree.branch, 'description') | translate }}</div>
          }


          @for (card of tree.cards; track card.id) {
            <button type="button" class="card" [attr.data-talent-id]="card.id"
              [attr.aria-pressed]="card.active" [disabled]="card.disabled"
              (click)="choose($event, card.id, card.active)" (contextmenu)="refund($event, card.id)">
              @if (card.icon) { <img [src]="card.icon" alt="" loading="lazy" /> }
              <b>{{ card.name | translate }}</b>
              <span>{{ (card.active ? 'talent.pool.ready' : 'talent.pool.cost') | translate: { n: card.cost } }}</span>
              <small>{{ card.text | translate }}</small>
              @if (card.missing) { <small class="missing">{{ 'character.expedition.missing' | translate }}</small> }
            </button>
          }
        </section>
      }
    </div>
  `,
  styles: `
    :host { display:block; min-width:0; }
    .intro,.rare-node,header { display:flex; align-items:center; gap:8px; padding:10px; }
    .intro { flex-wrap:wrap; color:var(--ro-muted); font-size:var(--fs-sm); }
    .intro b { font-size:var(--fs-md, 15px); color:var(--ro-blue-3); }
    .rare-node { background:var(--ro-surface); justify-content:space-between; }
    .trees { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,255px),1fr)); gap:12px; align-items:start; }
    .tree { min-width:0; border:1px solid var(--ro-line); border-radius:12px; overflow:hidden; background:var(--ro-surface); }
    header { color:white; background:linear-gradient(#7597e6,#395999); font-weight:bold; }
    img { width:26px; height:26px; object-fit:contain; image-rendering:pixelated; }
    .pts { margin-inline-start:auto; padding:1px 9px; border-radius:20px; background:#ffffff30; }
    .tree-desc,.spec-lock { display:block; padding:10px; font-size:var(--fs-sm); color:var(--ro-muted); }
    button { cursor:pointer; font:inherit; color:inherit; }
    .spec-btn { width:100%; background:#e9efff; color:#26498e; padding:10px; border:0; }
    .card { display:grid; grid-template-columns:28px 1fr auto; gap:4px 8px; width:100%; padding:12px 10px; text-align:start;
      background:transparent; border:0; border-top:1px solid var(--ro-line); align-items:center; overflow-wrap:anywhere; }
    .card b { grid-column:2; }
    .card span { font-size:var(--fs-sm); color:var(--ro-blue-3); }
    .card small { grid-column:2/-1; font-size:var(--fs-sm); color:var(--ro-muted); line-height:1.45; }
    .card .missing { color:var(--ro-danger, #a42f38); }
    .card:not(:disabled):hover { background:#648cec14; }
    .card[aria-pressed=true] { background:#468aff16; box-shadow:inset 4px 0 #416bce; }
    .card[aria-pressed=true] span { color:#16754c; font-weight:bold; }
    button:disabled { cursor:default; opacity:.68; }
    button:focus-visible { outline:3px solid #dfaa37; outline-offset:-3px; }
  `,
})
/** 角色與試算器共用的職業天賦池，僅回報解鎖或退款，不在此套用效果。 */
export class TalentTreeBoardComponent {
  private readonly manifestService = inject(AssetManifestService);
  readonly treeJobId = input.required<JobId>();
  /** 角色當前最高職業 ID（用於血統預算計算；預設與 treeJobId 相同） */
  readonly currentJobId = input<JobId | null>(null);
  /** 角色當前職業等級（預設 50） */
  readonly jobLevel = input<number>(50);
  /** 依實際穿戴或試算設定提供的符文資格。 */
  readonly runeKeys = input<ReadonlySet<string>>(new Set());
  readonly rareNodes = computed(() => RUNE_TALENTS.filter(node => node.job === this.treeJobId()).map(node => ({
    ...node, active: this.allocations()[node.id] === node.cost, hasKey: this.runeKeys().has(node.rune),
    available: canBuyRuneTalent(node.id, this.effectiveCurrentJob(), this.jobLevel(), this.allocations(),
      this.runeKeys(), this.profile()),
  })));
  readonly allocations = input.required<TalentAllocationMap>();
  /** 角色的轉職歷程與進階路線。 */
  readonly profile = input<AdvancedProfile>();
  /** 點擊操作模式：加點或減點 */
  readonly mode = input<TalentBoardMode>('add');
  /** 角色當前穿戴武器類型（供提示警告用） */
  readonly equippedWeaponType = input<WeaponType | null>(null);
  /** 角色是否裝備盾牌（null 表示模擬器模式不檢查） */
  readonly hasShield = input<boolean | null>(null);
  readonly nodeAllocate = output<string>();
  readonly nodeDeallocate = output<string>();

  readonly effectiveCurrentJob = computed(() => this.currentJobId() ?? this.treeJobId());
  protected readonly branchKey = talentBranchKey;
  readonly branchVms = computed(() => {
    const job = this.treeJobId();
    const spec = this.lockedSpec();
    const allocations = this.allocations();
    const nodes = characterTalents(job, this.profile());
    return getJobBranches(job).map(branch => ({
      branch, spent: getBranchSpentPoints(job, branch.index, allocations),
      dimmed: spec !== undefined && spec !== branch.index && this.secondary() !== branch.index,
      cards: nodes.filter(n => n.branch === branch.index).map(node => {
        const active = !!allocations[node.id];
        const disabled = active ? !canDeallocateTalent(node, allocations) :
          this.mode() === 'remove' || (this.requireSpecialization() && spec === undefined) ||
          !canAllocateTalent(node, this.effectiveCurrentJob(), this.jobLevel(), allocations, spec, this.profile());
        const weapon = this.equippedWeaponType();
        const missing = this.hasShield() !== null && ((node.needsShield && !this.hasShield()) ||
          (node.weapons?.length && (!weapon || !node.weapons.includes(weapon))));
        return { id: node.id, missing, name: node.nameKey, icon: this.branchIconUrl(node.icon), active, disabled,
          cost: talentCost(node), text: talentCardText(node) };
      }),
    }));
  });

  /** 等待圖示清單載入後才建立資源網址。 */
  branchIconUrl(key?: string): string | null {
    const manifest = this.manifestService.manifest();
    return key && manifest ? resolveManifestIconUrl(manifest, key) : null;
  }

  /** 觸控及鍵盤都可再次選取已解鎖的卡來退點。 */
  choose(event: MouseEvent, id: string, active: boolean): void {
    if (active || event.shiftKey || this.mode() === 'remove') this.nodeDeallocate.emit(id);
    else this.nodeAllocate.emit(id);
  }

  /** 保留桌面版的右鍵退款捷徑。 */
  refund(event: MouseEvent, id: string): void {
    event.preventDefault();
    this.nodeDeallocate.emit(id);
  }
}
