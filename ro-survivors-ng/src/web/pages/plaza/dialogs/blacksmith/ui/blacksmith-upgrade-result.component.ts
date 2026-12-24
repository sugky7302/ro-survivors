import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { FORGE_QUALITIES, ForgeQuality, getGearEffect, type GearAffix, type GearUpgradeDraft } from '@game/equipment';
import type { GearInstance } from '@game/inventory';
import type { JobId } from '@game/jobs';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective, RoGearIconComponent } from '@web/ui/controls';
import { computeGearInstanceScore } from '@web/ui/inspect-gear';
import { fixedAffixCount } from '@web/ui/item';
import { displayRows } from '../model/affix-display';
import { pairUpgradedAffixes } from '../model/upgrade-result';
import { gearAffixText } from './affix-text';

/** 升階完成後的結果畫面。只比較已保存的裝備與原報價，不再結算任何內容。 */
@Component({
  selector: 'ro-blacksmith-upgrade-result',
  imports: [TranslatePipe, RoButtonDirective, RoGearIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './blacksmith-upgrade-result.component.html',
  styleUrls: ['./blacksmith-bench.css', './blacksmith-upgrade-panel.component.css'],
})
export class BlacksmithUpgradeResultComponent {
  private readonly i18n = inject(TranslateService);
  /** 付款時使用的報價，內含升階前的裝備。 */
  readonly draft = input.required<GearUpgradeDraft<GearInstance>>();
  /** 已保存的升階後裝備。 */
  readonly gear = input.required<GearInstance>();
  readonly name = input('');
  readonly job = input.required<JobId>();
  readonly forgeDust = input.required<number>();
  readonly kafra = input.required<number>();
  readonly next = output<void>();

  protected readonly beforeScore = computed(() => computeGearInstanceScore(this.draft().gear, this.job()));
  protected readonly afterScore = computed(() => computeGearInstanceScore(this.gear(), this.job()));
  protected readonly atTop = computed(() => (this.gear().quality ?? 0) >= ForgeQuality.Artifact);
  protected readonly changes = computed(() => {
    const { rows, gear } = this.draft();
    // 順序與升階預覽相同，玩家可逐列對照。
    const innate = rows.length - (gear.affixes?.length ?? 0);
    const before = displayRows(rows, row => row.before, innate + fixedAffixCount(gear)).map(row => row.before);
    return pairUpgradedAffixes(before, (this.gear().affixes ?? []) as readonly GearAffix[]);
  });
  protected readonly effects = computed(() => {
    const owned = new Set(this.draft().gear.gearEffects ?? []);
    return (this.gear().gearEffects ?? []).filter(id => !owned.has(id)).flatMap(id => getGearEffect(id) ?? []);
  });

  /** 依原裝備的詞綴規則格式化數值，與升階預覽一致。 */
  protected affixText(affix: GearAffix): string {
    return gearAffixText(this.draft().gear, affix, this.i18n);
  }

  /** 顯示品質的正式名稱。 */
  protected qualityName(quality: number): string {
    return this.i18n.t('equipment.forge.quality.' + FORGE_QUALITIES[quality as ForgeQuality].key);
  }
}
