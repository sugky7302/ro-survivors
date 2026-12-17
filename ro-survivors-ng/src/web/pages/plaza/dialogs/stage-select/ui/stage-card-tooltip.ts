import { getCardById, getExpandedCardById } from '@game/items';
import type { TranslateService } from '@web/adapters/locale';
import type { QualityTooltipContent } from '@web/ui/controls';

/** 為掉落預覽與冒險目標合併卡片效果，保留各入口提供的顯示名稱。 */
export function stageCardTooltip(id: number, title: string, i18n: TranslateService): QualityTooltipContent {
  const expanded = getExpandedCardById(id);
  const card = getCardById(id) ?? expanded;
  const effects = [
    ...(card?.bonuses ?? []),
    ...(expanded?.attackModifiers ?? []),
    ...(expanded?.defenseModifiers ?? []),
  ].flatMap(effect => effect.text ? [i18n.t(effect.text)] : []);
  return {
    title, quality: 4,
    body: { subtitle: i18n.t('battle.ui.card'), lines: [...new Set(effects)], plainLines: true },
  };
}
