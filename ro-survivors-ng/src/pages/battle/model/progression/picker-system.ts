/**
 * 升級與寶箱三選一選卡系統（支援 Reroll / Banish / Focus / Bank）。
 * 對齊 bundle：`Co.rollChoices`、`Co.upgradeChoices`、`Co.freshChoices`、`Co.rollChest`、`Co.takeChoice`。
 * 純 TypeScript，零 Angular / Three.js / DOM 依賴。
 */

import { FOCUS_WEIGHT_MULTIPLIER } from '@entities/achievement';
import { RUN_LEVEL_CARD_CHOICES } from '@entities/character';
import { RARITIES } from '@entities/item';
import { getStartSkill, type JobId } from '@entities/job';
import { getJobLineage } from '@entities/talent';

import { RARITY_UPGRADE_MULTS } from '../battle-constants';
import { passiveBonuses, rollPassiveBonuses, type PassiveBonuses, type PassiveProgress } from './passive-upgrade';
import {
  BattlePickerChoiceKind,
  type BattlePickerChoice,
  type BattlePickerState,
  type BattleRunItemSlotEntry,
  type BattleRunItemSlotId,
  type BattleSkillModDelta,
  type BattleSkillSlotState,
} from '../battle-state';
import { DAMAGE_POTION_QUALITY_POINTS, EXPANDED_RUN_ITEM_LIST, EXPANDED_RUN_ITEM_SPECS } from '@entities/run-item';
import { RUN_ITEM_SPECS } from '../battle-tables';
import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS, getJobSkillPool } from '@entities/skill';
import { rollQualityIndex } from '../loot/loot-system';
import { getSkillAspectRemaining, type RuntimeSkillSlot, rollSkillUpgrade } from '../skills/skill-executor';

/** 升級選卡的局內狀態；舊局可指定保留原始候選順序。 */
export interface LevelPickerRollContext {
  readonly jobId: JobId;
  readonly promotionId?: JobId;
  /** 舊快照和舊重播指定 false，沿用以儲存欄位查詢的候選。 */
  readonly skillPoolRules?: boolean;
  readonly maxSkills: number;
  readonly learnedTalentSkills: readonly string[];
  readonly weaponType?: string;
  readonly hasShield: boolean;
  readonly slots: readonly string[];
  readonly activeSkills: readonly RuntimeSkillSlot[];
  readonly passiveRanks: Readonly<Record<string, number>>;
  /** 各被動技能已累積的升級量（`this.passives`），供升級卡顯示「目前值」。 */
  readonly passiveValues?: Readonly<Record<string, PassiveProgress>>;
  readonly discovery: number;
  readonly easyMode: boolean;
  readonly banishedIds: ReadonlySet<string>;
  readonly focusedIds: ReadonlySet<string>;
  readonly rng: () => number;
}

// 沿用已存入暫停快照的三個原作升級方向。其他欄位使用被動屬性名稱。
const PASSIVE_STAT_ASPECT: Readonly<Record<string, string>> = {
  damageMult: 'dmg',
  areaMult: 'area',
  haste: 'cd',
};

/** 逐項保留被動加成及升級前的值，供抽卡和續戰共用。 */
export function passiveUpgradeLines(bonuses: PassiveBonuses, current: PassiveBonuses): NonNullable<BattlePickerChoice['lines']> {
  return Object.entries(bonuses).map(([stat, amount]) => ({
    part: { aspect: PASSIVE_STAT_ASPECT[stat] ?? stat, amount },
    current: current[stat] ?? 0,
    base: 0,
  }));
}

/** 依 Focus 權重（3 倍）從候選清單抽出一張並移除（對齊 `Co.takeChoice`） */
function takeWeightedChoice(
  pool: BattlePickerChoice[],
  focusedIds: ReadonlySet<string>,
  rng: () => number,
): BattlePickerChoice {
  const weightOf = (c: BattlePickerChoice): number =>
    focusedIds.has(c.targetId) ? FOCUS_WEIGHT_MULTIPLIER : 1;
  const total = pool.reduce((sum, c) => sum + weightOf(c), 0);
  let r = rng() * total;
  let idx = 0;
  for (; idx < pool.length - 1; idx++) {
    r -= weightOf(pool[idx]!);
    if (r < 0) break;
  }
  return pool.splice(idx, 1)[0]!;
}

/** 產生可新習得技能候選清單（對齊 `Co.freshChoices`） */
function buildFreshSkillChoices(ctx: LevelPickerRollContext): BattlePickerChoice[] {
  if (ctx.slots.length >= ctx.maxSkills) return [];

  const jobs = ctx.skillPoolRules === false
    ? [ctx.jobId, ...(ctx.promotionId ? [ctx.promotionId] : [])]
    : getJobLineage(ctx.promotionId ?? ctx.jobId);
  const poolSet = new Set([...jobs.flatMap(getJobSkillPool), ...ctx.learnedTalentSkills]);

  const owned = new Set<string>([
    ...ctx.activeSkills.map((s) => s.id),
    ...Object.keys(ctx.passiveRanks),
  ]);

  const choices: BattlePickerChoice[] = [];
  for (const skillId of poolSet) {
    if (owned.has(skillId) || ctx.banishedIds.has(skillId)) continue;

    const activeSpec = ACTIVE_SKILL_SPECS[skillId];
    if (activeSpec) {
      if (activeSpec.needsShield && !ctx.hasShield) continue;
      if (
        activeSpec.weapons &&
        activeSpec.weapons.length > 0 &&
        (!ctx.weaponType || !activeSpec.weapons.includes(ctx.weaponType))
      ) {
        continue;
      }
      choices.push({
        id: `new:${skillId}`,
        kind: 'new_skill',
        targetId: skillId,
        rarity: 0,
        titleKey: activeSpec.name,
        descriptionKey: 'skill.picker.newSkill',
        icon: activeSpec.icon,
        focused: ctx.focusedIds.has(skillId),
        badgeKey: 'skill.picker.skill',
        freshKey: 'skill.picker.newSkill',
        subKey: 'battle.ui.on',
      });
      continue;
    }

    const passiveSpec = PASSIVE_SKILL_SPECS[skillId];
    if (passiveSpec) {
      choices.push({
        id: `passive:${skillId}`,
        kind: 'passive',
        targetId: skillId,
        rarity: 0,
        titleKey: passiveSpec.name,
        descriptionKey: 'battle.ui.passive',
        icon: passiveSpec.icon,
        passiveBonuses: rollPassiveBonuses(passiveSpec.stats, 1),
        focused: ctx.focusedIds.has(skillId),
        badgeKey: 'skill.picker.skill',
        freshKey: 'skill.picker.newSkill',
        subKey: 'battle.ui.passive',
      });
    }
  }

  return choices;
}

/** 產生已習得主動與被動技能升級候選清單（對齊 `Co.upgradeChoices`） */
function buildUpgradeChoices(ctx: LevelPickerRollContext): BattlePickerChoice[] {
  const choices: BattlePickerChoice[] = [];

  for (const slot of ctx.activeSkills) {
    if (ctx.banishedIds.has(slot.id)) continue;
    const rarity = rollQualityIndex(0, ctx.discovery, ctx.easyMode, ctx.rng);
    const upgrade = rollSkillUpgrade(slot, rarity, ctx.rng);
    const spec = ACTIVE_SKILL_SPECS[slot.id];
    if (!upgrade || !spec) continue;

    // 基本攻擊（原作 nl()）：空手使用職業起始技能圖示；武器圖示需 manifest，於頁面層套用。
    const icon = slot.isBasic
      ? (ACTIVE_SKILL_SPECS[getStartSkill(ctx.jobId) ?? '']?.icon ?? spec.icon)
      : spec.icon;

    choices.push({
      id: `up:${slot.id}:${upgrade.aspect}:${rarity}`,
      kind: 'upgrade_skill',
      targetId: slot.id,
      rarity: upgrade.rarity,
      titleKey: spec.name,
      descriptionKey: 'skill.picker.level',
      descriptionArgs: { n: slot.level + 1 },
      icon,
      aspect: upgrade.aspect,
      amount: upgrade.amount,
      focused: ctx.focusedIds.has(slot.id),
      badgeKey: RARITIES[upgrade.rarity]?.name ?? 'Común',
      subKey: 'skill.picker.level',
      lines: [{ part: { aspect: upgrade.aspect, amount: upgrade.amount }, current: (slot.mods as unknown as Record<string, number>)[upgrade.aspect] ?? 0, base: 0 }],
    });
  }

  for (const [passiveId, rank] of Object.entries(ctx.passiveRanks)) {
    if (rank <= 0 || ctx.banishedIds.has(passiveId)) continue;
    const spec = PASSIVE_SKILL_SPECS[passiveId];
    if (!spec) continue;
    const rarity = rollQualityIndex(0, ctx.discovery, ctx.easyMode, ctx.rng);
    const mult = RARITY_UPGRADE_MULTS[rarity] ?? 1;

    const bonuses = rollPassiveBonuses(spec.stats, mult);
    const current = passiveBonuses(spec.stats, ctx.passiveValues?.[passiveId]);
    const lines = passiveUpgradeLines(bonuses, current);
    choices.push({
      id: `passive_up:${passiveId}:${rarity}`,
      kind: 'passive',
      targetId: passiveId,
      rarity,
      titleKey: spec.name,
      descriptionKey: 'skill.picker.level',
      descriptionArgs: { n: rank + 1 },
      icon: spec.icon,
      passiveBonuses: bonuses,
      focused: ctx.focusedIds.has(passiveId),
      badgeKey: RARITIES[rarity]?.name ?? 'Común',
      subKey: 'skill.picker.level',
      lines,
    });
  }

  return choices;
}

/** 退回回復選項（所有技能滿級或被禁用時使用，對齊 `X8`）。原作卡片顯示「Carne」與「Recupera 50 HP.」。 */
export function createFallbackHealChoice(): BattlePickerChoice {
  return {
    id: 'heal:potion',
    kind: 'heal',
    targetId: 'potion',
    rarity: 0,
    titleKey: 'skill.picker.meat',
    descriptionKey: 'battle.ui.restores50Hp',
    icon: 'meat',
    amount: 50,
  };
}

/** 產生 3 張升級三選一卡牌（對齊 `Co.rollChoices`） */
export function rollLevelUpChoices(ctx: LevelPickerRollContext): BattlePickerChoice[] {
  const upgrades = buildUpgradeChoices(ctx);
  const fresh = buildFreshSkillChoices(ctx);
  const picked: BattlePickerChoice[] = [];

  // 第一格優先確保起始職業技能（若尚未選擇任何技能槽）
  const startSkill = getStartSkill(ctx.skillPoolRules === false ? ctx.jobId : ctx.promotionId ?? ctx.jobId);
  const startIdx = startSkill ? fresh.findIndex((c) => c.targetId === startSkill) : -1;
  if (startIdx >= 0 && ctx.slots.length === 0) {
    picked.push(fresh.splice(startIdx, 1)[0]!);
  } else if (fresh.length > 0) {
    picked.push(takeWeightedChoice(fresh, ctx.focusedIds, ctx.rng));
  }

  const combined = [...fresh, ...upgrades];
  while (picked.length < RUN_LEVEL_CARD_CHOICES && combined.length > 0) {
    picked.push(takeWeightedChoice(combined, ctx.focusedIds, ctx.rng));
  }

  if (picked.length === 0) {
    picked.push(createFallbackHealChoice());
  }

  // 新技能優先排在前面
  return picked.sort((a, b) => Number(b.kind === BattlePickerChoiceKind.NewSkill) - Number(a.kind === BattlePickerChoiceKind.NewSkill));
}

export interface ChestPickerRollContext {
  readonly discovery: number;
  readonly easyMode: boolean;
  readonly banishedIds: ReadonlySet<string>;
  readonly focusedIds: ReadonlySet<string>;
  /** 原作 `kp.slots`：已佔槽位時該格只會骰出同一件道具以疊加精煉，不會出現同類第二件。 */
  readonly occupiedSlots?: ReadonlyMap<BattleRunItemSlotId, BattleRunItemSlotEntry>;
  /** 舊續玩及重播以 false 保留傷害藥水的原作區間。 */
  readonly damagePotionRules?: boolean;
  /** 啟用擴充內容（E4）：開啟時將 5 種擴充料理／消耗品加入寶箱池，關閉時維持原作池且不耗額外亂數。 */
  readonly expandedContent?: boolean;
  readonly rng: () => number;
}

/** 重抽時最多重骰的次數（對齊原作 `$A = 12`）。 */
export const CHEST_REROLL_ATTEMPTS = 12;

const CHEST_ROLL_SLOTS: readonly Exclude<BattleRunItemSlotId, 'skill'>[] = [
  'potion',
  'elixir',
  'blessing',
  'dish',
  'deity',
];

/** 產生 3 張寶箱局內道具卡牌（依 `soul_linker` `kp.roll` / `kp.rollSlot`：每格最多一件，已佔格僅骰該件精煉）。 */
export function rollChestChoices(ctx: ChestPickerRollContext): BattlePickerChoice[] {
  const remainingSlots: Exclude<BattleRunItemSlotId, 'skill'>[] = [...CHEST_ROLL_SLOTS];
  const specById = (id: string) =>
    RUN_ITEM_SPECS[id] ?? (ctx.expandedContent ? EXPANDED_RUN_ITEM_SPECS[id] : undefined);
  const allSpecs = ctx.expandedContent
    ? [...Object.values(RUN_ITEM_SPECS), ...EXPANDED_RUN_ITEM_LIST]
    : Object.values(RUN_ITEM_SPECS);

  const candidatesForSlot = (slot: Exclude<BattleRunItemSlotId, 'skill'>) => {
    const existing = ctx.occupiedSlots?.get(slot);
    const existingSpec = existing ? specById(existing.item) : undefined;
    if (existing && existingSpec) {
      return ctx.banishedIds.has(existing.item) ? [] : [existingSpec];
    }
    return allSpecs.filter((s) => s.slot === slot && !ctx.banishedIds.has(s.id));
  };

  const picked: BattlePickerChoice[] = [];
  while (picked.length < 3 && remainingSlots.length > 0) {
    const slotWeights = remainingSlots.map((slot) =>
      candidatesForSlot(slot).some((c) => ctx.focusedIds.has(c.id)) ? FOCUS_WEIGHT_MULTIPLIER : 1,
    );
    const totalSlotWeight = slotWeights.reduce((sum, w) => sum + w, 0);
    let slotPick = ctx.rng() * totalSlotWeight;
    let slotIdx = remainingSlots.length - 1;
    for (let i = 0; i < remainingSlots.length; i++) {
      slotPick -= slotWeights[i]!;
      if (slotPick < 0) {
        slotIdx = i;
        break;
      }
    }
    const slot = remainingSlots.splice(slotIdx, 1)[0]!;
    const candidates = candidatesForSlot(slot);
    if (candidates.length === 0) continue;

    const totalWeight = candidates.reduce(
      (sum, c) => sum + (ctx.focusedIds.has(c.id) ? FOCUS_WEIGHT_MULTIPLIER : 1),
      0,
    );
    let r = ctx.rng() * totalWeight;
    let chosen = candidates[candidates.length - 1]!;
    for (const c of candidates) {
      r -= ctx.focusedIds.has(c.id) ? FOCUS_WEIGHT_MULTIPLIER : 1;
      if (r < 0) {
        chosen = c;
        break;
      }
    }

    picked.push(createChestChoice(ctx, slot, chosen));
  }

  return picked;
}

/** 建立單張寶箱卡牌：品質、數值與顯示欄位（對齊原作 `kp.rollSlot` 的單格結果）。 */
function createChestChoice(
  ctx: ChestPickerRollContext,
  slot: Exclude<BattleRunItemSlotId, 'skill'>,
  chosen: (typeof RUN_ITEM_SPECS)[string],
): BattlePickerChoice {
  const rarity = rollQualityIndex(0, ctx.discovery, ctx.easyMode, ctx.rng);
  const ratio = rarity / 4;
  const rawVal = chosen.range[0] + (chosen.range[1] - chosen.range[0]) * ratio;
  const scale = chosen.unit ? 1 : 100;
  const potionPoints = chosen.id === 'p_dmg' && ctx.damagePotionRules !== false
    ? DAMAGE_POTION_QUALITY_POINTS.at(rarity)
    : undefined;
  const value = potionPoints === undefined
    ? Math.max(1, Math.round(rawVal * scale + 1e-9)) / scale
    : potionPoints / 100;

  return {
    id: `run_item:${chosen.id}:${rarity}`,
    kind: 'run_item',
    targetId: chosen.id,
    rarity,
    titleKey: chosen.name,
    descriptionKey: slot,
    descriptionArgs: { value },
    icon: String(chosen.icon),
    amount: value,
    focused: ctx.focusedIds.has(chosen.id),
  };
}

/** 單卡重抽可比較的鍵：同格、同道具、同品質視為同一張卡（對齊原作 `eM`）。 */
export function chestChoiceKey(choice: BattlePickerChoice): string {
  return `${choice.descriptionKey}|${choice.targetId}|${choice.rarity}`;
}

/**
 * 只重抽指定格位的單張寶箱卡（對齊原作 `rerollChestCard`）。
 * 抽到與原卡不同的結果才回傳；該格沒有候選時回傳 undefined，呼叫端不扣次數。
 */
export function rollChestSlotChoice(
  ctx: ChestPickerRollContext,
  slot: Exclude<BattleRunItemSlotId, 'skill'>,
  previousKey: string,
  attempts = CHEST_REROLL_ATTEMPTS,
): BattlePickerChoice | undefined {
  const specById = (id: string) =>
    RUN_ITEM_SPECS[id] ?? (ctx.expandedContent ? EXPANDED_RUN_ITEM_SPECS[id] : undefined);
  const allSpecs = ctx.expandedContent
    ? [...Object.values(RUN_ITEM_SPECS), ...EXPANDED_RUN_ITEM_LIST]
    : Object.values(RUN_ITEM_SPECS);
  const existing = ctx.occupiedSlots?.get(slot);
  const existingSpec = existing ? specById(existing.item) : undefined;
  const candidates = existing && existingSpec
    ? (ctx.banishedIds.has(existing.item) ? [] : [existingSpec])
    : allSpecs.filter((spec) => spec.slot === slot && !ctx.banishedIds.has(spec.id));
  if (candidates.length === 0) return undefined;

  const totalWeight = candidates.reduce(
    (sum, candidate) => sum + (ctx.focusedIds.has(candidate.id) ? FOCUS_WEIGHT_MULTIPLIER : 1),
    0,
  );
  let result: BattlePickerChoice | undefined;
  for (let attempt = 0; attempt < Math.max(1, attempts); attempt++) {
    let r = ctx.rng() * totalWeight;
    let chosen = candidates[candidates.length - 1]!;
    for (const candidate of candidates) {
      r -= ctx.focusedIds.has(candidate.id) ? FOCUS_WEIGHT_MULTIPLIER : 1;
      if (r < 0) {
        chosen = candidate;
        break;
      }
    }
    result = createChestChoice(ctx, slot, chosen);
    if (chestChoiceKey(result) !== previousKey) break;
  }
  return result;
}

/** 整手重抽與原組合的重疊分數：同一張卡 2 分、同道具不同品質 1 分（對齊原作 `aM`）。 */
export function chestRerollOverlap(
  rolled: readonly BattlePickerChoice[],
  previous: readonly BattlePickerChoice[],
): number {
  const keys = new Set(previous.map(chestChoiceKey));
  const items = new Set(previous.map((choice) => choice.targetId));
  let score = 0;
  for (const choice of rolled) {
    if (keys.has(chestChoiceKey(choice))) score += 2;
    else if (items.has(choice.targetId)) score += 1;
  }
  return score;
}

/** 建立 BattlePickerState 快照物件 */
export function createPickerState(params: {
  readonly source: BattlePickerState['source'];
  readonly level?: number;
  readonly chestCost?: number;
  readonly choices: readonly BattlePickerChoice[];
  readonly rerollsLeft: number;
  readonly rerollCardsLeft: number;
  readonly banishesLeft: number;
  readonly banishUpsLeft: number;
  readonly focusesLeft: number;
  readonly focusedIds: ReadonlySet<string>;
  readonly banishedIds: ReadonlySet<string>;
}): BattlePickerState {
  return {
    source: params.source,
    level: params.level,
    chestCost: params.chestCost,
    choices: params.choices,
    rerollsLeft: params.rerollsLeft,
    rerollCardsLeft: params.rerollCardsLeft,
    banishesLeft: params.banishesLeft,
    banishUpsLeft: params.banishUpsLeft,
    focusesLeft: params.focusesLeft,
    focusedIds: [...params.focusedIds],
    banishedIds: [...params.banishedIds],
  };
}

/** 原作 canRerollCard：非新卡且非藥水。 */
export function canRerollCard(choice: BattlePickerChoice): boolean {
  return choice.kind !== BattlePickerChoiceKind.NewSkill && choice.kind !== BattlePickerChoiceKind.Heal;
}

/** 原作 canBanishUpgrade：非新卡、有強化且稀有度低於傳奇。 */
export function canBanishUpgrade(choice: BattlePickerChoice): boolean {
  return choice.kind !== BattlePickerChoiceKind.NewSkill && choice.kind !== BattlePickerChoiceKind.Heal && choice.aspect !== undefined && choice.rarity < 4;
}

/** 原作 noBanUp：該技能只剩唯一可用強化（rollTower 無其他同稀有度強化）。 */
export function noBanUpgrade(slotId: string, mods: BattleSkillModDelta): boolean {
  const spec = ACTIVE_SKILL_SPECS[slotId];
  if (!spec) return false;
  const candidates: readonly (keyof BattleSkillModDelta)[] = (spec.aspects.length > 0 ? spec.aspects : ['dmg', 'cd']) as readonly (keyof BattleSkillModDelta)[];
  let available = 0;
  for (const aspect of candidates) {
    if (getSkillAspectRemaining({ id: slotId, mods }, spec, aspect) > 1e-9) available += 1;
  }
  return available <= 1;
}

/** 每張卡的單卡重抽／放逐旗標（供頁面 pickerView 使用）。 */
export function pickerChoiceFlags(
  choice: BattlePickerChoice,
  slot?: Pick<BattleSkillSlotState, 'id' | 'mods'>,
): { readonly canReroll: boolean; readonly canBanishUpgrade: boolean; readonly noBanUp: boolean } {
  return {
    canReroll: canRerollCard(choice),
    canBanishUpgrade: canBanishUpgrade(choice),
    noBanUp: choice.kind === BattlePickerChoiceKind.UpgradeSkill && slot ? noBanUpgrade(slot.id, slot.mods) : false,
  };
}

/** 原作自動寶箱 N()：選「不會替換現有道具」的卡（同槽同物或空格）；focusedItems 優先，否則隨機。 */
export function autoChestChoice(
  choices: readonly BattlePickerChoice[],
  runItemSlots: Readonly<Record<string, { readonly item: string }>>,
  focusedIds: ReadonlySet<string>,
  rng: () => number,
): BattlePickerChoice | null {
  const nonReplacing = choices.filter((c) => {
    if (c.kind !== BattlePickerChoiceKind.RunItem) return false;
    const spec = RUN_ITEM_SPECS[c.targetId] ?? EXPANDED_RUN_ITEM_SPECS[c.targetId];
    if (!spec) return false;
    const slot = runItemSlots[spec.slot];
    return !slot || slot.item === c.targetId;
  });
  if (nonReplacing.length === 0) return null;
  const focused = nonReplacing.find((c) => focusedIds.has(c.targetId));
  return focused ?? nonReplacing[Math.floor(rng() * nonReplacing.length)]!;
}

/** 原作：有不替換的卡時才顯示自動寶箱按鈕。 */
export function hasAutoChestChoice(
  choices: readonly BattlePickerChoice[],
  runItemSlots: Readonly<Record<string, { readonly item: string }>>,
): boolean {
  return choices.some((c) => {
    if (c.kind !== BattlePickerChoiceKind.RunItem) return false;
    const spec = RUN_ITEM_SPECS[c.targetId] ?? EXPANDED_RUN_ITEM_SPECS[c.targetId];
    if (!spec) return false;
    const slot = runItemSlots[spec.slot];
    return !slot || slot.item === c.targetId;
  });
}
