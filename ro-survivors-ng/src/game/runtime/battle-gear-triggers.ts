import { dispatchGearTriggers, type EquippedTrigger } from '../equipment/gear-effects/gear-triggers';
import type { TriggerEvent } from '../equipment/gear-effects/trigger-event';
import { triggerSkillValues } from '../equipment/gear-effects/trigger-skill';
import { scheduleAreaPulses } from '../skills/skill-area-atoms';
import { computeEffectiveSkillMod } from '../skills/skill-modifiers';
import { getSkillProgram } from '../skills/skill-programs.catalog';
import { createRuntimeSkillSlot } from '../skills/skill-slots';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 只用本局亂數、穿戴效果及技能排程，不修改玩家所學技能。 */
type TriggerHost = Pick<BattleSimulationContext,
  'skills' | 'gearTriggers' | 'gearEffectState' | 'rng' | 'hp' | 'getBuffSnapshot' | 'buildSkillHost' | 'skillAtomsRules'>;

/** 對事件發生位置施放固定等級技能。延遲波次保留禁止再觸發的標記，續玩後也只連鎖一層。 */
export function triggerAt(
  battle: TriggerHost, event: TriggerEvent, x: number, y: number,
): void {
  if (!battle.skillAtomsRules || battle.hp <= 0) return;
  dispatchGearTriggers(battle.gearTriggers, event, battle.gearEffectState, battle.rng,
    trigger => triggerAreaSpell(battle, trigger, x, y));
}

/** 裝備與天賦共用一次落點排程，追加波次不能再觸發聯動。 */
export function triggerAreaSpell(battle: TriggerHost, trigger: EquippedTrigger, x: number, y: number): void {
  const rules = battle.skillAtomsRules;
  if (!rules || battle.hp <= 0) return;
  const program = getSkillProgram(trigger.skill, rules);
  if (program?.root.type !== 'AreaPulse') return;
  const host = battle.buildSkillHost(battle.getBuffSnapshot());
  if (!host.skillAtoms) return;
  // 套卡只在實際發動時讀取當前等級，普攻與卡片自身均不列入主動技能。
  const level = trigger.inheritLevel ? battle.skills.reduce((max, slot) =>
    slot.isBasic ? max : Math.max(max, slot.level), 1) : trigger.level;
  const { spec, damage, hits, spread, radius, hit } = triggerSkillValues({ ...trigger, level });
  const slot = createRuntimeSkillSlot(spec.id, false);
  slot.level = level;
  const mods = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode);
  const areaFactor = host.stats.areaMult * mods.areaFactor;
  scheduleAreaPulses(program.root, {
    x, y, hits, waveBaseRadius: radius * areaFactor, areaFactor,
    area: spread, scatterRadius: spread === undefined ? undefined : spread * areaFactor,
  }, {
    skillId: spec.id, element: spec.element, rawDamage: damage * mods.dmgFactor,
    isBasic: false, hitFlags: hit, fromX: x, fromY: y, hitContext: { suppressEquipmentProcs: true },
  }, host, host.skillAtoms, spec);
}
