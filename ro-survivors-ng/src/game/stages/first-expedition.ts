import { createMulberry32 } from '@engine';
import { z } from 'zod';

export const FIELD_DEADLINE_MS = 900_000;
export const FIELD_MVP_SEC = 810;
/**
 * 首張遠征給新手的減壓係數：不穿任何裝備、Base／Job 等級不超過 10 也要打得過。
 * mob＝普通怪、小頭目與首領的血量與傷害倍率；count＝一般刷怪的同場上限與每秒生成數；
 * horde＝獸潮隻數；event＝額外事件（精英、獸群入侵）的隻數；
 * bossHp、bossDamage＝小頭目與首領在 mob 之外再乘的血量與傷害倍率。
 */
export const FIELD_EASE = { mob: 0.1, count: 0.3, horde: 0.2, event: 0.3, bossHp: 0.04, bossDamage: 0.2 };
/** 怪物等級規則下不再特別減壓：新手難度改由等級曲線與重複挑戰成長決定。 */
export const FIELD_EASE_NONE = { mob: 1, count: 1, horde: 1, event: 1, bossHp: 1, bossDamage: 1 };
/** 依本局規則取得首張遠征的減壓係數。舊局沿用 FIELD_EASE，怪物等級規則局為不減壓。 */
export function fieldEaseFor(levelRules: boolean | undefined): typeof FIELD_EASE {
  return levelRules ? FIELD_EASE_NONE : FIELD_EASE;
}
/** 小頭目與首領的減壓：生成與讀檔還原共用，避免續玩後首領突然變強。 */
export function easeFieldBoss(boss: { hp: number; maxHp: number; damage: number; baseDamage: number }): void {
  boss.hp = boss.maxHp = Math.max(1, Math.round(boss.maxHp * FIELD_EASE.bossHp));
  boss.damage = boss.baseDamage = Math.max(1, Math.round(boss.baseDamage * FIELD_EASE.bossDamage));
}
/** 固定登場的小頭目。時間不隨種子改變，事件另外照排。 */
export const FIELD_MINIS = [{ id: 'eclipse', t: 180 }, { id: 'toad', t: 420 }] as const;
export const FIELD_ELITES = [150, 270, 360, 450, 540, 600, 660, 720] as const;
const moments = [...FIELD_ELITES, 300, 690].sort((a, b) => a - b);

/** 僅保存已決定的分支與下一個事件。怪物與地面掉落沿用戰鬥快照。 */
export const fieldRouteSchema = z.strictObject({
  variation: z.int().nonnegative().optional(),
  altar: z.object({ x: z.number(), y: z.number() }).optional(),
  firstElite: z.int().nonnegative().optional(),
  shardEarned: z.literal(true).optional(),
  cursor: z.int().min(0).max(moments.length),
  // altar、guard 只留給舊存檔。新局的小頭目改為固定時間登場。
  first: z.enum(['altar', 'guard', 'invasion', 'pack']),
  second: z.enum(['mimic', 'pack']),
});

/** 記錄首張遠征的獨立排程。讀檔時不得重抽分支。 */
export type FieldRoute = z.infer<typeof fieldRouteSchema>;

/** 使用獨立亂數流，避免選卡與戰鬥命中改變事件分支。 */
export function createFieldRoute(seed: number): FieldRoute {
  const random = createMulberry32((seed ^ 0x327afa87) >>> 0);
  return {
    cursor: 0,
    // 5:00 的額外事件：獸群入侵或三隻精英。小頭目不再走事件。
    first: random() < 0.5 ? 'invasion' : 'pack',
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
