import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { type AdvancedProfile } from '@game/characters';
import type { WeaponType } from '@game/items';
import type { JobId } from '@game/jobs';
import {
  canAllocateTalent,
  canDeallocateTalent,
  characterTalents,
  ACTIVE_SKILL_SPECS,
  PASSIVE_SKILL_SPECS,
  type TalentNodeDefinition,
  talentCardText,
  talentCost,
  talentRarity,
  type TalentAllocationMap,
} from '@game/skills';
import { AssetManifestService, resolveManifestIconUrl } from '@web/adapters/assets';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { QUALITY_ORDER, qualityColors } from '@web/shared/quality-colors';

/** 天賦節點操作模式的可用值。 */
export const TalentBoardMode = {
  Add: 'add',
  Remove: 'remove',
} as const;

/** 決定天賦節點操作要投入點數或退回點數。 */
export type TalentBoardMode = (typeof TalentBoardMode)[keyof typeof TalentBoardMode];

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
  imports: [TranslatePipe],
  template: `
    <div class="intro"><b>{{ 'talent.pool.title' | translate }}</b>{{ 'talent.pool.hint' | translate }}</div>
    <div class="filters">
      <label>{{ 'talent.pool.filter.sort' | translate }}
        <select #order (change)="sort.set(order.value)">
          <option value="default">{{ 'talent.pool.filter.default' | translate }}</option>
          <option value="asc">{{ 'talent.pool.filter.rarity' | translate }} ↑</option>
          <option value="desc">{{ 'talent.pool.filter.rarity' | translate }} ↓</option>
          <option value="name">{{ 'talent.pool.filter.name' | translate }}</option>
        </select>
      </label>
      <label>{{ 'talent.pool.filter.rarity' | translate }}
        <select #rank (change)="rarity.set(rank.value)">
          <option value="all">{{ 'talent.pool.filter.all' | translate }}</option>
          @for (tier of tiers; track tier.key) {
            <option [value]="$index">{{ tier.key | translate }}</option>
          }
        </select>
      </label>
      <label>{{ 'talent.pool.filter.status' | translate }}
        <select #state (change)="status.set(state.value)">
          <option value="all">{{ 'talent.pool.filter.all' | translate }}</option>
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
            @if (card.icon) { <img [src]="card.icon" alt="" loading="lazy" /> }
            <b>{{ card.name | translate }}</b>
            <span class="status" role="img"
              [attr.aria-label]="(card.active ? 'talent.pool.ready' : 'talent.pool.locked') | translate">
              {{ card.active ? '✓' : '✕' }}
            </span>
          </span>
          <small>{{ card.text | translate }}</small>
          @if (card.missing) { <small class="missing">{{ 'character.expedition.missing' | translate }}</small> }
          <span class="tags">
            <span class="tier" [style.color]="tiers[card.rarity].color">
              {{ tiers[card.rarity].key | translate }}
            </span>
            @for (tag of card.tags; track tag) { <span class="tag">{{ tag | translate }}</span> }
            <span class="cost">{{ 'talent.pool.cost' | translate: { n: card.cost } }}</span>
          </span>
        </button>
      } @empty {
        <span role="status">{{ 'talent.pool.filter.empty' | translate }}</span>
      }
    </div>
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
    return characterTalents(job, this.profile()).map(node => {
      const active = !!allocations[node.id];
      const disabled = active ? !canDeallocateTalent(node, allocations) :
        this.mode() === 'remove' ||
        !canAllocateTalent(node, this.effectiveCurrentJob(), this.jobLevel(), allocations, undefined, this.profile());
      const weapon = this.equippedWeaponType();
      const missing = this.hasShield() !== null && ((node.needsShield && !this.hasShield()) ||
        (node.weapons?.length && (!weapon || !node.weapons.includes(weapon))));
      return { id: node.id, rarity: talentRarity(node), missing, name: node.nameKey, icon: this.branchIconUrl(node.icon), active, disabled,
        tags: talentTagKeys(node), cost: talentCost(node), text: talentCardText(node) };
    });
  });

  private readonly i18n = inject(TranslateService);
  readonly tiers = QUALITY_ORDER.slice(0, 5).map((name, index) => {
    const { hex, hexDark } = qualityColors(index);
    return { key: 'talent.pool.filter.' + name, color: `light-dark(${hex}, ${hexDark})` };
  });
  readonly sort = signal('default');
  readonly rarity = signal('all');
  readonly status = signal('all');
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
