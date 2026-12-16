import { isCharacterRosterV1 } from '../../characters/character.rules';
import { BASE_LIMITS } from '../../equipment/base-progress';
import { getEquipmentById } from '../../equipment/equipment.rules';
import { readForgeState } from '../../equipment/forge.rules';
import { PRESETS_STORAGE_KEY } from '../../equipment/loadouts/preset.types';
import { getRefineKind } from '../../equipment/refine.rules';
import {
  ACCOUNT_STASH_STORAGE_KEY, isAccountStashV1, isGearInstance,
  type AccountStashV1,
  type GearInstance,
} from '../../inventory/account-stash';
import { LEGACY_STARTER_ITEM_IDS } from '../../inventory/inventory-options.catalog';
import { formatJewelKey, parseJewelKey } from '../../jewels/jewel.rules';
import { RUNE_TALENTS, runePrerequisite } from '../../talents/rune-talents';
import { talentCost } from '../../talents/talent.rules';
import { TALENT_CATALOG } from '../../talents/talents.catalog';
import type { StandaloneSave } from '../save-standalone';
import { isSaveRecord, SAVE_CHARACTERS_KEY } from '../save-v1';

const shardMap: Readonly<Record<string, string>> = {
  str: 'str', agi: 'agi', int: 'int', dex: 'dex', vit: 'vit', luk: 'luk',
  crit: 'critDmg', critDmg: 'critDmg', area: 'cd', cd: 'cd', hp: 'vit', regen: 'vit', dr: 'damageReduction',
};

/** 預覽與入帳共用對照。未知鍵與非標準品質都阻止整批轉換。 */
function shardOf(key: unknown) {
  const jewel = typeof key === 'string' && parseJewelKey(key);
  if (!jewel || formatJewelKey(jewel) !== key) throw new Error('缺少寶石對照。');
  const stat = jewel.color === 'r' ? 'str' : jewel.color === 'y' ? 'dex' : shardMap[jewel.what];
  if (!stat) throw new Error('缺少碎片對照。');
  return { stat, count: jewel.quality + 1 };
}

/** 不能用截斷或取上限處理舊玩家的資產。任何溢位都取消整批預覽。 */
function credit(stock: Record<string, number>, key: string, amount: number): void {
  const total = (Object.hasOwn(stock, key) ? stock[key]! : 0) + amount;
  if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(total)) throw new Error('庫存數量無效。');
  if (amount) Object.defineProperty(stock, key, { value: total, writable: true, configurable: true, enumerable: true });
}

/** 保留新制相容的解鎖。預設可能屬於前職，實際套用時才檢查職業、預算與穿戴資格。 */
function migrateAllocations(saved: unknown) {
  if (!isSaveRecord(saved)) throw new Error('天賦配點格式錯誤。');
  const talents: Record<string, number> = {};
  let refunded = 0;
  for (const [id, paid] of Object.entries(saved)) {
    if (typeof paid !== 'number' || !Number.isSafeInteger(paid) || paid < 0) throw new Error('天賦點數無效。');
    const cost = Object.hasOwn(TALENT_CATALOG, id) ? talentCost(TALENT_CATALOG[id]!) : 0;
    const kept = paid >= cost ? cost : 0;
    if (kept) talents[id] = kept;
    refunded += paid - kept;
    if (!Number.isSafeInteger(refunded)) throw new Error('天賦點數溢位。');
  }
  // 先檢查一般節點，避免預設欄位順序影響符文前置判定。
  for (const rune of RUNE_TALENTS) {
    if (saved[rune.id] === rune.cost && runePrerequisite(rune, talents)) {
      talents[rune.id] = rune.cost;
      refunded -= rune.cost;
    }
  }
  return { talents, refunded };
}

/** 只建立待確認副本。角色與預設只引用 UID，封存中的半途快照不屬於持有物。 */
export function previewMigration(source: StandaloneSave) {
  const data = { ...source.data };
  const characters = data[SAVE_CHARACTERS_KEY];
  const account = data[ACCOUNT_STASH_STORAGE_KEY] ?? {};
  if (!isCharacterRosterV1(characters) || !isAccountStashV1(account)) throw new Error('角色或倉庫無效。');
  if (account.expeditionVersion === 2) return;
  const cards = { ...account.cards };
  const affixShards = { ...account.affixShards };
  const baseStones = { ...account.baseStones };
  const gains: Record<string, number> = {};
  const owned = new Map<string, GearInstance>();
  const stats = { gear: 0, loose: 0, socketed: 0, dust: 0, stones: 0, cards: 0, talents: 0, presets: 0,
    snapshots: Object.keys(data).filter(key => key.startsWith('ro-survivors.run.v1.')).length };

  for (const [key, quantity] of Object.entries(account.jewels ?? {})) {
    if (!quantity) continue;
    const { stat, count } = shardOf(key);
    credit(gains, stat, count * quantity);
    stats.loose += quantity;
  }
  stats.dust = Math.floor((account.dust ?? 0) / 100) * 100;
  credit(gains, 'luk', stats.dust / 100);

  /** 共享倉庫優先。同 UID 的角色副本必須吻合，避免誤刪不同物品。 */
  function collect(item: GearInstance, legacy = false): void {
    if (!item.uid || !isGearInstance(item)) throw new Error('裝備資料無效。');
    const existing = owned.get(item.uid);
    if (existing) {
      if (legacy && JSON.stringify(existing) === JSON.stringify(item)) return;
      throw new Error('裝備 UID 衝突。');
    }
    owned.set(item.uid, item);
  }
  for (const item of account.inventory ?? []) collect(item);
  const starters: ReadonlySet<number> = new Set(LEGACY_STARTER_ITEM_IDS);
  for (const character of characters) {
    for (const item of character.inventory ?? []) {
      const starter = !owned.has(item.uid) && starters.has(item.itemId);
      collect(starter ? { ...item, owner: character.id } : item, true);
    }
    if (account.cards === undefined) {
      for (const [id, count] of Object.entries(character.cards ?? {})) credit(cards, id, count);
    }
  }
  const inventory = [...owned.values()].map((item): GearInstance => {
    const { jewels, forge, refinement, qualityUpgrade, ...gear } = item;
    for (const key of jewels ?? []) {
      if (key === null) continue;
      const { stat, count } = shardOf(key);
      credit(gains, stat, count);
      stats.socketed++;
    }
    if (item.baseProgress) return { ...item, jewels: undefined };
    const state = readForgeState(item);
    if ((forge && !state) || state?.pending || state?.reroll || qualityUpgrade?.craft?.pending) {
      throw new Error('請先完成待選鑄造。');
    }
    const refine = gear.refine ?? 0;
    if (!Number.isSafeInteger(refine) || refine < 0 || refine > 15) throw new Error('無效的精煉等級。');
    const tier = (gear.tier ?? 1) >= 3 || refine > 9 ? 3 : (gear.tier ?? 1) >= 2 || refine > 7 ? 2 : 1;
    const limits = BASE_LIMITS[tier];
    stats.stones += Math.max(0, refine - 10);
    stats.gear++;
    const kind = getRefineKind(getEquipmentById(gear.itemId));
    const keptCards = gear.cards.filter((id): id is number => id !== null);
    for (const card of keptCards.slice(limits.cards)) {
      credit(cards, String(card), 1);
      stats.cards++;
    }
    return {
      ...gear, tier, refine: Math.min(10, refine),
      baseProgress: { tier, fp: limits.fp, ...(tier > 1 && { branch: kind === 'weapon' ? 'power' : 'defense' }) },
      cards: Array.from({ length: limits.cards }, (_, index) => keptCards[index] ?? null),
    };
  });
  // 缺少版本欄也可能是已使用新基底的帳號。配點與方案本身不能當成舊制資產。
  if (!stats.gear && !stats.loose && !stats.socketed && !stats.dust) return;
  for (const [key, count] of Object.entries(gains)) credit(affixShards, key, count);
  credit(baseStones, '3', stats.stones);
  const next: AccountStashV1 = {
    ...account, expeditionVersion: 2, inventory, affixShards, baseStones, cards,
    dust: (account.dust ?? 0) - stats.dust, jewels: {},
  };
  if (!isAccountStashV1(next)) throw new Error('轉換結果無效。');
  data[ACCOUNT_STASH_STORAGE_KEY] = next;
  data[SAVE_CHARACTERS_KEY] = characters.map(({ inventory: _inventory, cards: _cards, ...hero }) => {
    const { talents, refunded } = migrateAllocations(hero.talents ?? {});
    stats.talents += refunded;
    return { ...hero, talents, runeWordChoice: { uid: null } };
  });
  const presets = data[PRESETS_STORAGE_KEY];
  if (presets !== undefined && !isSaveRecord(presets)) throw new Error('配裝預設格式錯誤。');
  if (isSaveRecord(presets)) {
    data[PRESETS_STORAGE_KEY] = Object.fromEntries(Object.entries(presets).map(([id, slots]) => {
      if (!Array.isArray(slots)) throw new Error('無效的配裝預設。');
      return [id, slots.map(slot => {
        if (!slot) return slot;
        if (!isSaveRecord(slot) || !isSaveRecord(slot['data'])) throw new Error('無效的預設資料。');
        const { talents, refunded } = migrateAllocations(slot['data']['t'] ?? {});
        if (!refunded) return slot;
        stats.presets++;
        return { ...slot, data: { ...slot['data'], t: talents } };
      })];
    }));
  }
  return { stats, gains, save: { ...source, data } };
}
