import { canCardFitGearSlot, getCardById, getExpandedCardById } from '../../cards/card.rules';
import type { Character } from '../../characters/character.types';
import { getEquipmentById } from '../equipment.rules';
import {
  FORGE_SOCKET_REMOVAL_COST, ForgeSocketKind, quoteForgeSocket, forgeSocketContents,
  forgeSocketQuality,
} from '../forge-sockets.rules';
import { readForgeState } from '../forge.rules';
import { RUNE_TALENTS } from '../../talents/rune-talents';
import { isRuneId } from '../runes.rules';
import {
  type AccountStash, type EquipmentReference, type GearInstance,
} from '../../inventory/account-stash';
import { zenyToKafra } from '../../inventory/zeny-to-kafra';
import type { JobId } from '../../jobs/job.constants';

/** 舊資料僅保留供遷移，所有裝備都沒有可操作的寶石孔。 */
export function jewelSocketCount(_gear: GearInstance): number { return 0; }

/** 停用舊版寶石鑲嵌入口。 */
export function isJewelSocketableGear(_gear: GearInstance): boolean { return false; }

/** 拒絕舊版操作並完整保留倉庫。 */
export function socketOrRemoveJewelOnGear(
  stash: AccountStash,
  _uid: string,
  _holeIndex: number,
  _jewelKey: string | null,
): { readonly ok: boolean; readonly stash: AccountStash; readonly destroyedOldKey: string | null } {
  return { ok: false, stash, destroyedOldKey: null };
}

/** 檢查裝備的開孔與持有狀態，供角色視窗決定是否提供鑲嵌。 */
export function canManageGearSockets(
  gear: GearInstance, characterId: string, others: readonly EquipmentReference[] = [],
): boolean {
  return (!!gear.baseProgress || gear.forge !== undefined) && canManageForgeSockets(gear, characterId, others) &&
    [ForgeSocketKind.Card, ForgeSocketKind.Rune].some((kind) => forgeSocketContents(gear, kind).length > 0);
}

/** 鑲嵌與拆卸都使用同一個孔位識別。序號從零開始。 */
export interface ForgeSocketAddress {
  readonly kind: ForgeSocketKind;
  readonly index: number;
}

/** 確認拆卸時也核對玩家原先看到的鑲嵌物。 */
export interface ForgeSocketRemoval extends ForgeSocketAddress {
  readonly value: number | string;
}

/** 檢查新制裝備是否已鑑定、完成選詞且目前角色有權調整。 */
export function canManageForgeSockets(
  gear: GearInstance, characterId: string, others: readonly EquipmentReference[] = [],
): boolean {
  return forgeSocketQuality(gear) !== undefined && (!gear.owner || gear.owner === characterId) &&
    !others.some(({ id, equipped }) => id !== characterId && Object.values(equipped).includes(gear.uid));
}

/** 檢查孔位與卡片部位或符文種類。此階段可保存既有符文孔序。 */
export function canInsertForgeSocket(
  gear: GearInstance, address: ForgeSocketAddress, value: number | string, _job: JobId,
): boolean {
  const slot = getEquipmentById(gear.itemId)?.slot;
  if (!slot || forgeSocketQuality(gear) === undefined ||
      forgeSocketContents(gear, address.kind)[address.index] !== null) return false;
  if (address.kind === ForgeSocketKind.Card && typeof value === 'number') {
    const card = getCardById(value) ?? getExpandedCardById(value);
    return !!card && canCardFitGearSlot(card, slot);
  }
  if (address.kind === ForgeSocketKind.Rune) {
    const limit = quoteForgeSocket(gear, ForgeSocketKind.Rune)?.limit ?? 0;
    return address.index < limit && (gear.baseProgress
      ? RUNE_TALENTS.some(node => node.rune === value) : isRuneId(value));
  }
  return false;
}

/** 以同一個庫存結果消耗一件鑲嵌物並填入空孔。 */
export function insertForgeSocket(
  stash: AccountStash, gear: GearInstance, address: ForgeSocketAddress,
  value: number | string, character: Pick<Character, 'id' | 'job' | 'promotion'>,
  others: readonly EquipmentReference[] = [],
): AccountStash | undefined {
  if (!stash.inventory.includes(gear) || !canManageForgeSockets(gear, character.id, others) ||
      !canInsertForgeSocket(gear, address, value, character.promotion ?? character.job)) return undefined;
  if (address.kind === ForgeSocketKind.Rune && typeof value === 'string') {
    const runes = { ...stash.runes };
    const count = runes[value] ?? 0;
    if (count <= 0) return undefined;
    if (count === 1) delete runes[value];
    else runes[value] = count - 1;
    const slots = [...(gear.runes ?? [])];
    slots[address.index] = value;
    return { ...stash, runes, inventory: stash.inventory.map((entry) => entry === gear ? { ...gear, runes: slots } : entry) };
  }
  const cards = { ...stash.cards };
  const nextCards = [...gear.cards];
  if (address.kind === ForgeSocketKind.Card && typeof value === 'number') {
    const count = cards[value] ?? 0;
    if (count <= 0) return undefined;
    if (count === 1) delete cards[value];
    else cards[value] = count - 1;
    nextCards[address.index] = value;
  }
  const next = { ...gear, cards: nextCards };
  return { ...stash, cards, inventory: stash.inventory.map((entry) => entry === gear ? next : entry) };
}

/** 加總已選孔位的退回庫存費用。 */
export function forgeSocketRemovalCost(selection: readonly ForgeSocketAddress[]): number {
  return zenyToKafra(selection.reduce((cost, entry) => cost + FORGE_SOCKET_REMOVAL_COST[entry.kind], 0));
}

/** 驗證整批後一次扣費與退庫。某孔有異動時，整批維持原狀。 */
export function removeForgeSockets(
  stash: AccountStash, gear: GearInstance, selection: readonly ForgeSocketRemoval[],
  characterId: string, others: readonly EquipmentReference[] = [],
): AccountStash | undefined {
  if (!stash.inventory.includes(gear) || !canManageForgeSockets(gear, characterId, others) || selection.length === 0) return undefined;
  const cost = forgeSocketRemovalCost(selection);
  if (stash.kafra < cost || new Set(selection.map(({ kind, index }) => `${kind}:${index}`)).size !== selection.length ||
      selection.some(({ kind, index, value }) => forgeSocketContents(gear, kind)[index] !== value)) return undefined;

  const cards = { ...stash.cards };
  const runes = { ...stash.runes };
  const nextCards = [...gear.cards];
  const nextRunes = [...(gear.runes ?? [])];
  for (const { kind, index, value } of selection) {
    if (kind === ForgeSocketKind.Card && typeof value === 'number') {
      nextCards[index] = null;
      cards[value] = (cards[value] ?? 0) + 1;
    } else if (kind === ForgeSocketKind.Rune && typeof value === 'string') {
      nextRunes[index] = null;
      const count = Object.hasOwn(runes, value) ? runes[value]! : 0;
      Object.defineProperty(runes, value, { value: count + 1, writable: true, enumerable: true, configurable: true });
    }
  }
  const next = { ...gear, cards: nextCards, ...(gear.runes && { runes: nextRunes }) };
  return {
    ...stash, cards, ...(selection.some(({ kind }) => kind === ForgeSocketKind.Rune) && { runes }),
    kafra: stash.kafra - cost, inventory: stash.inventory.map((entry) => entry === gear ? next : entry),
  };
}
