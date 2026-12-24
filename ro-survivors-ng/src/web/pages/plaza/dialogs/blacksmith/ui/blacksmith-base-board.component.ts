import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { promotionBranches } from '@game/equipment';
import type { GearInstance } from '@game/inventory';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective, RoGearIconComponent } from '@web/ui/controls';
import {
  bonusLevels, branchBonus, promotionRows, promotionTarget, type BaseBranch, type PromotionRow,
} from '../model/base-promotion';

/** 基底升階工作台：左側比較前後容量，右側選擇分支並付升階石。父視窗負責結算。 */
@Component({
  selector: 'ro-blacksmith-base-board',
  imports: [TranslatePipe, RoButtonDirective, RoGearIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './blacksmith-base-board.component.html',
  styleUrls: ['./blacksmith-bench.css', './blacksmith-upgrade-panel.component.css'],
})
export class BlacksmithBaseBoardComponent {
  private readonly i18n = inject(TranslateService);
  /** 必須是可升階的裝備，沒有升階目標時不顯示內容。 */
  readonly gear = input.required<GearInstance>();
  readonly name = input('');
  readonly meta = input('');
  /** 持有的各階升階石。 */
  readonly stones = input<Readonly<Partial<Record<2 | 3, number>>>>({});
  /** 精煉已達上限。此時沒有可返回的精煉操作。 */
  readonly full = input(false);
  readonly saving = input(false);
  /** 剛完成的精煉或連續精煉訊息。 */
  readonly message = input('');
  readonly promote = output<BaseBranch>();
  readonly back = output<void>();

  private readonly picked = signal<BaseBranch | null>(null);
  protected readonly base = computed(() => this.gear().baseProgress!);
  protected readonly target = computed(() => promotionTarget(this.base()));
  protected readonly branches = computed(() => promotionBranches(this.gear()));
  /** 玩家選取的分支。未選或換成其他部位時使用第一個合法分支。 */
  protected readonly branch = computed(() => {
    const picked = this.picked();
    return picked && this.branches().includes(picked) ? picked : this.branches()[0];
  });
  protected readonly owned = computed(() => this.stones()[this.target() ?? 2] ?? 0);
  protected readonly rows = computed(() => {
    const branch = this.branch();
    return branch ? promotionRows(this.base(), branch) : [];
  });

  /** 選取升階分支，不會扣料。 */
  protected choose(branch: BaseBranch): void {
    this.picked.set(branch);
  }

  /** 顯示分支加成，例如「傷害 +2%」。 */
  protected bonusText(branch: BaseBranch, value: number): string {
    return this.i18n.t(`npc.baseTier.${branch}Bonus`, { value });
  }

  /** 列出分支在目標階級各精煉門檻的加成。 */
  protected bonusList(branch: BaseBranch): string {
    const tier = this.target();
    if (!tier) return '';
    return bonusLevels(tier).map(level => this.i18n.t('npc.baseTier.atRefine', {
      level, bonus: this.bonusText(branch, branchBonus(tier, branch, level)),
    })).join(' · ');
  }

  /** 顯示比較列的項目名稱。 */
  protected rowLabel(row: PromotionRow): string {
    return row.key === 'fp' ? this.i18n.t('npc.fp.board.fpLabel')
      : row.key === 'bonus' ? this.i18n.t('npc.baseTier.refineBonus', { level: row.level! })
      : this.i18n.t('npc.baseTier.' + row.key);
  }

  /** 依項目格式化比較值。尚未解鎖的加成顯示「無」。 */
  protected rowValue(row: PromotionRow, side: 'before' | 'after'): string {
    const value = row[side];
    if (row.key === 'refineCap') return `+${value}`;
    if (row.key === 'fp') return `${value}／${row.max![side === 'before' ? 0 : 1]}`;
    if (row.key === 'bonus') return value ? this.bonusText(this.branch()!, value) : this.i18n.t('npc.baseTier.none');
    return String(value);
  }
}
