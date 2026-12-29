import type { MeleeContact } from '../events/melee-contact';
import { skillCastVolume } from './battle-skill-audio';
import type { SkillExecutionHost } from './skill-execution-host';
import type { ActiveSkillSpec } from './skill-specs.schema';

const contactSkills = new Set(['atk_sword', 'atk_twohand', 'atk_spear', 'atk_lance', 'atk_katar', 'pierce']);

/** 補上共用武器接觸資料，保留單體技能現有的目標、傷害結算和事件內容。 */
export function withDirectMeleeContact(host: SkillExecutionHost, spec: ActiveSkillSpec): SkillExecutionHost {
  const gunpowderBashTargets = spec.id === 'bash' ? host.gunpowderBashTargets : undefined;
  const gunpowderBash = gunpowderBashTargets !== undefined;
  const ironwall = spec.id === 'bash' && host.ironwallBash === true;
  if ((!gunpowderBash && !ironwall && !contactSkills.has(spec.id)) || host.skillHitContext?.copy || host.skillHitContext?.extraEcho ||
      host.skillHitContext?.triggerOrigin) return host;
  const contact: MeleeContact = {
    contacts: new Map(),
    events: [],
    ...(gunpowderBash && { gunpowderBash: 'ready' }),
    ...(spec.sound && { fallbackSound: {
      type: 'sfx', sound: spec.sound, volume: skillCastVolume(spec.sound, 0.45), limit: 2,
    } }),
  };
  return {
    ...host,
    ...(gunpowderBashTargets && { findNearestEnemies: gunpowderBashTargets }),
    meleeContact: contact,
    emitSkillCast: (skillId, x, y, isCast) => host.emitSkillCast(skillId, x, y, gunpowderBash || ironwall ? false : isCast, contact),
    emitSfx: (sound, volume, limit) => host.emitSfx(sound, volume, limit, sound === spec.sound ? contact : undefined),
    emitFx: (x, y, radius, fx, durationMs, target) =>
      host.emitFx(x, y, radius, fx, durationMs, target, fx === `fx_${spec.id}` ? contact : undefined),
    dealDirectDamage: params => host.dealDirectDamage({ ...params, meleeContact: contact }),
  };
}
