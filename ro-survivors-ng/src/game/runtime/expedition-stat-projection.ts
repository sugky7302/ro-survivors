import { PRIMARY_STATS } from '../characters/character-growth.rules';
import type { CharacterStats } from '../characters/character.types';
import { expeditionStats, type ExpeditionBaseStats } from '../characters/stats/expedition-stats';
import { adjustedHp } from '../characters/stats/battle-stat-projection';
import { getJob } from '../jobs/jobs.rules';
import { RUN_ITEM_SPECS, runItemStatBonus } from '../run-items';
import type { ExpeditionRecord } from '../saves/run-session';

/** 只接收未套用角色素質的裝備面板與已驗證的來源。天賦配點限目前角色。 */
export interface ExpeditionModifiers extends Omit<ExpeditionBaseStats, 'level' | 'stats' | 'hpAtLevelOne'> {
  readonly flatHp: number;
  readonly gear: Partial<CharacterStats>;
  readonly talents: Partial<CharacterStats>;
}

/** 從入場副本重建角色面板。料理逐次累計，局內等級不再自動增加生命與攻擊。 */
export function projectExpeditionStats(record: ExpeditionRecord, modifiers: ExpeditionModifiers) {
  const { character, battle } = record;
  const job = getJob(character.job);
  if (!job) throw new RangeError('無法解析出征職業。');
  const dish = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
  for (const item of battle?.items ?? []) {
    const spec = RUN_ITEM_SPECS[item.id];
    if (spec?.slot !== 'dish') continue;
    for (const effect of spec.effects) {
      const stat = PRIMARY_STATS.find(id => id === effect.key);
      if (stat) dish[stat] += runItemStatBonus(item.values, effect);
    }
  }
  return expeditionStats({
    ...modifiers, stats: character.stats, level: character.level, hpAtLevelOne: job.hp + modifiers.flatHp,
  }, [modifiers.gear, modifiers.talents, dish]);
}

/** 只在戰鬥中變更生命上限時套用差額。讀檔時直接保留已保存的生命。 */
export function expeditionHp(hp: number, maxHp: number, previousMax?: number): number {
  if (hp <= 0) return 0;
  return previousMax === undefined ? Math.min(hp, maxHp) : adjustedHp(hp, previousMax, maxHp);
}
