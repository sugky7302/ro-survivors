import { rollExpeditionQuality } from './expedition-quality';
import { bagDestination, EXPEDITION_ITEMS, itemIncrement } from '../run-items/expedition-items';
/**
 * 升級與寶箱三選一選卡系統（支援 Reroll / Banish / Focus / Bank）。
 * 對齊 bundle：`Co.rollChoices`、`Co.upgradeChoices`、`Co.freshChoices`、`Co.rollChest`、`Co.takeChoice`。
 * 純 TypeScript，零 Angular / Three.js / DOM 依賴。
 */

import { FOCUS_WEIGHT_MULTIPLIER } from '../achievements/achievement.constants';

import { BattlePickerChoiceKind, type BattlePickerChoice, type BattlePickerState } from './picker-state';
import type { BattleRunItemSlotEntry, BattleRunItemSlotId } from '../characters/player-state';
import type { BattleSkillModDelta } from '../characters/stats/stats.types';
import type { BattleSkillSlotState } from '../skills/skill-state';
import { DAMAGE_POTION_QUALITY_POINTS } from '../run-items/chest-items.catalog';
import { EXPANDED_RUN_ITEM_LIST, EXPANDED_RUN_ITEM_SPECS } from '../run-items/expanded-run-items.catalog';
import { RUN_ITEM_SPECS } from '../run-items/run-item-specs.catalog';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { rollQualityIndex } from '../loot/loot-system';
import { getSkillAspectRemaining } from '../skills/rules/skill-upgrade-roll';

export {
  createFallbackHealChoice, passiveUpgradeLines, rollLevelUpChoices, type LevelPickerRollContext,
} from './level-up-options';

/** 產生寶箱候選所需的局內狀態。 */
export interface ChestPickerRollContext {
  readonly freeSlots?: boolean;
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
  /** 詛咒寶箱：抽出的道具品質提高的等級，最高到傳說。 */
  readonly qualityBoost?: number;
  readonly rng: () => number;
}

/** 重抽時最多重骰的次數（對齊原作 `$A = 12`）。 */
export const CHEST_REROLL_ATTEMPTS = 12;

const CHEST_ROLL_SLOTS: readonly Exclude<BattleRunItemSlotId, 'skill'>[] = [
  'potion',
  'elixir',
  'blessing',
  'dish',
];

/** 先選合法分類，再抽未出現的道具。滿格仍可強化同物。 */
function rollBag(ctx: ChestPickerRollContext, category?: string): BattlePickerChoice[] {
  const slots = ctx.occupiedSlots ?? new Map();
  const pool = EXPEDITION_ITEMS.filter(item => (!category || item.slot === category) &&
    !ctx.banishedIds.has(item.id) && bagDestination(slots, item.id));
  const cards: BattlePickerChoice[] = [];
  while (pool.length && cards.length < (category ? 1 : 3)) {
    const groups = [...new Set(pool.map(item => item.slot))];
    const group = groups[Math.floor(ctx.rng() * groups.length)];
    const items = pool.filter(item => item.slot === group);
    const weights = items.map(item => ctx.focusedIds.has(item.id) ? FOCUS_WEIGHT_MULTIPLIER : 1);
    let roll = ctx.rng() * weights.reduce<number>((sum, weight) => sum + weight, 0);
    const chosen = items.find((_, index) => (roll -= weights[index]) < 0) ?? items[0];
    pool.splice(pool.indexOf(chosen), 1);
    cards.push(createChestChoice(ctx, chosen.slot, chosen));
  }
  return cards;
}

/** 產生 3 張寶箱局內道具卡牌（依 `soul_linker` `kp.roll` / `kp.rollSlot`：每格最多一件，已佔格僅骰該件精煉）。 */
export function rollChestChoices(ctx: ChestPickerRollContext): BattlePickerChoice[] {
  if (ctx.freeSlots) return rollBag(ctx);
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
  const rolled = ctx.freeSlots ? rollExpeditionQuality(ctx.discovery, ctx.easyMode, ctx.rng)
    : rollQualityIndex(0, ctx.discovery, ctx.easyMode, ctx.rng);
  const rarity = Math.min(4, rolled + (ctx.qualityBoost ?? 0));
  const ratio = rarity / 4;
  const rawVal = chosen.range[0] + (chosen.range[1] - chosen.range[0]) * ratio;
  const scale = chosen.unit ? 1 : 100;
  const potionPoints = chosen.id === 'p_dmg' && ctx.damagePotionRules !== false
    ? DAMAGE_POTION_QUALITY_POINTS.at(rarity)
    : undefined;
  const value = ctx.freeSlots ? itemIncrement(chosen, rarity, ctx.rng) : potionPoints === undefined
    ? Math.max(1, Math.round(rawVal * scale + 1e-9)) / scale
    : potionPoints / 100;

  return {
    id: `run_item:${chosen.id}:${rarity}`,
    kind: 'run_item',
    ...(ctx.freeSlots && { freeSlot: true as const }),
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
  if (ctx.freeSlots) {
    for (let i = 0; i < attempts; i++) {
      const card = rollBag(ctx, slot)[0];
      if (!card || chestChoiceKey(card) !== previousKey) return card;
    }
    return undefined;
  }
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

/** 判斷能否放逐詞綴，純升級卡沒有可放逐的屬性。 */
export function canBanishUpgrade(choice: BattlePickerChoice): boolean {
  if (choice.kind === BattlePickerChoiceKind.UpgradeSkill && choice.aspect === 'dmg' && choice.amount === 0) return false;
  return choice.kind !== BattlePickerChoiceKind.NewSkill && choice.kind !== BattlePickerChoiceKind.Heal && choice.aspect !== undefined && choice.rarity < 4;
}

/** 原作 noBanUp：該技能只剩唯一可用強化（rollTower 無其他同稀有度強化）。 */
export function noBanUpgrade(slotId: string, mods: BattleSkillModDelta): boolean {
  const spec = ACTIVE_SKILL_SPECS[slotId];
  if (!spec) return false;
  const candidates: readonly (keyof BattleSkillModDelta)[] = (spec.aspects.length > 0 ? spec.aspects : ['dmg', 'cd']) as readonly (keyof BattleSkillModDelta)[];
  let available = 0;
  for (const aspect of candidates) {
    if (aspect !== 'dmg' && getSkillAspectRemaining({ id: slotId, mods }, spec, aspect) > 1e-9) available += 1;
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
    if (c.freeSlot) return !!bagDestination(new Map(Object.entries(runItemSlots)) as Map<BattleRunItemSlotId, { item: string }>, c.targetId);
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
    if (c.freeSlot) return !!bagDestination(new Map(Object.entries(runItemSlots)) as Map<BattleRunItemSlotId, { item: string }>, c.targetId);
    const spec = RUN_ITEM_SPECS[c.targetId] ?? EXPANDED_RUN_ITEM_SPECS[c.targetId];
    if (!spec) return false;
    const slot = runItemSlots[spec.slot];
    return !slot || slot.item === c.targetId;
  });
}
