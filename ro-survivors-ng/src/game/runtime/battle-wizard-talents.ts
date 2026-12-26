import type { SkillTargetRef } from '../skills/skill-execution-host';
import { computeEffectiveSkillMod } from '../skills/skill-modifiers';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { canUseWizardTalent, WIZARD_TRIAL_TALENTS } from '../talents/wizard-trial';
import type { WizardTrialState } from '../talents/wizard-trial-state';
import { impactDoublePageChant, planDoublePageChant } from './double-page-chant';
import { aimIcePrison, ICE_PRISON_RADIUS, ICE_PRISON_WINDUP_MS, impactIcePrison } from './ice-prison';
import { impactThunderIceNeedle } from './thunder-ice-needle';
import { nearestWizardTarget, type WizardTalentHost } from './wizard-talent-hit';

const RETRY_RADIUS = 132;
const MIN_TRIGGER_GAP_MS = 3900;
const DAMAGE_FACTORS = { icePrison: 2.14, thunderIceNeedle: 1.65, doublePageChant: 1.9 } as const;

/** 設定需和續玩資料選中同一張天賦。正式局與失去必要技能的局不會執行試玩效果。 */
export function activeWizardTalent(host: Pick<WizardTalentHost, 'config' | 'skills'>): WizardTrialState | undefined {
  const state = host.config.expeditionPlan?.wizardTrial;
  if (state && state.talent === host.config.wizardTalentsTrial &&
    canUseWizardTalent(state.talent, host.skills, host.config.character.stats)) return state;
  return undefined;
}

/** 只有命中造成傷害才占用本次冰箭的天賦機會。以首個可用落點為中心。 */
export function onWizardColdBoltHit(host: WizardTalentHost, hit: SkillTargetRef, castIndex: number): void {
  const state = activeWizardTalent(host);
  if (!state || state.talent === 'doublePageChant' || !canTrigger(host, state, castIndex)) return;
  const target = host.findSkillEnemyById(hit.id) ?? nearestWizardTarget(host, hit, RETRY_RADIUS);
  if (target) prepareStrike(host, state, target, castIndex);
}

/** 自然火箭完成詠唱時可以啟動第二頁，回音與自動副本在呼叫方排除。 */
export function onWizardFireBoltCast(host: WizardTalentHost, target: SkillTargetRef, castIndex: number): void {
  const state = activeWizardTalent(host);
  if (state?.talent === 'doublePageChant' && canTrigger(host, state, castIndex)) {
    prepareStrike(host, state, target, castIndex);
  }
}

/** 失去敵人時保留示範的使用權。常規施放仍在下一次自然詠唱觸發。 */
export function advanceWizardTalent(host: WizardTalentHost): void {
  const state = activeWizardTalent(host);
  if (!state) return;
  if (state.pending) {
    const strike = state.pending;
    if (strike.dueMs > host.elapsedMs) return;
    delete state.pending;
    const radius = state.talent === 'icePrison' ? ICE_PRISON_RADIUS : RETRY_RADIUS;
    const primary = strike.primary;
    const target = host.findSkillEnemyById(strike.targetId) ?? nearestWizardTarget(host, strike, radius) ??
      (primary ? host.findSkillEnemyById(primary.id) ?? nearestWizardTarget(host, primary, RETRY_RADIUS) : undefined);
    if (!target) return;
    state.demo = false;
    switch (state.talent) {
      case 'icePrison': impactIcePrison(host, strike, target); break;
      case 'thunderIceNeedle': impactThunderIceNeedle(host, strike, target); break;
      case 'doublePageChant': impactDoublePageChant(host, strike, target); break;
    }
  } else if (state.demo) {
    const target = nearestWizardTarget(host, { x: host.playerX, y: host.playerY }, 380);
    if (target) prepareStrike(host, state, target);
  }
}

/** 示範與例行觸發共用頻率限制，避免同一輪冰箭重複加成。 */
function canTrigger(host: WizardTalentHost, state: WizardTrialState, castIndex: number): boolean {
  return !state.demo && !state.pending && host.elapsedMs >= state.readyAtMs && castIndex > (state.lastCast ?? -1);
}

/** 每次只預算一份固定傷害。範圍與連線規則只能分配此預算。 */
function prepareStrike(host: WizardTalentHost, state: WizardTrialState, target: SkillTargetRef, castIndex?: number): void {
  const trigger = WIZARD_TRIAL_TALENTS[state.talent].trigger;
  const skill = host.skills.find(slot => slot.id === trigger && !slot.isBasic)!;
  const spec = ACTIVE_SKILL_SPECS[trigger]!;
  const mods = computeEffectiveSkillMod(skill, spec, host.stats, host.derived, host.difficulty.easy === 1);
  const rawDamage = spec.dmgBase * mods.dmgFactor * DAMAGE_FACTORS[state.talent];
  state.readyAtMs = host.elapsedMs + MIN_TRIGGER_GAP_MS;
  if (castIndex !== undefined) state.lastCast = castIndex;
  if (state.talent === 'doublePageChant') {
    state.pending = planDoublePageChant(host, target, rawDamage);
    return;
  }
  const icePrison = state.talent === 'icePrison';
  const anchor = icePrison ? aimIcePrison(host, target) : target;
  if (icePrison) host.events.push({ type: 'fx', x: anchor.x, y: anchor.y, radius: ICE_PRISON_RADIUS,
    durationMs: ICE_PRISON_WINDUP_MS, fx: 'fx_trial_ice_prison_close' });
  state.pending = { dueMs: host.elapsedMs + (icePrison ? ICE_PRISON_WINDUP_MS : 0), rawDamage,
    targetId: anchor.id, x: anchor.x, y: anchor.y, fromX: host.playerX, fromY: host.playerY };
}
