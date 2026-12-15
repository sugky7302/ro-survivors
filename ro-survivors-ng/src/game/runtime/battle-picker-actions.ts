import { commonTalents } from '../progression/talent-cards';
import { resumeEndlessAfterPick } from '../modes/endless-tower/endless-tower';
import { PICKER_SHIELD_SEC } from '../combat/battle-constants';
import { BattlePhase } from './battle-input';
import { BattlePickerChoiceKind, type BattlePickerChoice } from '../progression/picker-state';
import type { BattleState } from './battle-state';
import { autoChestChoice, canBanishUpgrade, canRerollCard, createPickerState } from '../progression/picker-system';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattlePickerActions = Pick<BattleSimulationContext,
  | 'applyPickerChoice' | 'applyPickerSelection' | 'autoSelectChests' | 'autoSelectSkills'
  | 'banishedIds' | 'bankedChestCosts' | 'bankedLevels' | 'chestRerollRules' | 'config' | 'dead'
  | 'difficulty' | 'endless' | 'events' | 'focusedIds' | 'gainRunExp'
  | 'getState' | 'invulnMs' | 'isBankMode' | 'openChestPicker' | 'openLevelPicker'
  | 'openNextBankedReward' | 'pendingChestBoost' | 'pendingChestCost' | 'pendingLevelUps' | 'pendingPicker' | 'perksLeft'
  | 'phase' | 'rerollChestChoices' | 'resolveAutomaticPicker' | 'rng' | 'rollChestSlotReplacement'
  | 'rollCurrentChestChoices' | 'rollCurrentLevelChoices' | 'runItemSlots'
  | 'skills' | 'derived' | 'waveState'
>;

/** 更換手牌並同步剩餘次數。重建時保留來源、等級和開箱費用，不再抽取亂數。 */
function replaceChoices(state: BattlePickerActions, choices: readonly BattlePickerChoice[]): void {
  const hand = state.pendingPicker;
  if (!hand) return;
  state.pendingPicker = createPickerState({
    source: hand.source,
    level: hand.level,
    chestCost: hand.chestCost,
    choices,
    rerollsLeft: state.perksLeft.reroll,
    rerollCardsLeft: state.perksLeft.reroll_card,
    banishesLeft: state.perksLeft.banish,
    banishUpsLeft: state.perksLeft.banish_up,
    focusesLeft: state.perksLeft.focus,
    focusedIds: state.focusedIds,
    banishedIds: state.banishedIds,
  });
}

/** 選取手上的卡片，接著處理任何相容的自動選取。 */
export function choosePickerOption(this: BattlePickerActions, index: number): BattleState {
  this.applyPickerSelection(index);
  this.resolveAutomaticPicker();
  return this.getState();
}

/** 計算已取得的天賦次數。普攻開局不送，裝備加級僅計入已學主動技。 */
function earnedDraws(state: BattlePickerActions): number {
  let draws = 0;
  for (const skill of state.skills) {
    const gear = skill.isBasic ? 0 : state.derived.skillLevelSources?.[skill.id] ?? 0;
    draws += (skill.isBasic ? 0 : 1) + Math.floor((skill.level + gear) / 5);
  }
  return draws;
}

/** 套用目前選項並開啟下一個選單，保留自動選取的迴圈控制。 */
export function applyPickerSelection(this: BattlePickerActions, index: number): void {
  if (this.phase !== BattlePhase.Picker || !this.pendingPicker) return;
  const choice = this.pendingPicker.choices[index];
  if (!choice && this.pendingPicker.choices.length) return;
  const source = this.pendingPicker.source;
  const due = this.config.expeditionPlan?.talentDraws;
  const before = due === undefined ? 0 : earnedDraws(this);
  if (choice) this.applyPickerChoice(choice);
  else this.events.push({ type: 'loot_message', key: 'battle.emptyHand' });

  if (source === 'chest') {
    this.pendingPicker = null;
    this.pendingChestCost = 0;
    this.pendingChestBoost = 0;
    if (this.isBankMode()) {
      this.openNextBankedReward();
    } else if (this.pendingLevelUps > 0) {
      this.openLevelPicker('level');
    } else {
      this.phase = 'running';
      this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
    }
    return;
  }

  const plan = this.config.expeditionPlan;
  if (plan && due !== undefined) {
    // 純學習節點也會升級。以實際等級差計算，避免多級卡、續玩或重抽重複入帳。
    const remaining = Math.max(0, due - 1) + earnedDraws(this) - before;
    if (remaining > 0) {
      this.config = { ...this.config, expeditionPlan: { ...plan, talentDraws: remaining } };
      const cards = this.rollCurrentLevelChoices();
      if (cards.length) {
        replaceChoices(this, cards);
        return;
      }
      this.events.push({ type: 'loot_message', key: 'battle.emptyHand' });
    }
    if (due || remaining) this.config = { ...this.config, expeditionPlan: { ...plan, talentDraws: 0 } };
  }

  if (source === 'bank') {
    this.bankedLevels = Math.max(0, this.bankedLevels - 1);
    this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
    if (this.bankedLevels > 0) {
      this.openLevelPicker('bank');
    } else {
      this.pendingPicker = null;
      this.phase = 'running';
      this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
    }
    return;
  }

  if (source === 'level' && this.endless) {
    const themeEvent = resumeEndlessAfterPick(this.endless);
    if (themeEvent) {
      this.events.push({ type: 'tower_theme', block: themeEvent.block, themeId: themeEvent.themeId });
    }
    this.pendingPicker = null;
    this.phase = 'running';
    this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
    return;
  }

  // 一般升級選單
  this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
  if (this.pendingLevelUps > 0) {
    this.openLevelPicker('level');
  } else {
    this.pendingPicker = null;
    this.phase = 'running';
    this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
  }
}

/** 重抽目前選擇，並消耗有效的重骰次數。 */
export function rerollPicker(this: BattlePickerActions): BattleState {
  if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.reroll <= 0) {
    return this.getState();
  }
  this.perksLeft.reroll -= 1;
  const source = this.pendingPicker.source;
  // 原作 rerollChest 只從寶箱池重抽，並盡量避開目前這一手；升級選單維持原本的技能池。
  const choices = source === 'chest'
    ? this.rerollChestChoices(this.pendingPicker.choices, this.chestRerollRules)
    : this.rollCurrentLevelChoices();
  replaceChoices(this, choices);
  if (!choices.length) this.applyPickerSelection(0);
  return this.getState();
}

/** 放逐指定技能，並只替換升級選單中的該張卡片。 */
export function banishPickerOption(this: BattlePickerActions, index: number): BattleState {
  if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.banish <= 0) {
    return this.getState();
  }
  const target = this.pendingPicker.choices[index];
  if (!target || commonTalents.some(id => id === target.targetId) || target.kind === BattlePickerChoiceKind.Heal) return this.getState();

  this.perksLeft.banish -= 1;
  this.banishedIds.add(target.targetId);
  this.focusedIds.delete(target.targetId);

  const source = this.pendingPicker.source;
  const previousChoices = this.pendingPicker.choices;
  let choices: BattlePickerChoice[];
  if (source === 'chest') {
    choices = this.rollCurrentChestChoices();
  } else {
    const rolled = this.rollCurrentLevelChoices();
    const retainedIds = new Set(
      previousChoices.filter((_, choiceIndex) => choiceIndex !== index).map(({ targetId }) => targetId),
    );
    const replacement = rolled.find((choice) =>
      choice.kind !== BattlePickerChoiceKind.Heal && !retainedIds.has(choice.targetId),
    ) ?? rolled.find((choice) => choice.kind === BattlePickerChoiceKind.Heal);
    choices = replacement
      ? previousChoices.map((choice, choiceIndex) => choiceIndex === index ? replacement : choice)
      : previousChoices.filter((_, choiceIndex) => choiceIndex !== index);
  }
  replaceChoices(this, choices);
  if (!choices.length) this.applyPickerSelection(0);
  return this.getState();
}

/** 記錄選項為關注項目，供後續抽卡權重使用。 */
export function focusPickerOption(this: BattlePickerActions, index: number): BattleState {
  if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.focus <= 0) {
    return this.getState();
  }
  const target = this.pendingPicker.choices[index];
  if (!target || target.kind === BattlePickerChoiceKind.Heal || this.focusedIds.has(target.targetId)) {
    return this.getState();
  }
  this.perksLeft.focus -= 1;
  this.focusedIds.add(target.targetId);

  const updatedChoices = this.pendingPicker.choices.map((c) =>
    c.targetId === target.targetId ? { ...c, focused: true } : c,
  );
  replaceChoices(this, updatedChoices);
  return this.getState();
}

/** 開啟已累積的獎勵，先領取已付費的寶箱，再處理一般升級。 */
export function openBankedPicker(this: BattlePickerActions): BattleState {
  if (this.phase !== BattlePhase.Running || this.dead || !this.isBankMode()
    || (this.bankedLevels === 0 && this.bankedChestCosts.length === 0)) {
    return this.getState();
  }
  this.openNextBankedReward();
  return this.getState();
}

/** 依拾取順序顯示已付費的寶箱。候選內容用盡時，補發經驗並繼續處理佇列。 */
export function openNextBankedReward(this: BattlePickerActions): void {
  while (this.bankedChestCosts.length > 0) {
    const paid = this.bankedChestCosts.shift()!;
    const choices = this.rollCurrentChestChoices();
    if (choices.length > 0) {
      this.openChestPicker(choices, paid);
      return;
    }
    this.gainRunExp(30);
  }
  if (this.bankedLevels > 0) {
    this.openLevelPicker('bank');
  } else {
    this.phase = 'running';
    this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
  }
}

/** 依目前的自動操作使用手上的選項。銀行選單仍由玩家處理。 */
export function resolveAutomaticPicker(this: BattlePickerActions): void {
  while (!this.dead && this.phase === BattlePhase.Picker && this.pendingPicker) {
    const { source, choices } = this.pendingPicker;
    if (choices.length === 0) return;
    if (source === 'level' && this.autoSelectSkills && this.pendingLevelUps > 0) {
      const focused = choices.findIndex((choice) => this.focusedIds.has(choice.targetId));
      this.applyPickerSelection(focused >= 0 ? focused : Math.floor(this.rng() * choices.length));
    } else if (source === 'chest' && this.autoSelectChests) {
      const choice = autoChestChoice(choices, Object.fromEntries(this.runItemSlots), this.focusedIds, this.rng);
      if (!choice) return;
      this.applyPickerSelection(choices.indexOf(choice));
    } else {
      return;
    }
  }
}

/** 原作 rerollCard：單卡重抽（同技能換一個強化）。 */
export function rerollCard(this: BattlePickerActions, index: number): BattleState {
  if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.reroll_card <= 0) {
    return this.getState();
  }
  const target = this.pendingPicker.choices[index];
  if (!target || !canRerollCard(target)) return this.getState();
  const chestSource = this.pendingPicker.source === 'chest';
  let chosen: BattlePickerChoice | undefined;
  if (chestSource) {
    // 原作 rerollChestCard：只重骰同一格；抽不到不同的結果時維持原卡且不扣次數。
    if (target.kind !== BattlePickerChoiceKind.RunItem) return this.getState();
    chosen = this.rollChestSlotReplacement(target);
    if (!chosen) return this.getState();
  } else {
    // 單卡重抽保留其他卡的目標，不重複發同一招。
    const rolled = this.rollCurrentLevelChoices();
    chosen = rolled.find((c) => c.targetId === target.targetId) ?? rolled.find(candidate =>
      !this.pendingPicker?.choices.some(choice => choice.targetId === candidate.targetId));
    if (!chosen) return this.getState();
  }
  this.perksLeft.reroll_card -= 1;
  const choices = this.pendingPicker.choices.map((c, i) => (i === index && chosen ? chosen : c));
  replaceChoices(this, choices);
  return this.getState();
}

/** 原作 banishUpgrade：單項強化放逐（該強化不再出現）。 */
export function banishUpgrade(this: BattlePickerActions, index: number): BattleState {
  if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.banish_up <= 0) {
    return this.getState();
  }
  const target = this.pendingPicker.choices[index];
  // 原作寶箱卡沒有「放逐強化」：新規則直接忽略，避免把技能強化混進寶箱選單。
  if (this.pendingPicker.source === 'chest') return this.getState();
  if (!target || !canBanishUpgrade(target)) return this.getState();
  this.perksLeft.banish_up -= 1;
  const key = `${target.targetId}:${String(target.aspect)}`;
  this.banishedIds.add(key);
  const rolled = this.rollCurrentLevelChoices();
  const replacement = rolled.find((c) => c.targetId === target.targetId && c.aspect !== target.aspect) ?? rolled.find(candidate =>
      !this.pendingPicker?.choices.some(choice => choice.targetId === candidate.targetId));
  if (!replacement) {
    this.banishedIds.delete(key);
    this.perksLeft.banish_up++;
    return this.getState();
  }
  const choices = this.pendingPicker.choices.map((c, i) => (i === index && replacement ? replacement : c));
  replaceChoices(this, choices);
  return this.getState();
}

/** 判斷目前模式是否啟用累積升級與獎勵。 */
export function isBankMode(this: BattlePickerActions): boolean {
  // 原作 `get banking(){return this.difficulty.bank===1&&!this.isStory&&!this.endless}`。
  return this.difficulty.bank === 1 && !this.config.isStory && !this.endless;
}
