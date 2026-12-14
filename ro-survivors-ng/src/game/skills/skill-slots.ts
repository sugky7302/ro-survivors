import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from './skill-specs.catalog';
import type { ActiveSkillSpec } from './skill-specs.schema';
import type { SkillLevelBreakdown } from './skill-upgrade-values';
import { createEmptySkillMod } from '../combat/battle-constants';
import type { BattleSkillSlotState } from './skill-state';
import type { ExpeditionClock, RuntimeSkillSlot } from './skill-execution-host';

/** 查詢主動技能規格 */
export function getActiveSkillSpec(skillId: string): ActiveSkillSpec | undefined {
  return ACTIVE_SKILL_SPECS[skillId];
}

/** 查詢被動技能規格 */
export function isPassiveSkill(skillId: string): boolean {
  return Object.hasOwn(PASSIVE_SKILL_SPECS, skillId);
}

/** 建立新習得主動／普攻技能的執行期槽位 */
export function createRuntimeSkillSlot(skillId: string, isBasic: boolean): RuntimeSkillSlot {
  const spec = ACTIVE_SKILL_SPECS[skillId];
  const baseCdMs = Math.max(150, Math.round((spec?.cdBase ?? 2) * 1000));
  return {
    id: skillId,
    isBasic,
    level: 1,
    cooldownMs: isBasic ? 150 : 400,
    maxCooldownMs: baseCdMs,
    castingMs: 0,
    castingTotalMs: 0,
    echoDelayMs: 0,
    echoAimX: 1,
    echoAimY: 0,
    mods: createEmptySkillMod(),
    history: [],
    casts: 0,
  };
}

/** 轉換為公開唯讀 BattleSkillSlotState */
export function toPublicSkillSlot(slot: RuntimeSkillSlot, gearLevel?: SkillLevelBreakdown): BattleSkillSlotState {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  return {
    id: slot.id,
    isBasic: slot.isBasic,
    level: slot.level,
    ...(gearLevel && { gearLevel }),
    cooldownMs: Math.max(0, Math.round(slot.cooldownMs)),
    maxCooldownMs: Math.max(1, Math.round(slot.maxCooldownMs)),
    retrying: slot.retrying ?? (slot.isBasic && slot.casts === 0),
    ...(slot.castingMs > 0 ? {
      castingMs: slot.castingMs,
      castingTotalMs: slot.castingTotalMs,
      ...(spec && { castVisual: { element: spec.element, area: slot.groundCast?.area } }),
    } : {}),
    mods: { ...slot.mods },
    history: [...slot.history],
  };
}

/** 聖靈召喚在動作與冷卻結束後才進入詠唱。續玩時也只顯示正在進行的詠唱。 */
export function activeCastMs(clock: ExpeditionClock): number {
  if (clock.id === 'soul_strike' && clock.actionMs + clock.cooldownMs > 1e-7) return 0;
  return clock.castMs;
}
