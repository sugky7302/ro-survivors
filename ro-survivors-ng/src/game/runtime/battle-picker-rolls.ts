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
import { applySkillUpgrade, createRuntimeSkillSlot, isPassiveSkill } from '../skills/skill-executor';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattlePickerRolls = Pick<BattleSimulationContext,
  | 'banishedIds' | 'chooseRunItem' | 'config' | 'derived' | 'difficulty' | 'expandedContent'
  | 'focusedIds' | 'healPlayer' | 'level' | 'loadout' | 'nextPassiveBonuses' | 'passiveRanks'
  | 'passives' | 'pendingPicker' | 'perksLeft' | 'phase' | 'recomputeStats' | 'resolveRunItemSlot'
  | 'rng' | 'rollCurrentChestChoices' | 'rollCurrentLevelChoices' | 'runItemSlots' | 'setSkillDeity'
  | 'skillSlots' | 'skills' | 'stats' | 'zeny'
>;

/** 用本局上鎖的技能池規則抽卡。塔樓可提供獨立的固定 RNG。 */
export function rollCurrentLevelChoices(this: BattlePickerRolls, rngOverride?: () => number): BattlePickerChoice[] {
  return rollLevelUpChoices({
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
    discovery: this.stats.discovery,
    easyMode: this.difficulty.easy === 1,
    banishedIds: this.banishedIds,
    focusedIds: this.focusedIds,
    rng: rngOverride ?? this.rng,
  });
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
    discovery: this.stats.discovery,
    easyMode: this.difficulty.easy === 1,
    banishedIds: this.banishedIds,
    focusedIds: this.focusedIds,
    occupiedSlots: this.runItemSlots,
    expandedContent: this.expandedContent,
    damagePotionRules: this.config.damagePotionRules,
    rng: this.rng,
  }, slot, chestChoiceKey(target));
}

/** 依當前戰鬥條件產生寶箱選項。 */
export function rollCurrentChestChoices(this: BattlePickerRolls): BattlePickerChoice[] {
  return rollChestChoices({
    discovery: this.stats.discovery,
    easyMode: this.difficulty.easy === 1,
    banishedIds: this.banishedIds,
    focusedIds: this.focusedIds,
    occupiedSlots: this.runItemSlots,
    expandedContent: this.expandedContent,
    damagePotionRules: this.config.damagePotionRules,
    rng: this.rng,
  });
}

/** 以當前的升級來源開啟選卡。 */
export function openLevelPicker(this: BattlePickerRolls, source: 'level' | 'bank'): void {
  const choices = this.rollCurrentLevelChoices();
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
      if (ACTIVE_SKILL_SPECS[choice.targetId]) {
        if (!this.skills.some((s) => s.id === choice.targetId)) {
          this.skills.push(createRuntimeSkillSlot(choice.targetId, false));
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
          rarity: choice.rarity,
          amount: choice.amount,
          effect: choice.effect,
          effectArgs: choice.effectArgs,
        });
      }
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
    case BattlePickerChoiceKind.Deity: {
      this.setSkillDeity(choice.targetId);
      break;
    }
    default:
      break;
  }
}
