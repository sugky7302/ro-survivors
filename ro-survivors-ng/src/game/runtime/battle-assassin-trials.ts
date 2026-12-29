import { hasOfficialTalent } from '../progression/official-talent-cards';
import { isAssassinTrialId, type AssassinTrialId } from '../talents/assassin-trials';
import { computeSkillPower } from '../combat/damage-pipeline';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import type { RuntimeSkillSlot, SkillExecutionHost } from '../skills/skill-execution-host';
import { assassinTrialCard } from '../progression/assassin-trial-card';
import type { AssassinBattleHost } from './assassin-battle-host';
import { castCrossSonic, tickCrossSonic } from './battle-cross-sonic';
import { queueRedShadow, tickRedShadow } from './battle-red-shadow';
import { castVenomFangs, strikeVenomFangs } from './battle-venom-fangs';

/** 用同一組資格顯示、接收及還原首級的刺客試玩卡。 */
export function currentAssassinCard(host: Pick<AssassinBattleHost, 'assassinTrial' | 'config' | 'skills'>) {
  return assassinTrialCard(host.config.assassinTrial, host.skills, host.config.character.stats.luk, !!host.assassinTrial);
}

/** 舊試玩由入口指定卡片，正式局依各張已選卡各自開啟。 */
export function hasAssassinTalent(sim: Pick<AssassinBattleHost, 'assassinTrial' | 'config'>, id: AssassinTrialId): boolean {
  return !!sim.assassinTrial && (sim.config.assassinTrial === id || hasOfficialTalent(sim.config.expeditionPlan, id));
}

/** 只接管已選卡的自然施放。回音和裝備追加施放不經此入口。 */
export function castAssassinTrial(
  sim: AssassinBattleHost, slot: RuntimeSkillSlot, host: SkillExecutionHost,
): boolean | undefined {
  if (slot.isBasic || !sim.assassinTrial) return;
  if (hasAssassinTalent(sim, 'cross_sonic') && slot.id === 'sonic_blow' && !sim.assassinTrial.sonic) return castCrossSonic(slot, host);
  if (hasAssassinTalent(sim, 'venom_fangs') && slot.id === 'venom_knife' &&
      sim.skills.some(skill => skill.id === 'grimtooth' && !skill.isBasic)) return castVenomFangs(sim, slot, host);
  return undefined;
}

/** 等到附近有活敵才扣除示範。流程及結算均不讀寫技能冷卻。 */
export function tickAssassinTrial(sim: AssassinBattleHost, host: SkillExecutionHost, skillsBlocked: boolean): void {
  const state = sim.assassinTrial;
  if (!state) return;
  const plan = sim.config.expeditionPlan;
  const trial = sim.config.assassinTrial;
  const official = plan?.talentDemos?.find(isAssassinTrialId);
  const id = trial ?? official;
  if (id && (state.demo || official) && !state.red && !skillsBlocked) {
    const range = id === 'venom_fangs' ? 175 : id === 'red_shadow' ? 130 : 160;
    const target = sim.findNearestEnemies(1, range)[0];
    if (target) {
      const unit = sim.monstersById.get(target.id)!;
      if (id === 'cross_sonic') {
        const slot = sim.skills.find(skill => skill.id === 'sonic_blow' && !skill.isBasic);
        if (slot) castCrossSonic(slot, host);
      } else if (id === 'red_shadow') {
        const spec = ACTIVE_SKILL_SPECS['atk_katar']!;
        queueRedShadow(sim, unit, computeSkillPower(spec, sim.derived) * spec.dmgBase, 'demo');
      } else if (id === 'venom_fangs') {
        const spec = ACTIVE_SKILL_SPECS['venom_knife']!;
        strikeVenomFangs(sim, unit, computeSkillPower(spec, sim.derived) * spec.dmgBase, sim.playerX, sim.playerY, undefined);
        state.demo = false;
      }
      if (official && plan) {
        sim.config = { ...sim.config, expeditionPlan: { ...plan,
          talentDemos: plan.talentDemos?.filter(talent => talent !== official) } };
      }
    }
  }
  if (state.sonic) tickCrossSonic(sim);
  if (state.red) tickRedShadow(sim);
}
