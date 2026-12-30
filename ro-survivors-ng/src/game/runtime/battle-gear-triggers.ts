import { MonsterTier } from '../monsters/monster.constants';
import { dispatchGearTriggers, type EquippedCardProc, type EquippedTrigger } from '../equipment/gear-effects/gear-triggers';
import type { TriggerEvent } from '../equipment/gear-effects/trigger-event';
import { triggerSkillValues } from '../equipment/gear-effects/trigger-skill';
import { scheduleAreaPulses } from '../skills/skill-area-atoms';
import { computeEffectiveSkillMod } from '../skills/skill-modifiers';
import { getSkillProgram } from '../skills/skill-programs.catalog';
import { CARD_BURST_SKILL } from '../skills/damage-source';
import { createRuntimeSkillSlot } from '../skills/skill-slots';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 只用本局亂數、穿戴效果及技能排程，不修改玩家所學技能。 */
type TriggerHost = Pick<BattleSimulationContext,
  'skills' | 'gearTriggers' | 'gearEffectState' | 'rng' | 'hp' | 'getBuffSnapshot' | 'buildSkillHost' | 'skillAtomsRules'>;

/** 卡片只操作本次事件涉及的戰鬥狀態，不得更動開局鎖定的裝備。 */
type CardProcHost = Pick<BattleSimulationContext,
  | 'cardProcs' | 'stats' | 'skills' | 'shield' | 'healPlayer' | 'addOrRefreshBuff'
  | 'events' | 'monsters' | 'applyRawDamageToMonster' | 'canTargetMonster' | 'playerX' | 'playerY'>;

/** 先沿用地面技能的判定順序，再處理卡片直接效果。兩者共用局內亂數和可續玩的冷卻。 */
export function triggerAt(
  battle: TriggerHost & CardProcHost, event: TriggerEvent, x: number, y: number,
): void {
  if (!battle.skillAtomsRules || battle.hp <= 0) return;
  dispatchGearTriggers(battle.gearTriggers, event, battle.gearEffectState, battle.rng,
    trigger => triggerAreaSpell(battle, trigger, x, y, 'card'));
  dispatchGearTriggers(battle.cardProcs, event, battle.gearEffectState, battle.rng,
    proc => applyCardProc(battle, proc, x, y));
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
  const element = spec.element;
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

const CARD_RADIUS = 120;
const BURST_TARGETS = 4;
const CARD_FX = {
  burst: 'fx_magnum', frost: 'fx_frost_nova', shock: 'fx_lightning',
  heal: 'fx_heal', shield: 'fx_blessing', haste: 'fx_blessing', refresh: 'fx_blessing',
} as const;

/** 直接效果以玩家或事件位置為中心。護盾與跑速只保留較強值，主動技能最多提前至可施放。 */
function applyCardProc(battle: CardProcHost, { kind, value }: EquippedCardProc, x: number, y: number): void {
  switch (kind) {
    case 'heal':
      battle.healPlayer(battle.stats.maxHp * value);
      break;
    case 'shield':
      battle.shield = Math.max(battle.shield, Math.round(battle.stats.maxHp * value));
      break;
    case 'haste':
      battle.addOrRefreshBuff('card.speed', value, 3000);
      break;
    case 'refresh':
      for (const skill of battle.skills) {
        if (!skill.isBasic) skill.cooldownMs = Math.max(0, skill.cooldownMs - value);
      }
      break;
    default:
      applyCardArea(battle, kind, value, x, y);
      return;
  }
  battle.events.push({ type: 'fx', fx: CARD_FX[kind], x: battle.playerX, y: battle.playerY, radius: 50, durationMs: 320 });
}

/** 只影響落點半徑內可受擊的敵人。首領免疫暈眩，緩速時間減半。 */
function applyCardArea(
  battle: CardProcHost, kind: 'burst' | 'frost' | 'shock', value: number, x: number, y: number,
): void {
  battle.events.push({ type: 'fx', fx: CARD_FX[kind], x, y, radius: CARD_RADIUS, durationMs: 320 });
  // 追擊鎖定最靠近落點的四名敵人，避免怪群越密時，單卡傷害無上限地成長。
  const targets = kind === 'burst' ? battle.monsters
    .filter(mob => (mob.x - x) ** 2 + (mob.y - y) ** 2 <= CARD_RADIUS ** 2 && battle.canTargetMonster(mob))
    .sort((a, b) => (a.x - x) ** 2 + (a.y - y) ** 2 - (b.x - x) ** 2 - (b.y - y) ** 2)
    .slice(0, BURST_TARGETS) : battle.monsters;
  const damage = kind === 'burst' ? Math.max(1, Math.round(value * Math.max(battle.stats.atk, battle.stats.matk))) : 0;
  for (const mob of targets) {
    const dx = mob.x - x;
    const dy = mob.y - y;
    if (dx * dx + dy * dy > CARD_RADIUS ** 2 || !battle.canTargetMonster(mob)) continue;
    const status = mob.statuses;
    if (kind === 'burst') {
      // 追加傷害仍要結算首領保護與掉落，但不再觸發命中或擊殺效果。
      battle.applyRawDamageToMonster(mob, damage, false, CARD_BURST_SKILL, undefined, undefined,
        undefined, undefined, undefined, true);
    } else if (kind === 'frost') {
      const duration = mob.tier === MonsterTier.Normal ? value : value / 2;
      status.slowMs = Math.max(status.slowMs, duration);
      status.slowFactor = Math.max(status.slowFactor, 0.5);
    } else if (mob.tier === MonsterTier.Normal) {
      status.stunMs = Math.max(status.stunMs, value);
    }
  }
}
