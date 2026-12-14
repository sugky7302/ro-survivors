import { z } from 'zod';
import { SPECIAL_STAGES } from '../stages.catalog';

/** 決鬥使用固定數值。選關、生成、快照及還原共用同一筆資料。 */
export const rescueBoss = SPECIAL_STAGES['glast_rescue'].mvp!.stats!;

export const RescuePhase = {
  Briefing: 'briefing', Wagon: 'wagon', Freeing: 'freeing', Escort: 'escort',
  Gate: 'gate', Duel: 'duel', Throne: 'throne', Done: 'done',
} as const;
/** 救援演出和單局共用的進度。完成結算後不再存檔。 */
export type RescuePhase = (typeof RescuePhase)[keyof typeof RescuePhase];

const position = z.strictObject({ x: z.number().min(0).max(9600), y: z.number().min(0).max(9600) });
export const rescueRouteSchema = z.discriminatedUnion('phase', [
  z.strictObject({ phase: z.enum(['briefing', 'wagon', 'gate', 'throne']) }),
  z.strictObject({ phase: z.literal('freeing'), progressMs: z.number().min(0).max(1000) }),
  z.strictObject({ phase: z.literal('escort'), princess: position, deadlineMs: z.number().positive() }),
  z.strictObject({ phase: z.literal('duel'), deadlineMs: z.number().positive() }),
]);

/** 續玩時沿用絕對期限和公主位置，路徑依目前碰撞圖重算。 */
export type RescueRoute = z.infer<typeof rescueRouteSchema>;
