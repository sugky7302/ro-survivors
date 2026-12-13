import { computeRefinedBaseStats } from '../refine.rules';

/** 只列出正值的精煉攻防。防禦先判斷是否顯示，再取整，實戰仍使用原精度。 */
export function gearSummary(gear: Parameters<typeof computeRefinedBaseStats>[0]) {
  const { atk, matk, def } = computeRefinedBaseStats(gear);
  return {
    atk: atk > 0 ? atk : undefined,
    matk: matk > 0 ? matk : undefined,
    def: def > 0 ? Math.round(def) : undefined,
  };
}
