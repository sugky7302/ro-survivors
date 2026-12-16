import type { GoalChange } from '@game/stages';
import type { Translator } from '@web/adapters/locale';

/** 把一局前後的目標進度寫成結算畫面的一行文字。 */
export function buildGoalLines(change: GoalChange | undefined, t: Translator): readonly string[] {
  if (!change) return [];
  const { progress, before } = change;
  const name = t(progress.nameKey);
  if (progress.target === 1) {
    return [progress.done ? t('stage.goal.summaryDone', { name }) : `${name}　${t('stage.goal.notYet')}`];
  }
  return [t('stage.goal.summaryRow', { name, before, current: progress.current, target: progress.target })];
}
