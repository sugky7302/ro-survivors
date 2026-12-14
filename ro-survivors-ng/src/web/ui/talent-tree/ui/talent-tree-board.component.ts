import { activeAdvancement, secondarySpecialization, type AdvancedProfile } from '@game/characters';
/**
 * 共用三分支天賦樹棋盤元件（供 web/pages/plaza/dialogs/character-panel 與 pages/talent-calculator 複用）。
 * 視覺結構與 SVG 折線箭頭對齊原作 talents.html / talents-C3qgea03.js。
 */

import { WeaponType } from '@game/items';
import type { JobId } from '@game/jobs';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { baseSkillTooltipRows } from '@web/ui/skill';
import {
  RUNE_TALENTS, canBuyRuneTalent, skillTooltipDescription, TALENT_POINTS_PER_ROW, talentRowRequirement, canAllocateTalent,
  getBranchSpentPoints, getConflictingPath, getJobBranches, characterTalents, getPrerequisiteIds,
  getTalentById, talentDescriptionKey, talentNameKey, talentBranchKey, getTalentTreeColumns,
  meetsPrerequisites, meetsRowRequirement, type TalentAllocationMap, type TalentBranchDefinition,
  type TalentNodeDefinition,
} from '@game/skills';
import { AssetManifestService, resolveManifestIconUrl } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective, placeRoTooltip as placeTalentTooltip } from '@web/ui/controls';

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
  imports: [TranslatePipe, RoButtonDirective],
  host: { '(document:keydown.escape)': 'dismissTooltip($event)' },
  template: `
    @for (entry of rareNodes(); track entry.id) {
      <div class="rare-node">
        <span>{{ entry.name | translate }} · {{ entry.cost }}</span>
        <button type="button" roButton size="small" [disabled]="!entry.active && !entry.available"
          (click)="entry.active ? nodeDeallocate.emit(entry.id) : nodeAllocate.emit(entry.id)">
          {{ (entry.active ? 'talent.rune.refund' : entry.hasKey ? 'talent.rune.buy' : 'talent.rune.lock') | translate }}
        </button>
      </div>
    }
    <div class="trees" (mouseleave)="clearHover()">
      @for (tree of branchVms(); track tree.branch.index) {
        <section class="tree" [class.off]="tree.dimmed"
          [class.spec-locked]="requireSpecialization() && tree.dimmed"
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

          @if (requireSpecialization() && (lockedSpec() === undefined || (tree.dimmed && canChooseSecondary()))) {
            <button class="spec-btn" type="button" (click)="selectSpecialization.emit(tree.branch.index)">
              {{ 'talent.tree.specializeIn' | translate: { branch: (branchKey(treeJobId(), tree.branch, 'name') | translate) } }}
            </button>
          } @else if (requireSpecialization() && secondary() === tree.branch.index) {
            <span class="spec-lock">{{ 'talent.specialization.secondary' | translate }}</span>
          } @else if (requireSpecialization() && tree.dimmed) {
            <span class="spec-lock" aria-hidden="true">🔒</span>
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
    .rare-node {
      display: flex; align-items: center; justify-content: space-between;
      gap: 8px; padding: 6px 10px; font-size: var(--fs-sm); background: var(--ro-surface);
    }
    .tip-skill-rows { display: grid; grid-template-columns: 1fr auto; gap: 3px 8px; margin: 6px 0 0; }
    .tip-skill-rows dt { color: var(--ro-muted); }
    .tip-skill-rows dd { margin: 0; text-align: end; font-weight: 700; }
    .trees {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 12px;
    }

    .tree {
      border-radius: 12px;
      border: 1px solid var(--ro-line);
      background: var(--ro-surface);
      overflow: hidden;
    }

    .tree.off .tree-head {
      filter: grayscale(1);
    }

    .tree.off .board,
    .tree.off .tree-desc {
      filter: grayscale(1) contrast(0.65) brightness(1.12);
    }

    .tree-head {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      color: #fff;
      font-weight: 900;
      background: linear-gradient(180deg, #8eaaf0, var(--ro-blue-fill));
    }

    .tree-head img {
      width: 22px;
      height: 22px;
      image-rendering: pixelated;
      object-fit: contain;
    }

    .tree-head .pts {
      margin-left: auto;
      font-size: var(--fs-xs);
      background: light-dark(rgba(255, 255, 255, 0.22), color-mix(in srgb, var(--ro-surface) 22%, transparent));
      padding: 1px 8px;
      border-radius: 8px;
    }

    .tree-desc {
      padding: 6px 10px;
      font-size: var(--fs-sm);
      color: var(--ro-muted);
      border-bottom: 1px solid var(--ro-line);
      min-height: 36px;
    }

    .board {
      position: relative;
      margin: 6px 8px 10px 26px;
    }

    .board svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }

    .tier {
      position: absolute;
      left: -22px;
      width: calc(100% + 22px);
      border-top: 1px dashed var(--ro-line);
    }

    .tier span {
      position: absolute;
      left: 0;
      top: 1px;
      font-size: 10px;
      font-weight: 900;
      color: var(--ro-muted);
    }

    .tier.open {
      border-top-color: var(--ro-green);
    }

    .tier.open span {
      color: var(--ro-green);
    }

    .tier:not(.open) span {
      color: var(--ro-shortage);
    }

    .talent {
      position: absolute;
      width: 42px;
      height: 42px;
      transform: translate(-50%, -50%);
      padding: 3px;
      border-radius: 9px;
      background: var(--ro-panel);
      border: 2px solid var(--ro-line);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .talent img {
      width: 100%;
      height: 100%;
      image-rendering: pixelated;
      object-fit: contain;
    }

    .fallback-glyph {
      font-size: 14px;
      color: var(--ro-blue-2);
    }

    .talent .rk {
      position: absolute;
      right: -6px;
      bottom: -6px;
      font-size: 10px;
      font-weight: 900;
      line-height: 1;
      padding: 2px 4px;
      border-radius: 6px;
      background: var(--ro-surface);
      border: 1px solid var(--ro-line);
      color: var(--ro-muted);
    }

    .talent .w {
      position: absolute;
      left: -6px;
      top: -7px;
      font-size: 11px;
    }

    .talent.learn {
      border-color: var(--ro-green);
      background: light-dark(#eef8f0, var(--ro-positive-panel));
    }

    .talent.learn .rk {
      color: var(--ro-green);
      border-color: var(--ro-green);
    }

    .talent.final {
      border-color: #c79a3a;
    }

    .talent.can {
      border-color: var(--ro-blue-1);
    }

    .talent.some {
      border-color: var(--ro-green);
      background: light-dark(#eef8f0, var(--ro-positive-panel));
    }

    .talent.maxed {
      border-color: #c79a3a;
      background: light-dark(#fff4dd, var(--ro-warm-panel));
    }

    .talent.some .rk,
    .talent.maxed .rk {
      color: var(--ro-text);
      border-color: currentColor;
    }

    .talent.locked img {
      filter: grayscale(1) opacity(0.45);
    }

    .spec-btn {
      align-self: center;
      margin: 4px 8px;
      padding: 6px 10px;
      border: 1px solid var(--ro-blue-3);
      border-radius: var(--r-xs, 4px);
      color: var(--ro-text);
      background: var(--ro-blue-fill);
      font: inherit;
      cursor: pointer;
    }

    .spec-lock { display: block; text-align: center; }
    .spec-locked .spec-lock { animation: spec-lock-in 260ms ease-out; }

    @keyframes spec-lock-in {
      from { opacity: 0; transform: translateY(-8px) scale(1.15); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    @media (prefers-reduced-motion: reduce) {
      .spec-locked .spec-lock { animation: none; }
    }

    .talent.closed {
      background: light-dark(#eceff5, var(--ro-panel-2));
      border-style: dashed;
    }

    .talent.closed img {
      filter: grayscale(1) opacity(0.25);
    }

    .talent:hover,
    .talent.on {
      border-color: var(--ro-blue-2);
      box-shadow: 0 0 0 3px rgba(58, 91, 180, 0.25);
    }

    .talent-tip {
      position: fixed;
      z-index: 60;
      max-width: min(340px, calc(100vw - 16px));
      padding: 9px 12px;
      border-radius: 12px;
      background: var(--ro-surface);
      border: 1px solid var(--ro-border);
      box-shadow: 0 10px 28px rgba(36, 65, 142, 0.25);
      font-size: var(--ro-talent-tooltip-font-size, var(--fs-sm));
      line-height: 1.45;
      pointer-events: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .tip-head {
      display: flex;
      align-items: baseline;
      gap: 6px;
      flex-wrap: wrap;
    }

    .tip-head .n {
      color: var(--ro-blue-3);
      font-weight: 900;
    }

    .muted {
      color: var(--ro-muted);
      font-size: var(--fs-xs);
    }

    .wpn {
      color: var(--ro-blue-2);
      font-size: var(--fs-xs);
      font-weight: 800;
    }

    .wpn.off {
      color: var(--ro-shortage);
    }

    .req {
      color: var(--ro-shortage);
      font-size: var(--fs-xs);
      font-weight: 700;
    }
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
  readonly runeKeys = input<ReadonlySet<string>>(new Set());
  readonly rareNodes = computed(() => RUNE_TALENTS.filter(node => node.job === this.treeJobId()).map(node => ({
    ...node, active: this.allocations()[node.id] === node.cost, hasKey: this.runeKeys().has(node.rune),
    available: canBuyRuneTalent(node.id, this.effectiveCurrentJob(), this.jobLevel(), this.allocations(),
      this.runeKeys(), this.profile()),
  })));
  readonly allocations = input.required<TalentAllocationMap>();
  /** 二轉已鎖定的專精分支索引（0..2 或 undefined） */
  readonly profile = input<AdvancedProfile>();
  readonly secondary = computed(() => secondarySpecialization(this.profile() ?? {}));
  readonly canChooseSecondary = computed(() => !!activeAdvancement(this.profile() ?? {}) &&
    this.secondary() === undefined);
  readonly lockedSpec = input<number | undefined>(undefined);
  readonly requireSpecialization = input(false);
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
  readonly selectSpecialization = output<number>();

  readonly hovered = signal<HoveredTooltipState | null>(null);
  private readonly tipBox = viewChild<ElementRef<HTMLElement>>('tipBox');
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly effectiveCurrentJob = computed(() => this.currentJobId() ?? this.treeJobId());

  readonly branchVms = computed<readonly TreeBranchVm[]>(() => {
    const jobId = this.treeJobId();
    const curJob = this.effectiveCurrentJob();
    const jobLv = this.jobLevel();
    const alloc = this.allocations();
    const spec = this.lockedSpec();
    const manifest = this.manifestService.manifest();
    const branches = getJobBranches(jobId);
    const allJobNodes = characterTalents(jobId, this.profile());
    const cols = getTalentTreeColumns(jobId, this.profile());
    const rows = Math.max(1, ...allJobNodes.map((n) => n.row + 1));

    return branches.map((branch) => {
      const nodes = allJobNodes.filter((n) => n.branch === branch.index);
      const spent = getBranchSpentPoints(jobId, branch.index, alloc);
      const totalRanks = nodes.reduce((sum, n) => sum + n.maxRank, 0);
      const dimmed = spec !== undefined && spec !== branch.index && this.secondary() !== branch.index;

      const tiers = Array.from({ length: Math.max(0, rows - 1) }, (_, idx) => {
        // 原作 talentRowRequirement：騎乘分支（騎士／十字軍第 0 分支）第 2 列 2 點、第 5 列 19 點。
        const needed = talentRowRequirement(jobId, branch.index, idx + 1);
        return {
          topPct: ((idx + 1) / rows) * 100,
          needed,
          open: spent >= needed,
        };
      });

      const edges: TreeEdgeVm[] = [];
      for (const node of nodes) {
        for (const reqId of getPrerequisiteIds(node)) {
          const parent = getTalentById(reqId);
          if (!parent || parent.branch !== branch.index) continue;
          const x1 = (parent.col + 0.5) * 100;
          const y1 = (parent.row + 0.5) * 100;
          const x2 = (node.col + 0.5) * 100;
          const y2 = (node.row + 0.5) * 100 - 32;
          const active =
            (alloc[parent.id] ?? 0) >= parent.maxRank &&
            getConflictingPath(node, alloc) === null &&
            !dimmed;
          edges.push({
            id: `${parent.id}->${node.id}`,
            points: `${x1},${y1} ${x2},${y1} ${x2},${y2}`,
            active,
          });
        }
      }

      const nodeVms: TreeNodeVm[] = nodes.map((node) => {
        const rank = alloc[node.id] ?? 0;
        const conflict = getConflictingPath(node, alloc) !== null;
        const rowOk = meetsRowRequirement(node, alloc);
        const prereqOk = meetsPrerequisites(node, alloc);
        const canAdd = canAllocateTalent(node, curJob, jobLv, alloc, spec, this.profile());

        let stateClass = '';
        if (rank >= node.maxRank) stateClass = 'maxed';
        else if (rank > 0) stateClass = 'some';
        else if (conflict) stateClass = 'locked closed';
        else if (!rowOk || !prereqOk || dimmed || (this.requireSpecialization() && spec === undefined)) stateClass = 'locked';
        else if (canAdd) stateClass = 'can';

        return {
          node,
          leftPct: ((node.col + 0.5) / cols) * 100,
          topPct: ((node.row + 0.5) / rows) * 100,
          rank,
          stateClass,
          isFinal: !node.learn && node.row === rows - 1 && node.maxRank === 1,
          rankLabel: node.learn && rank === 0 ? '★' : `${rank}/${node.maxRank}`,
          iconUrl: manifest ? resolveManifestIconUrl(manifest, node.icon) : null,
        };
      });

      return {
        branch,
        spent,
        totalRanks,
        dimmed,
        cols,
        rows,
        heightPx: rows * 62,
        viewBox: `0 0 ${cols * 100} ${rows * 100}`,
        tiers,
        edges,
        nodes: nodeVms,
      };
    });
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
