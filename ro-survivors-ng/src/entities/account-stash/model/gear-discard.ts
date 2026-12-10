/**
 * 裝備丟棄規則（使用者 2026-12-08：「裝備要有丟棄功能，比如新手給的棉襯衫，他又不能販賣。」）。
 *
 * 原作在角色視窗的物品詳情有「Tirar（丟棄）」按鈕，規則與這裡一致：
 * - 穿戴中的裝備不能丟（原作是別人穿戴時隱藏按鈕，新版連自己穿戴也停用並說明原因）。
 * - 受保護（`safe`）的裝備不能丟，要先解除保護。
 * - 丟棄成功後，鑲嵌的卡片退回卡片冊（原作「Las cartas encajadas vuelven a tu álbum」）；
 *   寶石與符文不會退回，會跟裝備一起消失。
 * - 丟棄不給金幣或材料，也不能復原。
 * 品質稀有（`Raro`，index 2）以上、精煉 +1 以上、或鑲有卡片／寶石／符文的裝備屬於高價值，
 * 介面要用兩段確認。
 */

import type { AccountStash, EquipmentReference, GearInstance } from './account-stash';
import { removeGearSafely, restoreGearCards } from './account-stash';

/** 不能丟棄的原因代碼（介面用語言 key `equipment.discard.reason.<code>` 顯示）。 */
export const GearDiscardBlock = {
  Missing: 'missing',
  Protected: 'protected',
  Equipped: 'equipped',
  EquippedByOther: 'equippedByOther',
  AnotherOwner: 'anotherOwner',
  CardOverflow: 'cardOverflow',
} as const;
/** 不能丟棄的原因。 */
export type GearDiscardBlock = (typeof GearDiscardBlock)[keyof typeof GearDiscardBlock];

/** 稀有度索引 2（`Raro`）以上視為高價值裝備。 */
export const VALUABLE_QUALITY_INDEX = 2;

/** 丟棄前檢查的結果。 */
export interface GearDiscardCheck {
  /** 現在能不能丟。 */
  readonly canDiscard: boolean;
  /** 不能丟的原因（`canDiscard` 為 true 時沒有值）。 */
  readonly reason?: GearDiscardBlock;
  /** 是否為高價值裝備（需要兩段確認）。 */
  readonly valuable: boolean;
  /** 丟棄後會退回卡片冊的卡片。 */
  readonly cards: readonly number[];
  /** 丟棄後會一起消失的寶石／符文數量。 */
  readonly jewels: number;
}

/** 角色穿戴參照（只需要 id 與 equipped）。 */
export interface GearDiscardOwner {
  readonly id: string;
  readonly equipped: Readonly<Record<string, string>>;
}

/** 裝備被哪些角色穿戴（含自己）時回傳穿戴者；沒有人穿戴時回傳 undefined。 */
export function gearWearer(
  uid: string,
  owner: GearDiscardOwner,
  others: readonly EquipmentReference[] = [],
): 'self' | 'other' | undefined {
  if (Object.values(owner.equipped).includes(uid)) return 'self';
  const byOther = others.some((item) => item.id !== owner.id && Object.values(item.equipped).includes(uid));
  return byOther ? 'other' : undefined;
}

/**
 * 檢查一件裝備能不能丟棄，並整理確認視窗要顯示的資訊。
 *
 * 判定順序：找不到 → 受保護 → 自己穿戴中 → 其他角色穿戴中 → 其他角色的專屬裝備 → 卡片會溢出。
 * 高價值判定只看品質、精煉與鑲嵌內容，與能不能丟無關。
 */
export function checkGearDiscard(
  stash: AccountStash,
  uid: string,
  owner: GearDiscardOwner,
  others: readonly EquipmentReference[] = [],
): GearDiscardCheck {
  const gear = stash.inventory.find((item) => item.uid === uid);
  if (!gear) return { canDiscard: false, reason: GearDiscardBlock.Missing, valuable: false, cards: [], jewels: 0 };

  const cards = gear.cards.filter((id): id is number => typeof id === 'number' && id > 0);
  const jewels = gear.jewels?.length ?? 0;
  const valuable =
    (gear.quality ?? 0) >= VALUABLE_QUALITY_INDEX || (gear.refine ?? 0) >= 1 || cards.length > 0 || jewels > 0;

  const wearer = gearWearer(uid, owner, others);
  let reason: GearDiscardBlock | undefined = gear.safe
    ? GearDiscardBlock.Protected
    : wearer === 'self'
      ? GearDiscardBlock.Equipped
      : wearer === 'other'
        ? GearDiscardBlock.EquippedByOther
        : gear.owner && gear.owner !== owner.id
          ? GearDiscardBlock.AnotherOwner
          : undefined;
  if (!reason && !restoreGearCards(stash.cards, gear.cards)) reason = GearDiscardBlock.CardOverflow;

  return { canDiscard: !reason, ...(reason ? { reason } : {}), valuable, cards, jewels };
}

/** 丟棄結果：成功時回傳新的倉庫與角色（角色只可能在失敗時原樣回傳）。 */
export type GearDiscardResult =
  | { readonly ok: true; readonly stash: AccountStash; readonly character: GearDiscardOwner }
  | { readonly ok: false; readonly reason: GearDiscardBlock };

/**
 * 丟棄一件裝備：卡片退回卡片冊、裝備從倉庫移除，不給金幣或材料。
 * 呼叫端要先以 `checkGearDiscard()` 顯示確認視窗；這裡再擋一次穿戴與保護狀態。
 */
export function discardGear(
  stash: AccountStash,
  uid: string,
  character: GearDiscardOwner,
  others: readonly EquipmentReference[] = [],
): GearDiscardResult {
  const check = checkGearDiscard(stash, uid, character, others);
  if (!check.canDiscard) return { ok: false, reason: check.reason ?? GearDiscardBlock.Missing };

  const refs: EquipmentReference[] = [
    { id: character.id, equipped: character.equipped },
    ...others.filter((item) => item.id !== character.id),
  ];
  const removal = removeGearSafely(stash, uid, character.id, refs);
  if (!removal.ok) {
    const reason = removal.reason === 'card-overflow'
      ? GearDiscardBlock.CardOverflow
      : removal.reason === 'protected'
        ? GearDiscardBlock.Protected
        : removal.reason === 'equipped-by-other'
          ? GearDiscardBlock.EquippedByOther
          : removal.reason === 'another-owner'
            ? GearDiscardBlock.AnotherOwner
            : GearDiscardBlock.Missing;
    return { ok: false, reason };
  }

  const equipped = removal.equipment.find((item) => item.id === character.id)?.equipped ?? character.equipped;
  return { ok: true, stash: removal.stash, character: { id: character.id, equipped } };
}

/** 裝備是否為不能販賣的新手裝備（例如棉襯衫）：這類裝備仍然可以丟棄。 */
export function isDiscardableStarter(gear: GearInstance, isStarter: boolean): boolean {
  return isStarter && !gear.safe;
}
