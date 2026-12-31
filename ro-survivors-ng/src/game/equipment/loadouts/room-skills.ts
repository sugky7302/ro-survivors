import type { Character } from '../../characters/character.types';
import { getBaseJob } from '../../jobs/jobs.rules';
import { jobSkillIds } from '../../skills/expedition-catalog';
import { ACTIVE_SKILL_SPECS } from '../../skills/skill-specs.catalog';
import type { ExpeditionSelection } from './expedition';

/** 回傳隊長與技能房共用的一轉職業主動技能，不要求玩家先投入天賦點。 */
export function roomSkillPool(character: Character): string[] {
  const job = getBaseJob(character.job) ?? character.job;
  return jobSkillIds(job, character).filter(id => {
    const spec = ACTIVE_SKILL_SPECS[id];
    // 反擊踢依賴原版攻擊回呼，房間制的技能軌道無法單獨觸發。
    return spec && !spec.tags.includes('basic') && id !== 'counter_kick';
  });
}

/** 依不重複的本職技能數計算房間放逐上限，最多放逐五招，至少保留五招。 */
export function roomBanishLimit(size: number): number {
  return Math.max(0, Math.min(5, size - 5));
}

/** 依保存順序過濾本職技能。舊角色沿用核心，指定技能優先於放逐。 */
export function resolveRoomSkills(pool: readonly string[], selection?: ExpeditionSelection) {
  const valid = new Set(pool);
  const saved = selection?.designated ?? (selection?.core ? [selection.core] : []);
  const designated = [...new Set(saved)].filter(id => valid.has(id)).slice(0, 3);
  const limit = roomBanishLimit(valid.size);
  const banished = [...new Set(selection?.banished)].filter(id =>
    valid.has(id) && !designated.includes(id)).slice(0, limit);
  return { designated, banished };
}
