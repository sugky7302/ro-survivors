import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { AdvancedProfile } from '@game/characters';
import type { WeaponType } from '@game/items';
import type { JobId } from '@game/jobs';
import {
  canAllocateTalent,
  characterTalents,
  getBranchSpentPoints, getConflictingPath, getJobBranches,
  getPrerequisiteIds,
  getTalentById,
  meetsRowRequirement,
  skillTooltipDescription,
  talentBranchKey,
  talentDescriptionKey, talentNameKey,
  talentRowRequirement,
  type TalentAllocationMap, type TalentBranchDefinition,
  type TalentNodeDefinition
} from '@game/skills';
import { AssetManifestService, resolveManifestIconUrl } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { placeRoTooltip as placeTalentTooltip } from '@web/ui/controls';
import { baseSkillTooltipRows } from '@web/ui/skill';

export const TalentBoardMode = {
  Add: 'add',
  Remove: 'remove',
} as const;

/** 決定天賦節點操作要投入點數或退回點數。 */
export type TalentBoardMode = (typeof TalentBoardMode)[keyof typeof TalentBoardMode];

interface TreeEdgeVm {
  readonly id: string;
  readonly points: string;
  readonly active: boolean;
}

interface TreeNodeVm {
  readonly node: TalentNodeDefinition;
  readonly leftPct: number;
  readonly topPct: number;
  readonly rank: number;
  readonly stateClass: string;
  readonly isFinal: boolean;
  readonly rankLabel: string;
  readonly iconUrl: string | null;
}

interface TreeBranchVm {
  readonly branch: TalentBranchDefinition;
  readonly spent: number;
  readonly totalRanks: number;
  readonly dimmed: boolean;
  readonly cols: number;
  readonly rows: number;
  readonly heightPx: number;
  readonly viewBox: string;
  readonly tiers: readonly { readonly topPct: number; readonly needed: number; readonly open: boolean }[];
  readonly edges: readonly TreeEdgeVm[];
  readonly nodes: readonly TreeNodeVm[];
}

interface HoveredTooltipState {
  readonly node: TalentNodeDefinition;
  readonly x: number;
  readonly y: number;
  /** False until the rendered box is measured; the tooltip stays hidden for that frame. */
  readonly measured?: boolean;
}

/** 天賦武器條件使用的武器類型翻譯 key。 */
const WEAPON_LABEL_KEYS: Readonly<Record<WeaponType, string>> = {
  [WeaponType.Dagger]: 'talent.weapon.dagger',
  [WeaponType.Sword]: 'talent.weapon.sword',
  [WeaponType.TwoHandSword]: 'talent.weapon.twoHandSword',
  [WeaponType.Spear]: 'talent.weapon.spear',
  [WeaponType.TwoHandSpear]: 'talent.weapon.twoHandSpear',
  [WeaponType.Axe]: 'talent.weapon.axe',
  [WeaponType.TwoHandAxe]: 'talent.weapon.twoHandAxe',
  [WeaponType.Mace]: 'talent.weapon.mace',
  [WeaponType.Staff]: 'talent.weapon.staff',
  [WeaponType.TwoHandStaff]: 'talent.weapon.staff',
  [WeaponType.Book]: 'talent.weapon.book',
  [WeaponType.Bow]: 'talent.weapon.bow',
  [WeaponType.Katar]: 'talent.weapon.katar',
  [WeaponType.Knuckle]: 'talent.weapon.knuckle',
  [WeaponType.Instrument]: 'talent.weapon.instrument',
  [WeaponType.Whip]: 'talent.weapon.whip',
  [WeaponType.Pistol]: 'talent.weapon.pistol',
  [WeaponType.Rifle]: 'talent.weapon.rifle',
  [WeaponType.Shotgun]: 'talent.weapon.shotgun',
  [WeaponType.Shuriken]: 'talent.weapon.gatling',
};

@Component({
  selector: 'ro-talent-tree-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { '(document:keydown.escape)': 'dismissTooltip($event)' },
  template: `
    <div class="trees" (mouseleave)="clearHover()">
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


          <div class="board" [style.height.px]="tree.heightPx">
            @for (tier of tree.tiers; track tier.needed) {
              <div class="tier" [class.open]="tier.open" [style.top.%]="tier.topPct">
                <span>{{ tier.needed }}</span>
              </div>
            }

            <svg [attr.viewBox]="tree.viewBox" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <marker
                  [id]="markerId('ah', tree.branch.index)"
                  markerWidth="4"
                  markerHeight="4"
                  refX="2"
                  refY="2"
                  orient="auto"
                >
                  <path d="M0,0 L4,2 L0,4 z" fill="#8fa8de" />
                </marker>
                <marker
                  [id]="markerId('ahon', tree.branch.index)"
                  markerWidth="4"
                  markerHeight="4"
                  refX="2"
                  refY="2"
                  orient="auto"
                >
                  <path d="M0,0 L4,2 L0,4 z" fill="#3f9a55" />
                </marker>
              </defs>
              @for (edge of tree.edges; track edge.id) {
                <polyline
                  [attr.points]="edge.points"
                  fill="none"
                  [attr.stroke]="edge.active ? '#3f9a55' : '#8fa8de'"
                  stroke-width="6"
                  [attr.marker-end]="'url(#' + markerId(edge.active ? 'ahon' : 'ah', tree.branch.index) + ')'"
                />
              }
            </svg>

            @for (item of tree.nodes; track item.node.id) {
              <button
                type="button"
                class="talent"
                [class]="item.stateClass"
                [class.learn]="!!item.node.learn"
                [class.final]="item.isFinal"
                [class.on]="hovered()?.node?.id === item.node.id"
                [style.left.%]="item.leftPct"
                [style.top.%]="item.topPct"
                [attr.data-talent-id]="item.node.id"
                [attr.aria-label]="nodeNameKey(item.node) | translate"
                [attr.aria-describedby]="hovered()?.node?.id === item.node.id ? instanceId() + '-tip' : null"
                (click)="onNodeClick($event, item.node)"
                (contextmenu)="onNodeContextMenu($event, item.node)"
                (mouseenter)="onNodeHover($event, item.node)"
                (focus)="onNodeHover($event, item.node)"
                (blur)="clearHover()"
              >
                @if (item.iconUrl) {
                  <img [src]="item.iconUrl" alt="" />
                } @else {
                  <span class="fallback-glyph">★</span>
                }
                @if (item.node.weapons?.length) {
                  <span class="w" aria-hidden="true">⚔</span>
                } @else if (item.node.needsShield) {
                  <span class="w" aria-hidden="true">🛡</span>
                }
                <span class="rk">{{ item.rankLabel }}</span>
              </button>
            }
          </div>
        </section>
      }
    </div>

    @if (showTooltip() && hovered(); as tip) {
      <div
        #tipBox
        class="talent-tip"
        role="tooltip"
        [id]="instanceId() + '-tip'"
        [style.left.px]="tip.x"
        [style.top.px]="tip.y"
        [style.visibility]="tip.measured === false ? 'hidden' : null"
      >
        <div class="tip-head">
          <b class="n">{{ nodeNameKey(tip.node) | translate }}</b>
          <span class="muted">
            {{ 'talent.tree.rank' | translate: { r: currentRank(tip.node.id), max: tip.node.maxRank } }}
            @if (tip.node.learn) {
              · {{ 'talent.tree.learnsASkill' | translate }}
            }
          </span>
        </div>

        @if (tip.node.weapons?.length) {
          <div class="wpn" [class.off]="!weaponRequirementMet(tip.node)">
            {{ 'talent.tree.onlyWith' | translate: { weapons: formatWeapons(tip.node.weapons!) } }}
          </div>
        }
        @if (tip.node.needsShield) {
          <div class="wpn" [class.off]="hasShield() === false">
            {{ 'talent.tree.onlyWithAShield' | translate }}
          </div>
        }

        <div class="tip-desc">{{ activeDesc(tip.node) | translate }}</div>
        @if (tip.node.learn; as skillId) {
          @if (skillDescription(skillId); as description) {
            @if (description !== activeDesc(tip.node)) {
              <div class="tip-desc">{{ description | translate }}</div>
            }
          }
          @if (skillRows(skillId); as rows) {
            @if (rows.length) {
              <dl class="tip-skill-rows">
                @for (row of rows; track row.label) {
                  <dt>{{ row.label | translate }}</dt>
                  <dd>{{ row.value }}</dd>
                }
              </dl>
            }
          }
        }

        @if (!tip.node.learn && tip.node.maxRank > 1 && currentRank(tip.node.id) < tip.node.maxRank) {
          <div class="muted">
            @if (currentRank(tip.node.id) > 0) {
              {{ 'talent.tree.nextRank' | translate }}: {{ getNextDesc(tip.node) | translate }}
            } @else {
              {{ 'talent.tree.atMaxRank' | translate }}: {{ getMaxDesc(tip.node) | translate }}
            }
          </div>
        }

        @for (warn of requirementWarnings(tip.node); track warn) {
          <div class="req">{{ warn }}</div>
        }
      </div>
    }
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
    .tree-desc { display:block; padding:10px; font-size:var(--fs-sm); color:var(--ro-muted); }
    button { cursor:pointer; font:inherit; color:inherit; }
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
/** 呈現職業天賦樹，並回報節點操作給擁有角色狀態的呼叫端。 */
export class TalentTreeBoardComponent {
  private readonly manifestService = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  /** 正在顯示的職業頁籤 ID（如 'swordsman' 或 'knight'） */
  readonly treeJobId = input.required<JobId>();
  /** 角色當前最高職業 ID（用於血統預算計算；預設與 treeJobId 相同） */
  readonly currentJobId = input<JobId | null>(null);
  /** 角色當前職業等級（預設 50） */
  readonly jobLevel = input<number>(50);
  /** 完整天賦配點映射表 */
  readonly allocations = input.required<TalentAllocationMap>();
  /** 二轉已鎖定的專精分支索引（0..2 或 undefined） */
  readonly profile = input<AdvancedProfile>();
  /** 點擊操作模式：加點或減點 */
  readonly mode = input<TalentBoardMode>('add');
  /** 角色當前穿戴武器類型（供提示警告用） */
  readonly equippedWeaponType = input<WeaponType | null>(null);
  /** 角色是否裝備盾牌（null 表示模擬器模式不檢查） */
  readonly hasShield = input<boolean | null>(null);
  /** 是否顯示浮動提示框 */
  readonly showTooltip = input<boolean>(true);
  /** 元件實例前綴（避免同一頁面 SVG marker id 衝突） */
  readonly instanceId = input<string>('tt');

  readonly nodeAllocate = output<string>();
  readonly nodeDeallocate = output<string>();

  readonly hovered = signal<HoveredTooltipState | null>(null);
  private readonly tipBox = viewChild<ElementRef<HTMLElement>>('tipBox');
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly effectiveCurrentJob = computed(() => this.currentJobId() ?? this.treeJobId());
  protected readonly branchKey = talentBranchKey;
  readonly branchVms = computed(() => {
    const job = this.treeJobId();
    const allocations = this.allocations();
    const nodes = characterTalents(job, this.profile());
    return getJobBranches(job).map(branch => ({
      branch, spent: getBranchSpentPoints(job, branch.index, allocations),
      cards: nodes.filter(n => n.branch === branch.index).map(node => {
        const active = !!allocations[node.id];
        const disabled = active ? !canDeallocateTalent(node, allocations) :
          this.mode() === 'remove' ||
          !canAllocateTalent(node, this.effectiveCurrentJob(), this.jobLevel(), allocations, undefined, this.profile());
        const weapon = this.equippedWeaponType();
        const missing = this.hasShield() !== null && ((node.needsShield && !this.hasShield()) ||
          (node.weapons?.length && (!weapon || !node.weapons.includes(weapon))));
        return { id: node.id, missing, name: node.nameKey, icon: this.branchIconUrl(node.icon), active, disabled,
          cost: talentCost(node), text: talentCardText(node) };
      }),
    }));
  });

  markerId(kind: 'ah' | 'ahon', branchIndex: number): string {
    return `${this.instanceId()}-${kind}-${branchIndex}`;
  }

  branchIconUrl(iconKey: string | undefined): string | null {
    const manifest = this.manifestService.manifest();
    if (!iconKey || !manifest) return null;
    return resolveManifestIconUrl(manifest, iconKey);
  }

  currentRank(talentId: string): number {
    return this.allocations()[talentId] ?? 0;
  }

  /** 提供樣板使用的天賦名稱翻譯 key。 */
  protected readonly nodeNameKey = talentNameKey;

  /** 提供樣板使用的分支翻譯 key。 */
  protected readonly branchKey = talentBranchKey;

  /** 取得目前階級要顯示的說明 key。 */
  activeDesc(node: TalentNodeDefinition): string {
    const r = this.currentRank(node.id);
    return talentDescriptionKey(node, r > 0 ? r : 1);
  }

  /** 取得下一階天賦的說明 key。 */
  getNextDesc(node: TalentNodeDefinition): string {
    return talentDescriptionKey(node, this.currentRank(node.id) + 1);
  }

  /** 取得最高階天賦的說明 key。 */
  getMaxDesc(node: TalentNodeDefinition): string {
    return talentDescriptionKey(node, node.maxRank);
  }

  /** 列出天賦適用的武器類型。 */
  formatWeapons(weapons: readonly WeaponType[]): string {
    const sep = this.i18n.translate('talent.tree.weaponSeparator');
    return weapons
      .map((w) => this.i18n.t(WEAPON_LABEL_KEYS[w]))
      .join(sep);
  }

  /** 模擬配點或未限定武器時，省略不符裝備的提示。 */
  weaponRequirementMet(node: TalentNodeDefinition): boolean {
    const cur = this.equippedWeaponType();
    if (cur === null || !node.weapons?.length) return true;
    return node.weapons.includes(cur);
  }

  /** 顯示尚未符合的天賦條件。 */
  requirementWarnings(node: TalentNodeDefinition): string[] {
    const alloc = this.allocations();
    const warns: string[] = [];
    const branch = getJobBranches(node.job)[node.branch];
    if (node.row > 0 && !meetsRowRequirement(node, alloc)) {
      warns.push(
        this.i18n.translate('talent.tree.requiresBranchPoints', {
          n: talentRowRequirement(node.job, node.branch, node.row),
          branch: branch ? this.i18n.t(talentBranchKey(node.job, branch, 'name')) : '',
        }),
      );
    }
    for (const reqId of getPrerequisiteIds(node)) {
      const parent = getTalentById(reqId);
      if (parent && (alloc[reqId] ?? 0) < parent.maxRank) {
        warns.push(
          this.i18n.translate('talent.tree.requiresTalentRank', {
            talent: this.i18n.t(talentNameKey(parent)),
            n: alloc[reqId] ?? 0,
            max: parent.maxRank,
          }),
        );
      }
    }
    const conflict = getConflictingPath(node, alloc);
    if (conflict) {
      warns.push(
        this.i18n.translate(
          'talent.tree.pathConflict',
          { path: conflict },
        ),
      );
    }
    return warns;
  }

  onNodeClick(event: MouseEvent, node: TalentNodeDefinition): void {
    const isRemove = this.mode() === TalentBoardMode.Remove || event.shiftKey;
    if (isRemove) {
      this.nodeDeallocate.emit(node.id);
    } else {
      const spec = this.lockedSpec();
      if (this.requireSpecialization() && spec !== node.branch && this.secondary() !== node.branch) return;
      this.nodeAllocate.emit(node.id);
    }
  }

  onNodeContextMenu(event: MouseEvent, node: TalentNodeDefinition): void {
    event.preventDefault();
    this.nodeDeallocate.emit(node.id);
  }

  onNodeHover(event: Event, node: TalentNodeDefinition): void {
    if (!this.showTooltip()) return;
    const el = event.currentTarget as HTMLElement | null;
    if (!el || typeof window === 'undefined') return;
    const anchor = el.getBoundingClientRect();
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    // First pass: place with an estimated size, then measure the rendered box (original measures offsetWidth/Height).
    const estimate = placeTalentTooltip(anchor, { width: 320, height: 180 }, viewport);
    this.hovered.set({ node, x: estimate.left, y: estimate.top, measured: false });
    afterNextRender(() => {
      const tip = this.tipBox()?.nativeElement;
      if (!tip || this.hovered()?.node !== node) return;
      const rect = tip.getBoundingClientRect();
      // Rendered width divided by layout width gives the CSS zoom of the container.
      const scale = tip.offsetWidth > 0 ? rect.width / tip.offsetWidth : 1;
      const pos = placeTalentTooltip(anchor, { width: rect.width, height: rect.height }, viewport, scale);
      this.hovered.set({ node, x: pos.left, y: pos.top, measured: true });
    }, { injector: this.injector });
  }

  /** 取得天賦解鎖的技能提示說明 key。 */
  protected skillDescription(id: string): string {
    return skillTooltipDescription(id) ? `skill.${localeKeySegment(id)}.tooltipDescription` : '';
  }

  /** 在天賦樹提示中顯示解鎖技能的基礎數值。 */
  protected skillRows(id: string) {
    return baseSkillTooltipRows(id, this.i18n.locale(), (key, args) => this.i18n.translate(key, args));
  }

  /** 有技能提示時先關閉提示，避免 Escape 一併關閉角色視窗。 */
  protected dismissTooltip(event: Event): void {
    if (!this.showTooltip() || !this.hovered() || event.defaultPrevented) return;
    if (event instanceof KeyboardEvent && event.repeat) return;
    if (event.target instanceof Element &&
      event.target.closest('dialog[open]') !== this.host.closest('dialog[open]')) return;
    event.preventDefault();
    event.stopPropagation();
    this.clearHover();
  }

  clearHover(): void {
    this.hovered.set(null);
  }
}
