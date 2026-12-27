import type { SkillTargetRef } from '../skills/skill-execution-host';
import { computeEffectiveSkillMod } from '../skills/skill-modifiers';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { canUseWizardTalent, type WizardTrialTalent, WIZARD_TRIAL_TALENTS } from '../talents/wizard-trial';
import type { WizardTrialState } from '../talents/wizard-trial-state';
import { impactDoublePageChant, planDoublePageChant } from './double-page-chant';
import { aimIcePrison, ICE_PRISON_RADIUS, ICE_PRISON_WINDUP_MS, impactIcePrison } from './ice-prison';
import { impactThunderIceNeedle } from './thunder-ice-needle';
import { nearestWizardTarget, type WizardTalentHost } from './wizard-talent-hit';

const ICE_TALENTS = ['icePrison', 'thunderIceNeedle'] as const;
const WIZARD_TALENTS = [...ICE_TALENTS, 'doublePageChant'] as const;

const RETRY_RADIUS = 132;
const MIN_TRIGGER_GAP_MS = 3900;
const DAMAGE_FACTORS = { icePrison: 2.14, thunderIceNeedle: 1.65, doublePageChant: 1.9 } as const;

/** 取得對應局內卡的獨立計時。讀取舊試玩存檔時仍核對試玩設定。 */
export function activeWizardTalent(host: Pick<WizardTalentHost, 'config' | 'skills'>, id: WizardTrialTalent): WizardTrialState | undefined {
  const plan = host.config.expeditionPlan;
  const state = host.config.wizardTalentsTrial === id ? plan?.wizardTrial
    : plan?.officialTalents && plan.pickedTalents?.[id] ? plan.wizardTalents?.[id] : undefined;
  if (state && state.talent === id &&
    canUseWizardTalent(state.talent, host.skills, host.config.character.stats)) return state;
  return undefined;
}

/** 只有命中造成傷害才占用本次冰箭的天賦機會。以首個可用落點為中心。 */
export function onWizardColdBoltHit(host: WizardTalentHost, hit: SkillTargetRef, castIndex: number): void {
  for (const id of ICE_TALENTS) {
    const state = activeWizardTalent(host, id);
    if (!state || !canTrigger(host, state, castIndex)) continue;
    const target = host.findSkillEnemyById(hit.id) ?? nearestWizardTarget(host, hit, RETRY_RADIUS);
    if (target) prepareStrike(host, state, target, castIndex);
  }
}

/** 自然火箭完成詠唱時可以啟動第二頁，回音與自動副本在呼叫方排除。 */
export function onWizardFireBoltCast(host: WizardTalentHost, target: SkillTargetRef, castIndex: number): void {
  const state = activeWizardTalent(host, 'doublePageChant');
  if (state && canTrigger(host, state, castIndex)) {
    prepareStrike(host, state, target, castIndex);
  }
}

/** 失去敵人時保留示範的使用權。常規施放仍在下一次自然詠唱觸發。 */
export function advanceWizardTalent(host: WizardTalentHost): void {
  for (const id of WIZARD_TALENTS) {
    const state = activeWizardTalent(host, id);
    if (state) advanceWizardStrike(host, state);
  }
}

/** 結算已排程的落點。每張卡各自扣除示範與冷卻。 */
function advanceWizardStrike(host: WizardTalentHost, state: WizardTrialState): void {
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
