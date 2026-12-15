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
    trigger => triggerAreaSpell(battle, trigger, x, y, 'card'));
}

/** 裝備與天賦共用一次落點排程。成功排程才回傳真值，追加波次不能再觸發聯動。 */
export function triggerAreaSpell(
  battle: TriggerHost, trigger: EquippedTrigger, x: number, y: number, triggerOrigin: 'card' | 'talent',
): boolean {
  const rules = battle.skillAtomsRules;
  if (!rules || battle.hp <= 0) return false;
  const program = getSkillProgram(trigger.skill, rules);
  if (program?.root.type !== 'AreaPulse') return false;
  const host = battle.buildSkillHost(battle.getBuffSnapshot());
  if (!host.skillAtoms) return false;
  // 套卡只在實際發動時讀取當前等級，普攻與卡片自身均不列入主動技能。
  const level = trigger.inheritLevel ? battle.skills.reduce((max, slot) =>
    slot.isBasic ? max : Math.max(max, slot.level), 1) : trigger.level;
  const { spec, hits, spread, radius, hit } = triggerSkillValues({ ...trigger, level });
  // 天賦追加沿用已學技能的強化。卡片獨立施放，不繼承裝備加級或局內卡片。
  const learned = triggerOrigin === 'talent' ? battle.skills.find(slot => slot.id === spec.id) : undefined;
  const slot = learned ?? { ...createRuntimeSkillSlot(spec.id, false), level };
  const derived = !learned && host.derived.skillLevelSources
    ? { ...host.derived, skillLevelSources: undefined } : host.derived;
  const mods = computeEffectiveSkillMod(slot, spec, host.stats, derived, host.easyMode);
  const element = spec.id === 'meteor_storm' && derived.ext['shadowApocalypse'] ? 'dark' : spec.element;
  const areaFactor = host.stats.areaMult * mods.areaFactor;
  return scheduleAreaPulses(program.root, {
    x, y, hits, waveBaseRadius: radius * areaFactor, areaFactor,
    area: spread, scatterRadius: spread === undefined ? undefined : spread * areaFactor,
  }, {
    // dmgFactor 已包含等級倍率，不能再次乘上舊表的成長傷害。
    skillId: spec.id, element, rawDamage: spec.dmgBase * mods.dmgFactor,
    isBasic: false, hitFlags: hit, fromX: x, fromY: y, hitContext: { suppressEquipmentProcs: true, triggerOrigin },
  }, host, host.skillAtoms, spec);
}
