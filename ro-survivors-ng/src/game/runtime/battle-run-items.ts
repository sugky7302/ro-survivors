import { isSecondJobSkill } from '../skills/second-job-skills.catalog';
import { EXPANDED_RUN_ITEM_SPECS } from '../run-items/expanded-run-items.catalog';
import { runItemStatBonus } from '../run-items/run-item-bonuses.rules';
import { SKILL_DEITY_RULE, computeSkillDeityMod, skillDeityRankForLevel } from '../skills/rules/skill-deity';
import { createEmptySkillMod } from '../combat/battle-constants';
import type { BattlePickerChoice } from '../progression/picker-state';
import type { BattleRunItemSlotEntry, BattleRunItemSlotId } from '../characters/player-state';
import { RUN_ITEM_SPECS } from '../run-items/run-item-specs.catalog';
import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { createPickerState } from '../progression/picker-system';
import { passiveBonuses } from '../characters/stats/passive-upgrade';
import type { ComputedBattleStats } from '../characters/stats/compute-battle-stats';
import { addSkillMod } from '../characters/stats/stat-accumulator';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleRunItems = Pick<BattleSimulationContext,
  | 'banishedIds' | 'endless' | 'expandedContent' | 'focusedIds' | 'getSkillDeityEntry' | 'hasSkillDeity'
  | 'level' | 'needsSkillDeity' | 'passives' | 'pendingPicker' | 'phase' | 'recomputeStats' | 'runItemSlots'
  | 'secondJobSkillRules' | 'skillDeityEligibleSkills' | 'skillDeityPending' | 'skillDeitySlot'
  | 'skills'
>;

/** 限制續玩及測試入口，保留塔和舊局的技能集合。 */
export function isRunSkillAllowed(this: BattleRunItems, id: string): boolean {
  return this.secondJobSkillRules || !isSecondJobSkill(id);
}

/** 原作 `kp.choose`（`soul_linker-JI7_ZzFw.js` `@2592836`）：同槽同物疊加與取最高品質；同槽異物直接替換。 */
export function chooseRunItem(
  this: BattleRunItems,
  slot: BattleRunItemSlotId,
    itemId: string,
    value: number,
    quality: number,
    slots = this.runItemSlots,
  ): void {
  const existing = slots.get(slot);
  const sameItem = existing?.item === itemId;
  slots.set(slot, {
    item: itemId,
    vals: sameItem ? [...existing.vals, value] : [value],
    quality: sameItem ? Math.max(existing.quality, quality) : quality,
  });
}

/** 優先依道具規格決定槽位，舊卡沒有對應規格時使用保存欄位。 */
export function resolveRunItemSlot(this: BattleRunItems, slotOrKey: string | undefined, itemId: string): BattleRunItemSlotId | null {
  const spec =
    RUN_ITEM_SPECS[itemId] ?? (this.expandedContent ? EXPANDED_RUN_ITEM_SPECS[itemId] : undefined);
  if (spec) return spec.slot;
  if (
    slotOrKey === 'potion' ||
    slotOrKey === 'elixir' ||
    slotOrKey === 'blessing' ||
    slotOrKey === 'dish' ||
    slotOrKey === 'deity' ||
    slotOrKey === 'skill'
  ) {
    return slotOrKey;
  }
  return null;
}

/** 查找現行技能神祇，並讀取仍放在神器槽的舊存檔。 */
export function getSkillDeityEntry(this: BattleRunItems, slots = this.runItemSlots) {
  const skillSlot = slots.get('skill');
  if (skillSlot) return skillSlot;
  const deitySlot = slots.get('deity');
  return deitySlot && !RUN_ITEM_SPECS[deitySlot.item] && !EXPANDED_RUN_ITEM_SPECS[deitySlot.item]
    ? deitySlot
    : undefined;
}

/** 查詢本局指定技能的神祇階級。 */
export function deityRankFor(this: BattleRunItems, skillId: string): number {
  const entry = this.getSkillDeityEntry();
  return entry?.item === skillId ? entry.vals.length : 0;
}

/** 回傳目前啟用的神祇階級。 */
export function getSkillDeityRank(this: BattleRunItems): number {
  return this.getSkillDeityEntry()?.vals.length ?? 0;
}

/** 判斷本局是否已有神祇進化。 */
export function hasSkillDeity(this: BattleRunItems): boolean {
  return this.getSkillDeityEntry() !== undefined;
}

/** 原作 `Co.skillDeitySkills()`（`main-B5fPZH1M.js` `@568710`）：已學主動技＋基本普攻皆可作為 Deity 目標。 */
export function skillDeityEligibleSkills(this: BattleRunItems): string[] {
  const list = this.skills
    .filter((s) => !s.isBasic && !isSecondJobSkill(s.id) && Boolean(ACTIVE_SKILL_SPECS[s.id]))
    .map((s) => s.id);
  const basic = this.skills.find((s) => s.isBasic);
  if (basic && ACTIVE_SKILL_SPECS[basic.id]) {
    list.push(basic.id);
  }
  return list;
}

/** 判斷是否仍有待選擇的神祇進化。 */
export function needsSkillDeity(this: BattleRunItems): boolean {
  if (this.endless || this.level < SKILL_DEITY_RULE.level || this.hasSkillDeity()) return false;
  return this.skillDeityEligibleSkills().length > 0;
}

/** 原作 `Co.askSkillDeity()`（`main-B5fPZH1M.js` `@568857`）：達 Lv 20 且未選 Deity 時開啟選擇視窗。 */
export function askSkillDeity(this: BattleRunItems): boolean {
  if (!this.needsSkillDeity()) return false;
  const eligible = this.skillDeityEligibleSkills();
  if (eligible.length === 0) return false;
  this.skillDeityPending = true;
  const rank = Math.max(1, skillDeityRankForLevel(this.level));
  const choices: BattlePickerChoice[] = eligible.map((skillId) => {
    const spec = ACTIVE_SKILL_SPECS[skillId];
    return {
      id: `deity:${skillId}`,
      kind: 'deity',
      targetId: skillId,
      rarity: 4,
      titleKey: spec?.name ?? skillId,
      descriptionKey: '',
      descriptionArgs: { n: rank },
      icon: spec?.icon ?? '',
      badgeKey: 'skill.picker.deity',
      subKey: 'battle.ui.rankN',
    };
  });
  this.pendingPicker = createPickerState({
    source: 'deity',
    level: this.level,
    choices,
    rerollsLeft: 0,
    rerollCardsLeft: 0,
    banishesLeft: 0,
    banishUpsLeft: 0,
    focusesLeft: 0,
    focusedIds: this.focusedIds,
    banishedIds: this.banishedIds,
  });
  this.phase = 'picker';
  return true;
}

/** 原作 `Co.setSkillDeity(e)`（`main-B5fPZH1M.js` `@569360`）。 */
export function setSkillDeity(this: BattleRunItems, skillId: string): void {
  this.runItemSlots.set('skill', this.skillDeitySlot(skillId));
  this.skillDeityPending = false;
  this.recomputeStats(false);
}

/** 建立技能神祇槽位，預覽及確認均依目前等級選用階級。 */
export function skillDeitySlot(this: BattleRunItems, skillId: string) {
  const rank = Math.max(1, skillDeityRankForLevel(this.level));
  return { item: skillId, vals: Array.from({ length: rank }, () => 1), quality: 4 };
}

/** 原作 `Co.syncSkillDeity()`（`main-B5fPZH1M.js` `@569496`）：依 `JJ(level)` 每 10 級自動升階。 */
export function syncSkillDeity(this: BattleRunItems): void {
  const entry = this.runItemSlots.get('skill');
  if (!entry) return;
  const targetRank = skillDeityRankForLevel(this.level);
  if (targetRank > 0 && entry.vals.length !== targetRank) {
    entry.vals = Array.from({ length: targetRank }, () => 1);
  }
}

/** 將技能神祇的修飾合併到指定的計算結果。 */
export function statsWithSkillDeity(
  this: BattleRunItems,
  base: Pick<ComputedBattleStats, 'stats' | 'derived'>, skillId: string, rank: number,
  ): Pick<ComputedBattleStats, 'stats' | 'derived'> {
  const deity = computeSkillDeityMod(skillId, rank);
  if (!deity) return base;
  const { stats, derived } = base;
  const mod = addSkillMod(stats.skillMods[skillId] ?? createEmptySkillMod(), deity.mod);
  return {
    stats: { ...stats, skillMods: { ...stats.skillMods, [skillId]: mod } },
    derived: Object.keys(deity.hit).length ? {
      ...derived,
      skillHitMods: {
        ...derived.skillHitMods,
        [skillId]: { ...derived.skillHitMods[skillId], ...deity.hit },
      },
    } : derived,
  };
}

/** 加總本局被動及寶箱卡在遞減前的點數，供選卡顯示。 */
export function playerRunCardBonuses(this: BattleRunItems): Readonly<Record<string, number>> {
  const totals: Record<string, number> = {};
  for (const [id, progress] of Object.entries(this.passives)) {
    const spec = PASSIVE_SKILL_SPECS[id];
    if (!spec || (typeof progress === 'number' && progress <= 0)) continue;
    for (const [key, amount] of Object.entries(passiveBonuses(spec.stats, progress))) {
      totals[key] = (totals[key] ?? 0) + amount;
    }
  }
  for (const [slot, { item, vals }] of this.runItemSlots) {
    if (slot === 'deity' || slot === 'skill') continue;
    const spec = RUN_ITEM_SPECS[item] ?? (this.expandedContent ? EXPANDED_RUN_ITEM_SPECS[item] : undefined);
    for (const effect of spec?.effects ?? []) {
      totals[effect.key] = (totals[effect.key] ?? 0) + runItemStatBonus(vals, effect);
    }
  }
  return totals;
}

/** 以道具 ID 索引局內槽位，供屬性規則讀取。 */
export function toItemKeyedRunItems(this: BattleRunItems, slots = this.runItemSlots): Readonly<
    Record<string, { readonly stacks: number; readonly vals: readonly number[]; readonly quality: number }>
  > {
  const out: Record<string, { readonly stacks: number; readonly vals: readonly number[]; readonly quality: number }> = {};
  for (const entry of slots.values()) {
    out[entry.item] = { stacks: entry.vals.length, vals: [...entry.vals], quality: entry.quality };
  }
  return out;
}

/** 以槽位為鍵輸出 HUD 可讀取的局內道具。 */
export function toPublicRunItemSlots(this: BattleRunItems): Readonly<Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>>> {
  const out: Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>> = {};
  for (const [slotId, entry] of this.runItemSlots) {
    out[slotId] = {
      item: entry.item,
      vals: [...entry.vals],
      quality: entry.quality,
    };
  }
  return out;
}
