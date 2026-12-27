import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { type AdvancedProfile } from '@game/characters';
import type { WeaponType } from '@game/items';
import type { JobId } from '@game/jobs';
import {
  canAllocateTalent,
  canDeallocateTalent,
  characterTalents,
  getRemainingTalentPoints,
  ACTIVE_SKILL_SPECS,
  PASSIVE_SKILL_SPECS,
  type TalentNodeDefinition,
  talentCardText,
  talentCost,
  talentRarity,
  type TalentAllocationMap,
} from '@game/skills';
import { AssetManifestService, officialTalentIconSource, resolveManifestIconUrl } from '@web/adapters/assets';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { QUALITY_ORDER, qualityColors } from '@web/shared/quality-colors';
import { RoButtonDirective, RoItemIconDirective } from '@web/ui/controls';

/** 天賦節點操作模式的可用值。 */
export const TalentBoardMode = {
  Add: 'add',
  Remove: 'remove',
} as const;

/** 決定天賦節點操作要投入點數或退回點數。 */
export type TalentBoardMode = (typeof TalentBoardMode)[keyof typeof TalentBoardMode];

const DEFAULT_FILTERS = { sort: 'default', rarity: 'all', status: 'all' };

/** 依戰鬥的目標優先順序解析技能或元素，並保留裝備限制。 */
function talentTagKeys(node: TalentNodeDefinition): string[] {
  const target = node.mod?.skill ?? node.learn ?? node.start?.skill;
  const tags = new Set<string>();
  if (target?.startsWith('elem:')) {
    tags.add('skill.tag.' + target.slice(5));
  } else if (target) {
    const name = target === 'basic' ? 'skill.tooltip.basicAttack' :
      ACTIVE_SKILL_SPECS[target]?.name ?? PASSIVE_SKILL_SPECS[target]?.name;
    if (name) tags.add(name);
  } else if (!node.weapons?.length) {
    for (const element of node.tags ?? []) tags.add('skill.tag.' + element);
  }
  for (const weapon of node.weapons ?? []) {
    tags.add('talent.weapon.' + weapon.replace(/_(.)/g, (_, letter: string) => letter.toUpperCase()));
  }
  if (node.needsShield) tags.add('talent.weapon.shield');
  return tags.size ? [...tags] : ['talent.pool.general'];
}

@Component({
  selector: 'ro-talent-tree-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RoButtonDirective, RoItemIconDirective],
  host: { '[class.character]': 'appearance() === "character"' },
  template: `
    <div #talentIntro class="intro" tabindex="-1">
      <b>{{ (appearance() === 'character' ? 'talent.pool.cardsTitle' : 'talent.pool.title') | translate }}</b>
      <span>{{ 'talent.pool.hint' | translate }}</span>
    </div>
    @if (appearance() === 'character') {
      <div class="filter-actions">
        <ng-content select="[talentBoardAction]" />
        <button class="filter-toggle" type="button" roButton size="small"
          [attr.aria-expanded]="filtersOpen()" (click)="filtersOpen.set(!filtersOpen())">
          {{ 'talent.pool.filter.toggle' | translate }} @if (filterCount()) { ({{ filterCount() }}) }
        </button>
      </div>
    }
    <div class="filters" [class.open]="filtersOpen()">
      <label><span>{{ 'talent.pool.filter.sort' | translate }}</span>
        <select #order [value]="sort()" (change)="sort.set(order.value)">
          <option value="default">{{ (appearance() === 'character' ? 'talent.pool.filter.defaultSort' : 'talent.pool.filter.default') | translate }}</option>
          <option value="asc">{{ 'talent.pool.filter.rarity' | translate }} ↑</option>
          <option value="desc">{{ 'talent.pool.filter.rarity' | translate }} ↓</option>
          <option value="name">{{ 'talent.pool.filter.name' | translate }}</option>
        </select>
      </label>
      <label><span>{{ 'talent.pool.filter.rarity' | translate }}</span>
        <select #rank [value]="rarity()" (change)="rarity.set(rank.value)">
          <option value="all">{{ (appearance() === 'character' ? 'talent.pool.filter.allRarities' : 'talent.pool.filter.all') | translate }}</option>
          @for (tier of tiers; track tier.key) {
            <option [value]="$index">{{ tier.key | translate }}</option>
          }
        </select>
      </label>
      <label><span>{{ 'talent.pool.filter.status' | translate }}</span>
        <select #state [value]="status()" (change)="status.set(state.value)">
          <option value="all">{{ (appearance() === 'character' ? 'talent.pool.filter.allStatuses' : 'talent.pool.filter.all') | translate }}</option>
          <option value="ready">{{ 'talent.pool.ready' | translate }}</option>
          <option value="locked">{{ 'talent.pool.locked' | translate }}</option>
        </select>
      </label>
    </div>
    <div class="pool">
      @for (card of visibleCards(); track card.id) {
        <button type="button" class="card" [attr.data-talent-id]="card.id"
          [attr.aria-pressed]="card.active" [disabled]="card.disabled"
          (click)="choose($event, card.id, card.active)" (contextmenu)="refund($event, card.id)">
          <span class="heading">
            @if (card.icon) { <img [roItemIcon]="card.icon" [roTalentId]="card.id" alt="" loading="lazy" /> }
            <b>{{ card.name | translate }}</b>
            @if (appearance() === 'character') {
              <span class="status">{{ (card.active ? 'talent.pool.selected' :
                card.disabled ? 'talent.pool.unavailable' : 'talent.pool.available') | translate }}</span>
            } @else {
              <span class="status" role="img"
                [attr.aria-label]="(card.active ? 'talent.pool.ready' : 'talent.pool.locked') | translate">
                {{ card.active ? '✓' : '✕' }}
              </span>
            }
          </span>
          <small>{{ card.text | translate }}</small>
          @if (card.missing) { <small class="missing">{{ 'character.expedition.missing' | translate }}</small> }
          @if (appearance() === 'character' && card.shortfall > 0) {
            <small class="shortfall">{{ 'talent.pool.shortfall' | translate: { n: card.shortfall } }}</small>
          }
          <span class="tags">
            <span class="tier" [style.color]="tiers[card.rarity].color">
              {{ tiers[card.rarity].key | translate }}
            </span>
            @for (tag of card.tags; track tag) { <span class="tag">{{ tag | translate }}</span> }
            <span class="cost">{{ 'talent.pool.cost' | translate: { n: card.cost } }}</span>
            @if (appearance() === 'character' && card.active && !card.disabled) {
              <span class="refund">{{ 'talent.pool.refund' | translate }}</span>
            }
          </span>
        </button>
      } @empty {
        <span role="status">{{ 'talent.pool.filter.empty' | translate }}</span>
        @if (appearance() === 'character' && filterCount()) {
          <button type="button" roButton size="small" data-clear-talent-filters
            (click)="clearFilters(); talentIntro.focus()">{{ 'talent.pool.filter.clear' | translate }}</button>
        }
      }
    </div>
    @if (appearance() === 'character') {
      <footer class="board-footer">
        <ng-content select="[talentBoardFooter]" />
        <span class="card-count" data-talent-card-count>
          {{ 'talent.pool.cardCount' | translate: { visible: visibleCards().length, total: cards().length } }}
        </span>
      </footer>
    }
  `,
  styles: `
    :host { display:block; min-width:0; container-type:inline-size; }
    .intro { display:flex; align-items:center; gap:8px; padding:10px; flex-wrap:wrap;
      color:var(--ro-muted); font-size:var(--fs-sm); }
    .intro b { font-size:var(--fs-md, 15px); color:var(--ro-blue-3); }
    .filters { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; }
    label { display:grid; gap:4px; flex:1 1 130px; min-width:0; font-size:var(--fs-sm); }
    select { min-width:0; font:inherit; color:inherit; background:var(--ro-surface);
      padding:8px; border:1px solid var(--ro-line); border-radius:8px; }
    .tier { font-weight:bold; }
    [role=status] { grid-column:1/-1; padding:12px; }
    .pool { display:grid; grid-template-columns:minmax(0,1fr); gap:12px; }
    @container (min-width:380px) { .pool { grid-template-columns:repeat(2,minmax(0,1fr)); } }
    @container (min-width:590px) { .pool { grid-template-columns:repeat(3,minmax(0,1fr)); } }
    @container (min-width:880px) { .pool { grid-template-columns:repeat(4,minmax(0,1fr)); } }
    .card { display:flex; flex-direction:column; gap:8px; padding:12px; text-align:start;
      background:var(--ro-surface); border:1px solid var(--ro-line); border-radius:12px;
      cursor:pointer; font:inherit; color:inherit; overflow-wrap:anywhere; }
    .heading,.tags { display:flex; align-items:center; gap:6px; }
    img { width:26px; height:26px; object-fit:contain; image-rendering:pixelated; }
    .status,.cost { margin-inline-start:auto; color:var(--ro-muted); }
    .tags { flex-wrap:wrap; margin-top:auto; font-size:var(--fs-sm); color:var(--ro-blue-3); }
    .tag { border-radius:12px; padding:2px 8px; background:#648cec20; }
    .card small { font-size:var(--fs-sm); color:var(--ro-muted); line-height:1.45; }
    .card .missing { color:var(--ro-danger, #a42f38); }
    .card:not(:disabled):hover { background:#648cec14; }
    .card[aria-pressed=true] { background:#468aff16; box-shadow:inset 4px 0 #416bce; }
    .card[aria-pressed=true] .status { color:light-dark(#16754c,#87e2bb); font-weight:bold; }
    button:disabled { cursor:default; opacity:.68; }
    button:focus-visible { outline:3px solid #dfaa37; outline-offset:-3px; }
    .filter-actions { display:none; }
    :host(.character) {
      display:grid; grid-template-columns:minmax(0, 1fr) auto;
      grid-template-rows:auto minmax(0, 1fr) auto; align-items:start; gap:8px;
    }
    :host(.character) .intro { align-self:center; align-items:baseline; padding:0; gap:8px; }
    :host(.character) .intro b { color:var(--ro-text); }
    :host(.character) .filters { align-items:center; gap:6px; margin:0; }
    :host(.character) .filters label { flex:0 1 auto; }
    :host(.character) .filters select { padding:5px 7px; }
    :host(.character) .pool { grid-column:1/-1; overflow:auto; max-height:100%; align-items:stretch; gap:8px; }
    :host(.character) .card { gap:5px; padding:8px 10px; min-block-size:105px; }
    :host(.character) .card[aria-pressed=true] { box-shadow:inset 0 0 0 1px var(--ro-blue-2); border-color:var(--ro-blue-2); }
    :host(.character) .status { border:1px solid var(--ro-line); }
    :host(.character) .card[aria-pressed=true] .status {
      border-color:light-dark(#c4e2d0, #345447); background:light-dark(#e8f5ec, #1e352c);
    }
    .board-footer {
      grid-column:1/-1; display:flex; align-items:center; column-gap:8px; row-gap:4px; flex-wrap:wrap;
      padding:6px 10px; border-radius:9px; background:var(--ro-panel-2); color:var(--ro-blue-3); font-size:var(--fs-xs);
    }
    .card-count { margin-inline-start:auto; color:var(--ro-muted); }
    :host(.character) .status, .refund, .shortfall {
      border-radius:8px; background:var(--ro-panel-2); color:var(--ro-blue-3); padding:3px 6px;
      font-size:var(--fs-xs); font-weight:700; white-space:nowrap;
    }
    :host(.character) .card:disabled { opacity:1; background:var(--ro-panel); }
    :host(.character) .cost { margin-inline-start:0; font-weight:700; }
    .shortfall { align-self:start; }
    .refund { margin-inline-start:auto; }
    [data-clear-talent-filters] { grid-column:1/-1; justify-self:start; }
    @media (min-width:601px) {
      :host(.character) .filters label span {
        position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%);
      }
    }
    @media (max-width:600px) {
      :host(.character) .filter-actions {
        display:flex; grid-column:1/-1; justify-content:space-between; align-items:center;
      }
      :host(.character) .filter-toggle { margin-inline-start:auto; }
      :host(.character) .intro { display:none; }
      :host(.character) .card { min-block-size:0; }
      .card-count { display:none; }
      :host(.character) .filters { display:none; grid-column:1/-1; }
      :host(.character) .filters.open { display:flex; }
      :host(.character):has(.filters.open) { grid-template-rows:auto auto minmax(0, 1fr) auto; }
      :host(.character) .pool { grid-template-columns:minmax(0,1fr); }
    }
    @media (max-height:530px) {
      :host(.character) .pool { overflow:visible; }
    }
  `,
})
/** 角色與試算器共用的職業天賦池，僅回報解鎖或退款，不在此套用效果。 */
export class TalentTreeBoardComponent {
  private readonly manifestService = inject(AssetManifestService);
  /** 呈現角色專用的緊湊篩選及點數狀態，預設保留試算器版面。 */
  readonly appearance = input<'default' | 'character'>('default');
  readonly treeJobId = input.required<JobId>();
  /** 角色當前最高職業 ID（用於血統預算計算；預設與 treeJobId 相同） */
  readonly currentJobId = input<JobId | null>(null);
  /** 角色當前職業等級（預設 50） */
  readonly jobLevel = input<number>(50);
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
  readonly cards = computed(() => {
    const job = this.treeJobId();
    const allocations = this.allocations();
    const remaining = getRemainingTalentPoints(this.effectiveCurrentJob(), this.jobLevel(), allocations, job, this.profile());
    return characterTalents(job, this.profile()).map(node => {
      const active = !!allocations[node.id];
      const disabled = active ? !canDeallocateTalent(node, allocations) :
        this.mode() === 'remove' ||
        !canAllocateTalent(node, this.effectiveCurrentJob(), this.jobLevel(), allocations, undefined, this.profile());
      const weapon = this.equippedWeaponType();
      const missing = this.hasShield() !== null && ((node.needsShield && !this.hasShield()) ||
        (node.weapons?.length && (!weapon || !node.weapons.includes(weapon))));
      const cost = talentCost(node);
      return { id: node.id, rarity: talentRarity(node), missing, name: node.nameKey, icon: officialTalentIconSource(node.id) ?? this.branchIconUrl(node.icon), active, disabled,
        tags: talentTagKeys(node), cost, shortfall: active ? 0 : Math.max(0, cost - remaining), text: talentCardText(node) };
    });
  });

  private readonly i18n = inject(TranslateService);
  readonly tiers = QUALITY_ORDER.slice(0, 5).map((name, index) => {
    const { hex, hexDark } = qualityColors(index);
    return { key: 'talent.pool.filter.' + name, color: `light-dark(${hex}, ${hexDark})` };
  });
  readonly sort = signal(DEFAULT_FILTERS.sort);
  readonly rarity = signal(DEFAULT_FILTERS.rarity);
  readonly status = signal(DEFAULT_FILTERS.status);
  readonly filtersOpen = signal(false);
  readonly filterCount = computed(() =>
    Number(this.sort() !== 'default') + Number(this.rarity() !== 'all') + Number(this.status() !== 'all'),
  );
  readonly visibleCards = computed(() => {
    const rarity = this.rarity();
    const status = this.status();
    const cards = this.cards().filter(card =>
      (rarity === 'all' || card.rarity === Number(rarity)) &&
      (status === 'all' || card.active === (status === 'ready')));
    switch (this.sort()) {
      case 'asc': return cards.sort((a, b) => a.rarity - b.rarity);
      case 'desc': return cards.sort((a, b) => b.rarity - a.rarity);
      case 'name': {
        const collator = new Intl.Collator(this.i18n.locale());
        return cards.sort((a, b) => collator.compare(this.i18n.t(a.name), this.i18n.t(b.name)));
      }
      default: return cards;
    }
  });

  /** 清除三項篩選並恢復遊戲資料的原始順序。 */
  clearFilters(): void {
    this.sort.set(DEFAULT_FILTERS.sort);
    this.rarity.set(DEFAULT_FILTERS.rarity);
    this.status.set(DEFAULT_FILTERS.status);
  }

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
