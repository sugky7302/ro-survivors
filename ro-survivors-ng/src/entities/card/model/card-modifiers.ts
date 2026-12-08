/**
 * 擴充內容（E2）卡片種族／屬性／體型傷害倍率與抗性減傷純規則。
 *
 * RO 官方傷害乘區規則（來源：iRO Wiki / RateMyServer / rAthena `src/map/battle.cpp` `battle_calc_cardfix`）：
 * - 攻擊端卡片增傷依類別分為三個獨立乘區：**種族（race）**、**屬性（element）**、**體型（size）**。
 * - **同類相加、不同類相乘**：
 *   `mult = (1 + Σ racePct) × (1 + Σ elementPct) × (1 + Σ sizePct)`
 *   例如：2 張海葵卡（對人形 +20% × 2）為 `1 + 0.40 = 1.40×`；
 *   1 張海葵卡（對人形 +20%）配 1 張礦工卡（對中型 +15%）為 `1.20 × 1.15 = 1.38×`。
 * - 防禦端卡片減傷依類別分為 **屬性抗性（elementResist）**、**種族抗性（raceResist）**、**體型抗性（sizeResist）**；
 *   同類抗性相加（可為負值，如惡魔波利卡對非無屬性增傷 `-0.50`），不同類相乘，單一乘區下限夾在 `0`：
 *   `dmgMult = max(0, 1 - Σ elementResist) × max(0, 1 - Σ raceResist) × max(0, 1 - Σ sizeResist)`。
 * - 設計隔離：本檔位於 `entities/card`，不匯入 `entities/monster`（遵守 FSD 同層不跨 Slice 規則）；
 *   種族／屬性／體型聯集型別與 `@entities/monster` 結構相容，高層可直接傳入 `MonsterAttributes`。
 */

import type { CardDefinition } from './types';

/** 與 `@entities/monster` `MonsterElement` 結構相容之 RO 十大屬性識別碼。 */
export const CardTargetElement = {
  Neutral: 'neutral',
  Water: 'water',
  Earth: 'earth',
  Fire: 'fire',
  Wind: 'wind',
  Poison: 'poison',
  Holy: 'holy',
  Shadow: 'shadow',
  Ghost: 'ghost',
  Undead: 'undead',
} as const;
/** 由 CardTargetElement 常數取得可用值。 */
export type CardTargetElement = (typeof CardTargetElement)[keyof typeof CardTargetElement];

/** 與 `@entities/monster` `MonsterRace` 結構相容之 RO 十大種族識別碼。 */
export const CardTargetRace = {
  Formless: 'formless',
  Undead: 'undead',
  Brute: 'brute',
  Plant: 'plant',
  Insect: 'insect',
  Fish: 'fish',
  Demon: 'demon',
  Demihuman: 'demihuman',
  Angel: 'angel',
  Dragon: 'dragon',
} as const;
/** 由 CardTargetRace 常數取得可用值。 */
export type CardTargetRace = (typeof CardTargetRace)[keyof typeof CardTargetRace];

/** 與 `@entities/monster` `MonsterSize` 結構相容之 RO 三種體型識別碼。 */
export const CardTargetSize = {
  Small: 'small',
  Medium: 'medium',
  Large: 'large',
} as const;
/** 由 CardTargetSize 常數取得可用值。 */
export type CardTargetSize = (typeof CardTargetSize)[keyof typeof CardTargetSize];

/** 受擊目標之種族、屬性、體型資訊（與 `MonsterAttributes` 結構相容）。 */
export interface CardTargetProfile {
  readonly race?: CardTargetRace;
  readonly element?: CardTargetElement;
  readonly size?: CardTargetSize;
}

/** 攻擊者身上單筆依目標種族／屬性／體型生效的增傷詞綴（`value` 為小數比例，如 `0.2` 代表 `+20%`）。 */
export type CardAttackModifier =
  | { readonly kind: 'race'; readonly target: CardTargetRace; readonly value: number; readonly expanded?: boolean; readonly text?: string }
  | { readonly kind: 'element'; readonly target: CardTargetElement; readonly value: number; readonly expanded?: boolean; readonly text?: string }
  | { readonly kind: 'size'; readonly target: CardTargetSize; readonly value: number; readonly expanded?: boolean; readonly text?: string };

/** 防禦者身上單筆依來襲屬性／攻擊者種族／體型生效的減傷詞綴（`value` 為小數比例，正值為減傷如 `0.3` 代表 `-30%`，負值為增傷如 `-0.5` 代表 `+50%`）。 */
export type CardDefenseModifier =
  | { readonly kind: 'elementResist'; readonly target: CardTargetElement; readonly value: number; readonly expanded?: boolean; readonly text?: string }
  | { readonly kind: 'raceResist'; readonly target: CardTargetRace; readonly value: number; readonly expanded?: boolean; readonly text?: string }
  | { readonly kind: 'sizeResist'; readonly target: CardTargetSize; readonly value: number; readonly expanded?: boolean; readonly text?: string };

/** 擴充卡片可攜帶的條件式戰鬥修正（皆屬擴充內容 E2）。 */
export type CardTargetModifier = CardAttackModifier | CardDefenseModifier;

/** 擴充卡片對一般怪物可施加的 E3 玩家對怪物異常狀態（與 `@entities/status-effect` 結構相容）。 */
export const CardStatusInflictId = {
  Sleep: 'sleep',
  Curse: 'curse',
  Silence: 'silence',
  Freeze: 'freeze',
} as const;
/** 由 CardStatusInflictId 常數取得可用值。 */
export type CardStatusInflictId = (typeof CardStatusInflictId)[keyof typeof CardStatusInflictId];

/** 擴充卡片命中怪物時附帶異常狀態的觸發詞綴（`chance` 為 0..1 基礎機率）。 */
export interface CardStatusInflictModifier {
  readonly statusId: CardStatusInflictId;
  readonly chance: number;
  readonly expanded?: boolean;
  readonly text?: string;
}

/** 擴充卡片受到怪物攻擊時反制施加異常狀態的觸發詞綴（`chance` 為 0..1 基礎機率；`melee` 表示僅近戰物理攻擊觸發）。 */
export interface CardStatusOnHitTakenModifier {
  readonly statusId: CardStatusInflictId;
  readonly chance: number;
  readonly melee?: boolean;
  readonly expanded?: boolean;
  readonly text?: string;
}

/** 擴充卡片靜態定義（獨立於原作 `CARD_CATALOG`，一律帶 `expanded: true` 與 RO 來源紀錄）。 */
export interface ExpandedCardDefinition extends CardDefinition {
  readonly expanded: true;
  /** RO 官方效果與台版譯名核對來源說明。 */
  readonly source: string;
  readonly attackModifiers?: readonly CardAttackModifier[];
  readonly defenseModifiers?: readonly CardDefenseModifier[];
  readonly statusInflicts?: readonly CardStatusInflictModifier[];
  readonly statusOnHitTaken?: readonly CardStatusOnHitTakenModifier[];
}

/**
 * 依裝備插槽上的卡片編號列表收集擴充卡片的攻擊／防禦修正。
 * - `expanded === false`（非擴充模式）時直接回傳空陣列，確保原作行為不變。
 * - 同一張卡片若重複鑲嵌多張，會依出現次數累加收集。
 */
export function collectExpandedCardModifiers(
  cardIds: readonly (number | null | undefined)[],
  catalog: Readonly<Record<number, ExpandedCardDefinition>>,
  expanded = true,
): {
  readonly attackModifiers: readonly CardAttackModifier[];
  readonly defenseModifiers: readonly CardDefenseModifier[];
} {
  if (!expanded || cardIds.length === 0) {
    return { attackModifiers: [], defenseModifiers: [] };
  }
  const attackModifiers: CardAttackModifier[] = [];
  const defenseModifiers: CardDefenseModifier[] = [];
  for (const id of cardIds) {
    if (id == null) continue;
    const card = catalog[id];
    if (!card || !card.expanded) continue;
    if (card.attackModifiers) {
      for (const mod of card.attackModifiers) {
        attackModifiers.push({ ...mod, expanded: true });
      }
    }
    if (card.defenseModifiers) {
      for (const mod of card.defenseModifiers) {
        defenseModifiers.push({ ...mod, expanded: true });
      }
    }
  }
  return { attackModifiers, defenseModifiers };
}

/**
 * 依裝備插槽上的卡片編號列表收集擴充卡片與原作卡片擴充詞綴的異常狀態施加效果（E3：睡眠／詛咒／沉默）。
 * - `expanded === false` 時直接回傳空陣列。
 * - 同張卡片多插槽鑲嵌會依張數累加收集，各自獨立判定。
 */
export function collectExpandedCardStatusInflictors(
  cardIds: readonly (number | null | undefined)[],
  catalog: Readonly<Record<number, ExpandedCardDefinition>>,
  expanded = true,
  originalOverrides?: Readonly<Record<number, readonly CardStatusInflictModifier[]>>,
): readonly CardStatusInflictModifier[] {
  if (!expanded || cardIds.length === 0) return [];
  const result: CardStatusInflictModifier[] = [];
  for (const id of cardIds) {
    if (id == null) continue;
    const card = catalog[id];
    if (card?.expanded && card.statusInflicts?.length) {
      for (const mod of card.statusInflicts) {
        if (mod.chance > 0) {
          result.push({ ...mod, expanded: true });
        }
      }
    }
    const extra = originalOverrides?.[id];
    if (extra?.length) {
      for (const mod of extra) {
        if (mod.chance > 0) {
          result.push({ ...mod, expanded: true });
        }
      }
    }
  }
  return result;
}

/**
 * 依裝備插槽上的卡片編號列表收集受擊反制施加異常狀態的擴充詞綴（例如卡崙卡片受近戰攻擊 50% 反凍）。
 * - `expanded === false` 時直接回傳空陣列。
 * - 同張卡片多插槽鑲嵌會依張數累加收集，各自獨立判定。
 */
export function collectExpandedCardStatusOnHitTaken(
  cardIds: readonly (number | null | undefined)[],
  catalog: Readonly<Record<number, ExpandedCardDefinition>>,
  expanded = true,
): readonly CardStatusOnHitTakenModifier[] {
  if (!expanded || cardIds.length === 0) return [];
  const result: CardStatusOnHitTakenModifier[] = [];
  for (const id of cardIds) {
    if (id == null) continue;
    const card = catalog[id];
    if (card?.expanded && card.statusOnHitTaken?.length) {
      for (const mod of card.statusOnHitTaken) {
        if (mod.chance > 0) {
          result.push({ ...mod, expanded: true });
        }
      }
    }
  }
  return result;
}

/**
 * 計算攻擊者卡片對指定目標（種族、屬性、體型）的總傷害倍率。
 *
 * 規則（rAthena `battle_calc_cardfix`）：
 * - 同類（race / element / size）增傷比例相加；
 * - 不同類乘區相乘：`(1 + raceSum) × (1 + elementSum) × (1 + sizeSum)`；
 * - 各乘區下限夾為 `0`；
 * - 無符合條件的卡片或 `expanded === false`（排除 `expanded !== false` 的擴充修正）時回傳 `1`。
 */
export function computeCardAttackMultiplier(
  modifiers: readonly CardAttackModifier[],
  target: CardTargetProfile | undefined,
  expanded = true,
): number {
  if (!target || modifiers.length === 0) return 1;

  let raceSum = 0;
  let elementSum = 0;
  let sizeSum = 0;

  for (const mod of modifiers) {
    if (!expanded && mod.expanded !== false) continue;
    if (mod.kind === 'race' && target.race === mod.target) {
      raceSum += mod.value;
    } else if (mod.kind === 'element' && target.element === mod.target) {
      elementSum += mod.value;
    } else if (mod.kind === 'size' && target.size === mod.target) {
      sizeSum += mod.value;
    }
  }

  const raceMult = Math.max(0, 1 + raceSum);
  const elementMult = Math.max(0, 1 + elementSum);
  const sizeMult = Math.max(0, 1 + sizeSum);
  return raceMult * elementMult * sizeMult;
}

/**
 * 計算防禦者卡片面對指定攻擊屬性（及可選之攻擊者種族／體型）時的承受傷害倍率。
 *
 * 規則（RO 屬性／種族／體型抗性乘區，rAthena `battle_calc_cardfix`）：
 * - 同類抗性相加：`elementResistSum`、`raceResistSum`、`sizeResistSum`；
 * - 不同類乘區相乘：`max(0, 1 - elementResistSum) × max(0, 1 - raceResistSum) × max(0, 1 - sizeResistSum)`；
 * - 正值代表減傷（如 `+0.30` → `0.70×`），負值代表易傷（如 `-0.50` → `1.50×`）；
 * - 無符合條件的卡片或 `expanded === false` 時回傳 `1`。
 */
export function computeCardDefenseMultiplier(
  modifiers: readonly CardDefenseModifier[],
  incoming: CardTargetElement | CardTargetProfile | undefined,
  expanded = true,
): number {
  if (!incoming || modifiers.length === 0) return 1;

  const profile: CardTargetProfile =
    typeof incoming === 'string' ? { element: incoming } : incoming;

  let elementResistSum = 0;
  let raceResistSum = 0;
  let sizeResistSum = 0;

  for (const mod of modifiers) {
    if (!expanded && mod.expanded !== false) continue;
    if (mod.kind === 'elementResist' && profile.element === mod.target) {
      elementResistSum += mod.value;
    } else if (mod.kind === 'raceResist' && profile.race === mod.target) {
      raceResistSum += mod.value;
    } else if (mod.kind === 'sizeResist' && profile.size === mod.target) {
      sizeResistSum += mod.value;
    }
  }

  const elementMult = Math.max(0, 1 - elementResistSum);
  const raceMult = Math.max(0, 1 - raceResistSum);
  const sizeMult = Math.max(0, 1 - sizeResistSum);
  return elementMult * raceMult * sizeMult;
}

/**
 * 計算防禦者卡片的等效減傷比例（`1 - computeCardDefenseMultiplier(...)`）。
 * - 無減傷時回傳 `0`；
 * - 30% 抗性回傳 `0.3`；
 * - 負抗性（易傷 +50%）回傳 `-0.5`。
 */
export function computeCardDefenseReduction(
  modifiers: readonly CardDefenseModifier[],
  incoming: CardTargetElement | CardTargetProfile | undefined,
  expanded = true,
): number {
  return 1 - computeCardDefenseMultiplier(modifiers, incoming, expanded);
}
