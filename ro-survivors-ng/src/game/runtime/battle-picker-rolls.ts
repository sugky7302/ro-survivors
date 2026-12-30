import { officialTalentCard, officialTalentTrigger } from '../progression/official-talent-cards';
import { isAssassinTrialId } from '../talents/assassin-trials';
import { knightTrialCard } from './battle-knight-trial';
import { elixirBonus } from '../run-items/expedition-items';
import { maxSkillSlotsForRank } from '../combat/battle-constants';
import { BattlePickerChoiceKind, type BattlePickerChoice } from '../progression/picker-state';
import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import {
  chestChoiceKey,
  chestRerollOverlap,
  rollChestSlotChoice,
  CHEST_REROLL_ATTEMPTS,
  createPickerState,
  rollChestChoices,
  rollLevelUpChoices,
} from '../progression/picker-system';
import { passiveBonuses, rollPassiveBonuses, type PassiveBonuses } from '../characters/stats/passive-upgrade';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import { commonTalents, gunpowderBashCard, talentCards } from '../progression/talent-cards';
import { isWizardTrialTalent, wizardTrialCard } from '../talents/wizard-trial';
import { GUNPOWDER_BASH } from '../talents/gunpowder-bash';
import { currentAssassinCard } from './battle-assassin-trials';
import { refreshGunpowderBashCooldown } from './battle-gunpowder-bash';
import { applySkillUpgrade, createRuntimeSkillSlot, isPassiveSkill } from '../skills/skill-executor';
import { EVOLVE_EFFECT } from '../skills/mechanic-cards.catalog';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattlePickerRolls = Pick<BattleSimulationContext,
  | 'firstRun' | 'assassinTrial' | 'events' | 'bankedLevels' | 'banishedIds' | 'chooseRunItem' | 'config' | 'derived' | 'difficulty' | 'expandedContent'
  | 'focusedIds' | 'healPlayer' | 'level' | 'pendingLevelUps' | 'loadout' | 'nextPassiveBonuses' | 'passiveRanks'
  | 'passives' | 'pendingChestBoost' | 'pendingPicker' | 'perksLeft' | 'phase' | 'recomputeStats' | 'resolveRunItemSlot'
  | 'rng' | 'rollCurrentChestChoices' | 'rollCurrentLevelChoices' | 'runItemSlots'
  | 'skillSlots' | 'skills' | 'stats' | 'zeny'
>;

/** 用本局上鎖的技能池規則抽卡。塔樓可提供獨立的固定 RNG。 */
export function rollCurrentLevelChoices(this: BattlePickerRolls, rngOverride?: () => number): BattlePickerChoice[] {
  // 尚未轉職時只提供本局通用道具，保留玩家選擇，也不會誤學暫借造型的職業技能。
  if (this.firstRun?.novice) return this.rollCurrentChestChoices();
  // 一次拾取可能連升多級。待選數包含當前手牌，重抽不會消耗待選數。
  const firstLevel = this.level - Math.max(1, this.pendingLevelUps) === 1;
  const choices = rollLevelUpChoices({
    expedition: this.config.expeditionPlan,
    firstLevel,
    jobId: this.config.character.job,
    promotionId: this.config.character.promotion,
    skillPoolRules: this.config.skillPoolRules,
    maxSkills: maxSkillSlotsForRank(this.derived.jobRank),
    learnedTalentSkills: this.loadout.learnedSkills,
    weaponType: this.loadout.weaponType,
    hasShield: this.loadout.hasShield,
    slots: this.skillSlots,
    activeSkills: this.skills,
    passiveRanks: this.passiveRanks,
    passiveValues: this.passives,
    discovery: this.config.expeditionPlan
      ? this.stats.luckDiscoveryBonus + elixirBonus(this.runItemSlots, 'luck') : this.stats.discovery,
    easyMode: this.difficulty.easy === 1,
    banishedIds: this.banishedIds,
    focusedIds: this.focusedIds,
    rng: rngOverride ?? this.rng,
  });
  const wizardTrial = this.config.wizardTalentsTrial;
  const trialCard = (firstLevel ? currentAssassinCard(this) : undefined) ?? (this.config.gunpowderBashTrial && firstLevel
    ? gunpowderBashCard(this.config.expeditionPlan, this.skills)
    : wizardTrial && firstLevel && !this.config.expeditionPlan?.wizardTrial
      ? wizardTrialCard(wizardTrial, this.skills, this.config.character.stats) : undefined);
  const forcedCard = trialCard ?? (firstLevel ? knightTrialCard(this) : undefined);
  return forcedCard ? [forcedCard, ...choices.slice(0, 2)] : choices;
}

/** 整手重抽寶箱：最多重骰 {@link CHEST_REROLL_ATTEMPTS} 次，取與目前組合重疊最低的一手。 */
export function rerollChestChoices(
  this: BattlePickerRolls,
  previous: readonly BattlePickerChoice[], useNewRules: boolean,
  ): BattlePickerChoice[] {
  if (!useNewRules) return this.rollCurrentChestChoices();
  let best: BattlePickerChoice[] = previous.slice();
  let bestScore = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < CHEST_REROLL_ATTEMPTS; attempt++) {
    const rolled = this.rollCurrentChestChoices();
    const score = chestRerollOverlap(rolled, previous);
    if (score < bestScore) {
      best = rolled;
      bestScore = score;
    }
    if (score === 0) break;
  }
  return best;
}

/** 單卡重抽寶箱：只重骰同一格，抽到與原卡不同的結果才回傳。 */
export function rollChestSlotReplacement(this: BattlePickerRolls, target: BattlePickerChoice): BattlePickerChoice | undefined {
  const slot = target.descriptionKey as Parameters<typeof rollChestSlotChoice>[1];
  return rollChestSlotChoice({
    discovery: this.config.expeditionPlan
      ? this.stats.luckDiscoveryBonus + elixirBonus(this.runItemSlots, 'luck') : this.stats.discovery,
    easyMode: this.difficulty.easy === 1,
    banishedIds: new Set([...this.banishedIds, ...(this.pendingPicker?.choices ?? [])
      .filter(choice => choice.id !== target.id).map(choice => choice.targetId)]),
    focusedIds: this.focusedIds,
    freeSlots: !!this.config.expeditionPlan,
    occupiedSlots: this.runItemSlots,
    expandedContent: this.expandedContent,
    qualityBoost: this.pendingChestBoost,
    damagePotionRules: this.config.damagePotionRules,
    rng: this.rng,
  }, slot, chestChoiceKey(target));
}

/** 依當前戰鬥條件產生寶箱選項。 */
export function rollCurrentChestChoices(this: BattlePickerRolls): BattlePickerChoice[] {
  return rollChestChoices({
    discovery: this.config.expeditionPlan
      ? this.stats.luckDiscoveryBonus + elixirBonus(this.runItemSlots, 'luck') : this.stats.discovery,
    easyMode: this.difficulty.easy === 1,
    banishedIds: this.banishedIds,
    focusedIds: this.focusedIds,
    freeSlots: !!this.config.expeditionPlan,
    occupiedSlots: this.runItemSlots,
    expandedContent: this.expandedContent,
    qualityBoost: this.pendingChestBoost,
    damagePotionRules: this.config.damagePotionRules,
    rng: this.rng,
  });
}

/** 以當前的升級來源開啟選卡。 */
export function openLevelPicker(this: BattlePickerRolls, source: 'level' | 'bank'): void {
  const choices = this.rollCurrentLevelChoices();
  if (!choices.length) {
    // 待選期間池子不會改變。所有剩餘升級都沒有合法候選，不重複打開空手牌。
    this.events.push({ type: 'loot_message', key: 'battle.emptyHand' });
    this.pendingPicker = null;
    this.pendingLevelUps = 0;
    this.bankedLevels = 0;
    this.phase = 'running';
    return;
  }
  this.pendingPicker = createPickerState({
    source,
    level: this.level,
    choices,
    rerollsLeft: this.perksLeft.reroll,
    rerollCardsLeft: this.perksLeft.reroll_card,
    banishesLeft: this.perksLeft.banish,
    banishUpsLeft: this.perksLeft.banish_up,
    focusesLeft: this.perksLeft.focus,
    focusedIds: this.focusedIds,
    banishedIds: this.banishedIds,
  });
  this.phase = 'picker';
}

/** 將升級卡的被動加成合併至現有進度，並支援舊存檔倍率。 */
export function nextPassiveBonuses(this: BattlePickerRolls, choice: BattlePickerChoice): PassiveBonuses | undefined {
  const spec = PASSIVE_SKILL_SPECS[choice.targetId];
  if (!spec) return undefined;
  const current = passiveBonuses(spec.stats, this.passives[choice.targetId]);
  const bonuses = choice.passiveBonuses ?? rollPassiveBonuses(spec.stats, choice.amount ?? 1);
  return Object.fromEntries(Object.keys(spec.stats).map((stat) => [stat, (current[stat] ?? 0) + (bonuses[stat] ?? 0)]));
}

/** 更新已選卡片改動的戰鬥進度。 */
export function applyPickerChoice(this: BattlePickerRolls, choice: BattlePickerChoice): void {
  switch (choice.kind) {
    case BattlePickerChoiceKind.Heal:
      this.healPlayer(choice.amount ?? 50);
      break;
    case BattlePickerChoiceKind.Zeny:
      this.zeny += choice.amount ?? 50;
      break;
    case BattlePickerChoiceKind.NewSkill:
      // 續玩的舊手牌也要重驗容量，避免已滿格時再加入新招。
      if (this.skills.filter(skill => !skill.isBasic).length >= maxSkillSlotsForRank(this.derived.jobRank)) return;
      if (ACTIVE_SKILL_SPECS[choice.targetId]) {
        if (!this.skills.some((s) => s.id === choice.targetId)) {
          const learned = createRuntimeSkillSlot(choice.targetId, false);
          learned.readyOnLearn = true;
          this.skills.push(learned);
          if (!this.skillSlots.includes(choice.targetId)) {
            this.skillSlots.push(choice.targetId);
          }
        }
      }
      break;
    case BattlePickerChoiceKind.UpgradeSkill: {
      const slot = this.skills.find((s) => s.id === choice.targetId);
      if (slot && choice.aspect && choice.amount !== undefined) {
        applySkillUpgrade(slot, {
          aspect: choice.aspect,
          ...(choice.extraTargets && { extraTargets: choice.extraTargets }),
          ...(choice.extraCd && { extraCd: choice.extraCd }),
          ...(choice.levels && { levels: choice.levels }),
          rarity: choice.rarity,
          amount: choice.amount,
          effect: choice.effect,
          effectArgs: choice.effectArgs,
        });
        // 進化：搭檔招同步取得進化紀錄，並指回這一招。
        const partner = choice.effect === EVOLVE_EFFECT ? this.skills.find(s => s.id === choice.effectArgs?.['partner']) : undefined;
        if (partner) {
          applySkillUpgrade(partner, {
            aspect: choice.aspect, rarity: choice.rarity, amount: 0, effect: EVOLVE_EFFECT, effectArgs: { partner: slot.id },
          });
        }
        // 機制卡與進化卡的選卡回饋：音效加震動，讓玩家感覺這次真的變強了。
        if (choice.effect && choice.aspect === 'effect') {
          const evolve = choice.effect === EVOLVE_EFFECT;
          this.events.push(
            { type: 'sfx', sound: 'levelup', volume: evolve ? 0.9 : 0.7 },
            { type: 'shake', durationMs: evolve ? 320 : 180, magnitude: evolve ? 6 : 3 },
            { type: 'loot_message', key: evolve ? 'battle.cardFeedback.evolve' : 'battle.cardFeedback.mechanic' },
          );
        }
      }
      break;
    }
    case BattlePickerChoiceKind.Talent: {
      const plan = this.config.expeditionPlan;
      const id = choice.targetId;
      if (plan && officialTalentCard(plan, id, this.skills)?.id === choice.id) {
        const pickedTalents = { ...plan.pickedTalents, [id]: 1 };
        const wizard = isWizardTrialTalent(id);
        this.config = { ...this.config, character: { ...this.config.character, talents: pickedTalents },
          expeditionPlan: { ...plan, pickedTalents,
            ...(wizard ? { wizardTalents: { ...plan.wizardTalents, [id]: { talent: id, demo: true, readyAtMs: 0 } } }
              : id !== GUNPOWDER_BASH.id ? { talentDemos: [...(plan.talentDemos ?? []), id] } : {}),
          } };
        if (isAssassinTrialId(id)) this.assassinTrial ??= { demo: false, venomSpent: [] };
        const owner = this.skills.find(slot => slot.id === choice.effectArgs?.['skill'] && slot.id === officialTalentTrigger(id));
        if (owner) applySkillUpgrade(owner, { rarity: 0, aspect: 'dmg', amount: 0 });
        if (id === GUNPOWDER_BASH.id) {
          const bash = this.skills.find(slot => !slot.isBasic && slot.id === 'bash');
          if (bash) refreshGunpowderBashCooldown(bash);
        }
        this.recomputeStats(false);
        break;
      }
      if (id === this.config.assassinTrial && currentAssassinCard(this)?.id === choice.id) {
        this.assassinTrial = { demo: true, venomSpent: [] };
        break;
      }
      if (isWizardTrialTalent(id)) {
        if (id !== this.config.wizardTalentsTrial || !plan || plan.wizardTrial ||
            wizardTrialCard(id, this.skills, this.config.character.stats)?.id !== choice.id) return;
        this.config = { ...this.config, expeditionPlan: { ...plan, wizardTrial: { talent: id, demo: true, readyAtMs: 0 } } };
        break;
      }
      if (id === GUNPOWDER_BASH.id) {
        if (!this.config.gunpowderBashTrial || !plan || gunpowderBashCard(plan, this.skills)?.id !== choice.id) return;
        const pickedTalents = { ...plan.pickedTalents, [id]: 1 };
        this.config = { ...this.config, expeditionPlan: { ...plan, pickedTalents },
          character: { ...this.config.character, talents: pickedTalents } };
        this.recomputeStats(false);
        const bash = this.skills.find(slot => !slot.isBasic && slot.id === 'bash');
        if (bash) refreshGunpowderBashCooldown(bash);
        break;
      }
      const knightCard = knightTrialCard(this);
      if (plan && knightCard?.targetId === id && knightCard.id === choice.id) {
        const pickedTalents = { ...plan.pickedTalents, [id]: 1 };
        this.config = { ...this.config, expeditionPlan: { ...plan, pickedTalents, knightDemoPending: true },
          character: { ...this.config.character, talents: pickedTalents } };
        this.recomputeStats(false);
        break;
      }
      const common = commonTalents.find(key => key === id);
      if (plan?.talentDraws !== undefined && common && choice.id === 'talent:' + common) {
        this.config = { ...this.config, expeditionPlan: { ...plan, [common]: (plan[common] ?? 0) + 1 } };
        // 後備天賦卡也算該技能升一級，下一級才會輪到其他卡種。
        const owner = this.skills.find(skill => !skill.isBasic && skill.id === choice.effectArgs?.['skill']);
        if (owner) applySkillUpgrade(owner, { rarity: 0, aspect: 'dmg', amount: 0 });
        this.recomputeStats(false);
        break;
      }
      if (!plan?.talentPool || !talentCards(plan, this.skills, this.loadout.weaponType, this.loadout.hasShield)
          .some(card => card.targetId === id && card.id === choice.id)) return;
      const node = TALENT_CATALOG[id];
      const boost = node && !node.mod && node.learn;
      const slot = boost && this.skills.find(skill => skill.id === boost);
      if (slot) applySkillUpgrade(slot, { rarity: 0, aspect: 'dmg', amount: 0 });
      else if (plan.talentDraws !== undefined) {
        // 新版抽卡：天賦卡也算作該技能升一級，下一級才會輪到其他卡種。
        const target = choice.effectArgs?.['skill'] ?? node?.mod?.skill ?? node?.learn ?? node?.start?.skill;
        const owner = this.skills.find(skill => !skill.isBasic && skill.id === target);
        if (owner) applySkillUpgrade(owner, { rarity: 0, aspect: 'dmg', amount: 0 });
      }
      // 點數是解鎖費用。一般卡一律套用一份效果，符文沿用完整費用作為啟用標記。
      const pickedTalents = { ...plan.pickedTalents, [id]: node ? 1 : plan.talentPool[id] };
      this.config = { ...this.config, expeditionPlan: { ...plan, pickedTalents },
        character: { ...this.config.character, talents: pickedTalents } };
      this.recomputeStats(false);
      break;
    }
    case BattlePickerChoiceKind.Passive: {
      const next = this.nextPassiveBonuses(choice);
      if (isPassiveSkill(choice.targetId) && next) {
        this.passives[choice.targetId] = next;
        this.passiveRanks[choice.targetId] = (this.passiveRanks[choice.targetId] ?? 0) + 1;
        if (!this.skillSlots.includes(choice.targetId)) {
          this.skillSlots.push(choice.targetId);
        }
        this.recomputeStats(false);
      }
      break;
    }
    case BattlePickerChoiceKind.RunItem: {
      const val = choice.amount ?? 0.1;
      const slotId = this.resolveRunItemSlot(choice.descriptionKey, choice.targetId);
      if (slotId) {
        this.chooseRunItem(slotId, choice.targetId, val, choice.rarity);
        this.recomputeStats(false);
      }
      break;
    }
    default:
      break;
  }
}
