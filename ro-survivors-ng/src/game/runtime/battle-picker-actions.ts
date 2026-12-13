import { stageRegistry } from '../stages/gameplay-registry';
import { resumeEndlessAfterPick } from '../modes/endless-tower/endless-tower';
import { PICKER_SHIELD_SEC } from '../combat/battle-constants';
import { BattlePhase } from './battle-input';
import { BattlePickerChoiceKind, type BattlePickerChoice } from '../progression/picker-state';
import type { BattleState } from './battle-state';
import { autoChestChoice, canBanishUpgrade, canRerollCard, createPickerState } from '../progression/picker-system';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattlePickerActions = Pick<BattleSimulationContext,
  | 'applyPickerChoice' | 'applyPickerSelection' | 'askSkillDeity' | 'autoSelectChests' | 'autoSelectDeity' | 'autoSelectSkills'
  | 'banishedIds' | 'bankedChestCosts' | 'bankedLevels' | 'chestRerollRules' | 'config' | 'dead'
  | 'difficulty' | 'endless' | 'events' | 'finishSkillDeityPicker' | 'focusedIds' | 'gainRunExp'
  | 'getState' | 'invulnMs' | 'isBankMode' | 'needsSkillDeity' | 'openChestPicker' | 'openLevelPicker'
  | 'openNextBankedReward' | 'pendingChestCost' | 'pendingLevelUps' | 'pendingPicker' | 'perksLeft'
  | 'phase' | 'rerollChestChoices' | 'resolveAutomaticPicker' | 'rng' | 'rollChestSlotReplacement'
  | 'rollCurrentChestChoices' | 'rollCurrentLevelChoices' | 'runItemSlots' | 'setSkillDeity'
  | 'skillDeityEligibleSkills' | 'skills' | 'waveState'
>;

/** 選取手上的卡片，接著處理任何相容的自動選取。 */
export function choosePickerOption(this: BattlePickerActions, index: number): BattleState {
  this.applyPickerSelection(index);
  this.resolveAutomaticPicker();
  return this.getState();
}

/** 套用目前選項並開啟下一個選單，保留自動選取的迴圈控制。 */
export function applyPickerSelection(this: BattlePickerActions, index: number): void {
  if (this.phase !== BattlePhase.Picker || !this.pendingPicker) return;
  const choice = this.pendingPicker.choices[index];
  if (!choice) return;

  const source = this.pendingPicker.source;
  this.applyPickerChoice(choice);

  if (source === 'chest') {
    this.pendingPicker = null;
    this.pendingChestCost = 0;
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

  if (source === 'bank') {
    this.bankedLevels = Math.max(0, this.bankedLevels - 1);
    this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
    if (this.bankedLevels > 0) {
      this.openLevelPicker('bank');
    } else if (!this.askSkillDeity()) {
      this.pendingPicker = null;
      this.phase = 'running';
      this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
    }
    return;
  }

  if (source === 'deity' && this.endless) {
    const themeEvent = resumeEndlessAfterPick(this.endless);
    if (themeEvent) {
      this.events.push({ type: 'tower_theme', block: themeEvent.block, themeId: themeEvent.themeId });
    }
    this.pendingPicker = null;
    this.phase = 'running';
    this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
    return;
  }

  if (source === 'deity') {
    this.finishSkillDeityPicker();
    return;
  }

  // 一般升級選單
  this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
  if (this.pendingLevelUps > 0) {
    this.openLevelPicker('level');
  } else if (!this.askSkillDeity()) {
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
  this.pendingPicker = createPickerState({
    source,
    level: this.pendingPicker.level,
    chestCost: this.pendingPicker.chestCost,
    choices,
    rerollsLeft: this.perksLeft.reroll,
    rerollCardsLeft: this.perksLeft.reroll_card,
    banishesLeft: this.perksLeft.banish,
    banishUpsLeft: this.perksLeft.banish_up,
    focusesLeft: this.perksLeft.focus,
    focusedIds: this.focusedIds,
    banishedIds: this.banishedIds,
  });
  return this.getState();
}

/** 放逐指定技能，並只替換升級選單中的該張卡片。 */
export function banishPickerOption(this: BattlePickerActions, index: number): BattleState {
  if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.banish <= 0) {
    return this.getState();
  }
  const target = this.pendingPicker.choices[index];
  if (!target || target.kind === BattlePickerChoiceKind.Heal) return this.getState();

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
  this.pendingPicker = createPickerState({
    source,
    level: this.pendingPicker.level,
    chestCost: this.pendingPicker.chestCost,
    choices,
    rerollsLeft: this.perksLeft.reroll,
    rerollCardsLeft: this.perksLeft.reroll_card,
    banishesLeft: this.perksLeft.banish,
    banishUpsLeft: this.perksLeft.banish_up,
    focusesLeft: this.perksLeft.focus,
    focusedIds: this.focusedIds,
    banishedIds: this.banishedIds,
  });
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
  this.pendingPicker = createPickerState({
    source: this.pendingPicker.source,
    level: this.pendingPicker.level,
    chestCost: this.pendingPicker.chestCost,
    choices: updatedChoices,
    rerollsLeft: this.perksLeft.reroll,
    rerollCardsLeft: this.perksLeft.reroll_card,
    banishesLeft: this.perksLeft.banish,
    banishUpsLeft: this.perksLeft.banish_up,
    focusesLeft: this.perksLeft.focus,
    focusedIds: this.focusedIds,
    banishedIds: this.banishedIds,
  });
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
  } else if (!this.askSkillDeity()) {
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
    } else if (source === 'deity' && this.autoSelectDeity) {
      if (!resolveAutomaticDeity(this)) return;
    } else {
      return;
    }
  }
  if (this.autoSelectDeity && !this.dead && this.phase === BattlePhase.Running) resolveAutomaticDeity(this);
}

/** 優先選擇升級最多的合格技能。同級優先選關注技能，其餘使用本局亂數。 */
function resolveAutomaticDeity(battle: BattlePickerActions): boolean {
  if (!battle.needsSkillDeity()) return false;
  const eligible = new Set(battle.skillDeityEligibleSkills());
  const candidates = battle.skills.filter((skill) => eligible.has(skill.id));
  if (candidates.length === 0) return false;
  const highest = Math.max(...candidates.map((skill) => skill.level));
  const top = candidates.filter((skill) => skill.level === highest);
  const choice = top.find((skill) => battle.focusedIds.has(skill.id)) ?? top[Math.floor(battle.rng() * top.length)]!;
  battle.setSkillDeity(choice.id);
  if (battle.pendingPicker?.source === 'deity') battle.finishSkillDeityPicker();
  return true;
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
  if (chestSource && this.chestRerollRules) {
    // 原作 rerollChestCard：只重骰同一格；抽不到不同的結果時維持原卡且不扣次數。
    if (target.kind !== BattlePickerChoiceKind.RunItem) return this.getState();
    chosen = this.rollChestSlotReplacement(target);
    if (!chosen) return this.getState();
  } else {
    // 舊續玩與舊重播維持原本的技能池重抽結果。
    const rolled = this.rollCurrentLevelChoices();
    chosen = rolled.find((c) => c.targetId === target.targetId) ?? rolled[0];
  }
  this.perksLeft.reroll_card -= 1;
  const choices = this.pendingPicker.choices.map((c, i) => (i === index && chosen ? chosen : c));
  this.pendingPicker = createPickerState({
    source: this.pendingPicker.source,
    level: this.pendingPicker.level,
    chestCost: this.pendingPicker.chestCost,
    choices,
    rerollsLeft: this.perksLeft.reroll,
    rerollCardsLeft: this.perksLeft.reroll_card,
    banishesLeft: this.perksLeft.banish,
    banishUpsLeft: this.perksLeft.banish_up,
    focusesLeft: this.perksLeft.focus,
    focusedIds: this.focusedIds,
    banishedIds: this.banishedIds,
  });
  return this.getState();
}

/** 原作 banishUpgrade：單項強化放逐（該強化不再出現）。 */
export function banishUpgrade(this: BattlePickerActions, index: number): BattleState {
  if (this.phase !== BattlePhase.Picker || !this.pendingPicker || this.perksLeft.banish_up <= 0) {
    return this.getState();
  }
  const target = this.pendingPicker.choices[index];
  // 原作寶箱卡沒有「放逐強化」：新規則直接忽略，避免把技能強化混進寶箱選單。
  if (this.pendingPicker.source === 'chest' && this.chestRerollRules) return this.getState();
  if (!target || !canBanishUpgrade(target)) return this.getState();
  this.perksLeft.banish_up -= 1;
  const key = `${target.targetId}:${String(target.aspect)}`;
  this.banishedIds.add(key);
  const rolled = this.rollCurrentLevelChoices();
  const replacement = rolled.find((c) => c.targetId === target.targetId && c.aspect !== target.aspect) ?? rolled[0];
  const choices = this.pendingPicker.choices.map((c, i) => (i === index && replacement ? replacement : c));
  this.pendingPicker = createPickerState({
    source: this.pendingPicker.source,
    level: this.pendingPicker.level,
    chestCost: this.pendingPicker.chestCost,
    choices,
    rerollsLeft: this.perksLeft.reroll,
    rerollCardsLeft: this.perksLeft.reroll_card,
    banishesLeft: this.perksLeft.banish,
    banishUpsLeft: this.perksLeft.banish_up,
    focusesLeft: this.perksLeft.focus,
    focusedIds: this.focusedIds,
    banishedIds: this.banishedIds,
  });
  return this.getState();
}

/** 手動開啟 Lv 20 技能 Deity 進化選單（對齊 `main-B5fPZH1M.js` `Co.openSkillDeity()` `@569037`）。 */
export function openSkillDeityPicker(this: BattlePickerActions): BattleState {
  if (this.phase === BattlePhase.Running && !this.dead && this.needsSkillDeity()) {
    this.askSkillDeity();
  }
  return this.getState();
}

/** 選擇指定技能作為本局 Deity 進化對象（對齊 `main-B5fPZH1M.js` `Co.chooseSkillDeity(e)` `@569221`）。 */
export function chooseSkillDeity(this: BattlePickerActions, skillId: string): BattleState {
  if (!this.needsSkillDeity() || !this.skillDeityEligibleSkills().includes(skillId)) {
    return this.getState();
  }
  this.setSkillDeity(skillId);
  if (this.phase === BattlePhase.Picker && this.pendingPicker?.source === 'deity') this.finishSkillDeityPicker();
  return this.getState();
}

/** 金字塔選完神祇後先處理尚未選完的一般升級。 */
export function finishSkillDeityPicker(this: BattlePickerActions): void {
  const expedition = stageRegistry.resolve(this.waveState.script.stageId)?.expedition;
  if (expedition?.continueLevelPickerAfterDeity && !this.isBankMode() && this.pendingLevelUps > 0) {
    this.openLevelPicker('level');
    this.resolveAutomaticPicker();
  } else {
    this.pendingPicker = null;
    this.phase = 'running';
    this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
  }
}

/** 判斷目前模式是否啟用累積升級與獎勵。 */
export function isBankMode(this: BattlePickerActions): boolean {
  // 原作 `get banking(){return this.difficulty.bank===1&&!this.isStory&&!this.endless}`。
  return this.difficulty.bank === 1 && !this.config.isStory && !this.endless;
}
