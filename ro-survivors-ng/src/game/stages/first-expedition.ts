import { createMulberry32 } from '@engine';
import { z } from 'zod';

export const FIELD_DEADLINE_MS = 900_000;
export const FIELD_MVP_SEC = 810;
export const FIELD_ELITES = [150, 270, 360, 450, 540, 600, 660, 720] as const;
const moments = [...FIELD_ELITES, 300, 690].sort((a, b) => a - b);

/** 僅保存已決定的分支與下一個事件。怪物與地面掉落沿用戰鬥快照。 */
export const fieldRouteSchema = z.strictObject({
  variation: z.int().nonnegative().optional(),
  altar: z.object({ x: z.number(), y: z.number() }).optional(),
  firstElite: z.int().nonnegative().optional(),
  shardEarned: z.literal(true).optional(),
  cursor: z.int().min(0).max(moments.length),
  first: z.enum(['altar', 'guard', 'invasion']),
  second: z.enum(['mimic', 'pack']),
});

/** 記錄首張遠征的獨立排程。讀檔時不得重抽分支。 */
export type FieldRoute = z.infer<typeof fieldRouteSchema>;

/** 使用獨立亂數流，避免選卡與戰鬥命中改變事件分支。 */
export function createFieldRoute(seed: number): FieldRoute {
  const random = createMulberry32((seed ^ 0x327afa87) >>> 0);
  return {
    cursor: 0,
    // 5:00 一定有小頭目（藍瘋兔或蛙王）。舊版第三個分支「入侵」沒有頭目，選關畫面卻只列出兩隻，
    // 玩家連續遇到會誤以為藍瘋兔不會出現。仍消耗同一次亂數，既有種子的其他事件不變。
    first: (['altar', 'guard', 'guard'] as const)[Math.floor(random() * 3)],
    second: random() < 0.5 ? 'mimic' : 'pack',
  };
}

/** 依時間順序消耗所有到期事件。相同時間重入不會再生成同一批怪物。 */
export function advanceFieldRoute(
  route: FieldRoute, seconds: number,
  spawn: (kind: 'elite' | FieldRoute['first'] | FieldRoute['second'], at: number) => void,
): void {
  while (route.cursor < moments.length && moments[route.cursor] <= seconds + 1e-9) {
    const at = moments[route.cursor++];
    spawn(at === 300 ? route.first : at === 690 ? route.second : 'elite', at);
  }
}
