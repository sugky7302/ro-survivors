import { isImprint } from '../equipment/imprint';
import { isBaseProgress } from '../equipment/base-progress';
import { isTieredForgeCraft } from '../equipment/tiered-forge-craft.rules';
import { lockForgeRefineQuality, normalizeLegacyRelic } from '../equipment/forge.rules';
import { repairDuplicateAffixes, repairZeroGearAffixes } from '../equipment/gear-affix-repair.rules';
import type { GearQualityUpgrade, RefinementState } from '../equipment/equipment.types';
import { LEGACY_STARTER_ITEM_IDS } from './inventory-options.catalog';
import { zenyToKafra } from './zeny-to-kafra';

export const ACCOUNT_STASH_STORAGE_KEY = 'ro-survivors.account.v1';

/** 倉庫中的裝備實例。保存原作欄位與單機精煉擴充。 */
export interface GearInstance {
  /** 新制掉落和新發放的裝備記錄基底，舊裝備由遷移流程處理。 */
  readonly baseProgress?: import('../equipment/base-progress').BaseProgress;
  /** 由合格首領掉落時寫入，不從裝備品質推算。 */
  readonly mvpOrigin?: 'exalted' | 'fixed';
  readonly uid: string;
  readonly itemId: number;
  readonly cards: readonly (number | null)[];
  readonly affixes?: readonly unknown[];
  readonly jewels?: readonly unknown[];
  readonly owner?: string;
  readonly safe?: boolean;
  readonly refine?: number;
  readonly quality?: number;
  readonly tier?: number;
  readonly ilvl?: number;
  /** 保存部位詞綴版本。缺少欄位時沿用舊裝備效果。 */
  readonly affixPoolRules?: 1 | 2;
  /** 裝備效果 ID（傳說的小幅效果、遺物的改變玩法效果）；舊裝備沒有此欄位。 */
  readonly gearEffects?: readonly string[];
  /** 保留已扣費的升階候選與保底。由裝備入口解讀和驗證。 */
  readonly forge?: unknown;
  /** 拆分後一般裝備的精煉保底與舊詞綴倍率。 */
  readonly refinement?: RefinementState;
  /** 保存升階後的詞綴版型與舊孔位品質。 */
  readonly qualityUpgrade?: GearQualityUpgrade;
  readonly isNew?: boolean;
  readonly unid?: boolean;
  readonly [key: string]: unknown;
}

/** 一次性遷移通知。點數是實際加入帳號的金額。 */
export interface LegacyZenyNotice {
  readonly zeny: number;
  readonly kafra: number;
}

/** v1 帳號倉庫。Zeny 欄位只在讀取舊存檔時使用。 */
export interface AccountStashV1 {
  /** 新建倉庫或已確認轉換的倉庫。已轉換的碎片不得重複入帳。 */
  readonly expeditionVersion?: 2;
  /** 每枚印記以來源裝備與詞綴位置識別，只能使用一次。 */
  readonly imprints?: readonly import('../equipment/imprint').Imprint[];
  /** 按詞綴識別碼保存碎片，指定技能使用 skillLevel.技能識別碼。 */
  readonly affixShards?: Readonly<Record<string, number>>;
  /** 依目標基底階級保存升階石。 */
  readonly baseStones?: Readonly<Partial<Record<2 | 3, number>>>;
  readonly inventory?: readonly GearInstance[];
  readonly cards?: Readonly<Record<number, number>>;
  readonly materials?: Readonly<Record<number, number>>;
  readonly jewels?: Readonly<Record<string, number>>;
  readonly kafra?: number;
  readonly zeny?: number;
  /** 尚未在遊戲入口顯示的餘額轉換結果。 */
  readonly legacyZenyNotice?: LegacyZenyNotice;
  readonly dust?: number;
  /** 用於裝備升階的鑄造粉塵。完整單機存檔保存此欄位。 */
  readonly forgeDust?: number;
  /** 最近一次領取每週 T3 首通粉塵的週索引。 */
  readonly forgeDustWeek?: number;
  readonly unlocks?: readonly string[];
  /** 已發放獎勵的局識別碼，供重送同一局時防止重複發獎。 */
  readonly settledRunIds?: readonly string[];
  readonly prizeEnd?: number;
}

/** 表示已補齊預設值的帳號庫存，供遊戲規則讀取與產生變更。 */
export interface AccountStash extends AccountStashV1 {
  readonly inventory: readonly GearInstance[];
  readonly cards: Readonly<Record<number, number>>;
  readonly materials: Readonly<Record<number, number>>;
  readonly kafra: number;
  readonly unlocks: readonly string[];
}

/** 排除空值和陣列，讓存檔欄位可依鍵名驗證。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 限定為可精確儲存的非負整數，防止庫存數量溢位。 */
function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

/** 驗證倉庫裝備的識別碼、插槽與可選版本欄位，允許舊存檔省略新版資料。 */
export function isGearInstance(value: unknown): value is GearInstance {
  return isRecord(value) && (value['baseProgress'] === undefined || isBaseProgress(value['baseProgress'])) &&
    (value['mvpOrigin'] === undefined || value['mvpOrigin'] === 'fixed' || value['mvpOrigin'] === 'exalted') &&
    typeof value['uid'] === 'string' && isCount(value['itemId']) &&
    Array.isArray(value['cards']) && value['cards'].every((card) => card === null || isCount(card)) &&
    (value['affixPoolRules'] === undefined || value['affixPoolRules'] === 1 || value['affixPoolRules'] === 2) &&
    (value['refinement'] === undefined || (isRecord(value['refinement']) &&
      value['refinement']['version'] === 1 && isCount(value['refinement']['legacyAffixLevel']) &&
      isCount(value['refinement']['failures']) && value['refinement']['failures'] <= 7)) &&
    (value['qualityUpgrade'] === undefined || (isRecord(value['qualityUpgrade']) &&
      value['qualityUpgrade']['version'] === 1 && isCount(value['qualityUpgrade']['fixedCount']) &&
      (value['qualityUpgrade']['craft'] === undefined || isTieredForgeCraft(value['qualityUpgrade']['craft'])) &&
      isCount(value['qualityUpgrade']['randomCount']) && Number.isInteger(value['qualityUpgrade']['socketQuality']) &&
      (value['qualityUpgrade']['replacedInnate'] === undefined || (Array.isArray(value['qualityUpgrade']['replacedInnate']) &&
        value['qualityUpgrade']['replacedInnate'].every((stat) => typeof stat === 'string'))))) &&
    (value['affixes'] === undefined || Array.isArray(value['affixes'])) &&
    (value['jewels'] === undefined || Array.isArray(value['jewels'])) &&
    (value['gearEffects'] === undefined || (Array.isArray(value['gearEffects']) &&
      value['gearEffects'].every((id) => typeof id === 'string')));
}

/** 驗證共用倉庫與選用貨幣欄位的存檔形狀。 */
export function isAccountStashV1(value: unknown): value is AccountStashV1 {
  return isRecord(value) && (value['expeditionVersion'] === undefined || value['expeditionVersion'] === 2) &&
    ['cards', 'materials', 'jewels', 'baseStones', 'affixShards'].every((key) => {
    const map = value[key];
    return map === undefined || (isRecord(map) && Object.values(map).every(isCount));
  }) && ['kafra', 'dust', 'forgeDust', 'forgeDustWeek', 'zeny'].every((key) => value[key] === undefined || isCount(value[key])) &&
    (value['imprints'] === undefined || (Array.isArray(value['imprints']) && value['imprints'].every(isImprint) &&
      new Set(value['imprints'].map(mark => mark.id)).size === value['imprints'].length)) &&
    (value['inventory'] === undefined || (Array.isArray(value['inventory']) && value['inventory'].every(isGearInstance))) &&
    (value['unlocks'] === undefined || Array.isArray(value['unlocks'])) &&
    (value['settledRunIds'] === undefined || (Array.isArray(value['settledRunIds']) && value['settledRunIds'].every((id) => typeof id === 'string'))) &&
    (value['legacyZenyNotice'] === undefined || (isRecord(value['legacyZenyNotice']) &&
      isCount(value['legacyZenyNotice']['zeny']) && isCount(value['legacyZenyNotice']['kafra'])));
}

/** 移除舊 Zeny 並累加卡普拉點數。呼叫端必須把結果寫為同一筆倉庫資料。 */
export function convertLegacyAccountZeny(saved: AccountStashV1): AccountStashV1 {
  if (saved.zeny === undefined) return saved;
  const { zeny, ...account } = saved;
  if (zeny === 0) return account;
  const balance = account.kafra ?? 0;
  const kafra = Math.min(Number.MAX_SAFE_INTEGER, balance + zenyToKafra(zeny));
  return { ...account, kafra, legacyZenyNotice: { zeny, kafra: kafra - balance } };
}

/** 固定倉庫內的舊精煉品質。重讀時依裝備版本跳過已補發的粉塵。 */
export function migrateForgeRefinements<T extends AccountStashV1>(saved: T): T {
  let changed = false;
  let dust = 0;
  const inventory = saved.inventory?.map((gear) => {
    const migrated = lockForgeRefineQuality(gear);
    if (!migrated) return gear;
    changed = true;
    dust += migrated.dust;
    return migrated.gear;
  });
  if (!changed) return saved;
  return {
    ...saved,
    inventory,
    ...(dust > 0 && { forgeDust: Math.min(Number.MAX_SAFE_INTEGER, (saved.forgeDust ?? 0) + dust) }),
  };
}

/** 舊版裝備符文孔與符文庫存的欄位。符文已改為局內卡片，讀檔時一律丟棄。 */
const LEGACY_RUNE_STASH_KEYS = ['runes', 'runeFragments', 'runeCatalog', 'runeRewardedRuns'] as const;

/** 登記已結算的局識別碼，重送同一局時不會重複發獎。 */
export function recordSettledRun<T extends AccountStashV1>(stash: T, id: string): T {
  return stash.settledRunIds?.includes(id) ? stash : { ...stash, settledRunIds: [...(stash.settledRunIds ?? []), id] };
}

/** 丟棄舊版裝備上的符文孔位，其餘欄位維持原樣。 */
function stripGearRunes(gear: GearInstance): GearInstance {
  if (!Object.hasOwn(gear, 'runes')) return gear;
  const { runes: _runes, ...rest } = gear as GearInstance & { readonly runes?: unknown };
  return rest;
}

/** 丟棄已停用的「+技能等級」詞綴。 */
function stripSkillLevelAffix(gear: GearInstance): GearInstance {
  const affixes = gear.affixes as readonly { readonly stat?: string }[] | undefined;
  if (!affixes?.some(affix => affix?.stat === 'skillLevel')) return gear;
  return { ...gear, affixes: affixes.filter(affix => affix?.stat !== 'skillLevel') as GearInstance['affixes'] };
}

/** 補齊庫存預設值，將舊最高品質轉為遺物並修復零值詞條，並丟棄舊版符文欄位。 */
export function normalizeAccountStash(saved: AccountStashV1 = {}): AccountStash {
  const rest: Record<string, unknown> = { ...saved };
  for (const key of LEGACY_RUNE_STASH_KEYS) delete rest[key];
  // 舊版以符文結算記錄防止重複發獎，改名後沿用同一份識別碼。
  const legacySettled = (saved as { readonly runeRewardedRuns?: readonly string[] }).runeRewardedRuns;
  if (legacySettled?.length) rest['settledRunIds'] = [...new Set([...(saved.settledRunIds ?? []), ...legacySettled])];
  return {
    ...(rest as AccountStashV1),
    inventory: (saved.inventory ?? []).map((gear) => repairDuplicateAffixes(repairZeroGearAffixes(normalizeLegacyRelic(stripSkillLevelAffix(stripGearRunes(gear)))))),
    cards: { ...saved.cards },
    materials: { ...saved.materials },
    kafra: saved.kafra ?? 0,
    unlocks: [...(saved.unlocks ?? [])],
  };
}

/** 表示舊角色存檔中可併入共用倉庫的裝備與卡片。 */
export interface LegacyStashOwner {
  readonly id: string;
  readonly inventory?: readonly GearInstance[];
  readonly cards?: Readonly<Record<number, number>>;
}

const starterIds: ReadonlySet<number> = new Set(LEGACY_STARTER_ITEM_IDS);

/** 合併角色庫存並記錄新手裝歸屬。略過無效或合計溢位的卡片數量。 */
export function migrateLegacyStash(characters: readonly LegacyStashOwner[]): AccountStash {
  const inventory: GearInstance[] = [];
  const cards: Record<number, number> = {};
  for (const character of characters) {
    for (const gear of character.inventory ?? []) {
      inventory.push(starterIds.has(gear.itemId) ? { ...gear, owner: character.id } : gear);
    }
    for (const [id, count] of Object.entries(character.cards ?? {})) {
      const numericId = Number(id);
      const next = (cards[numericId] ?? 0) + count;
      if (isCount(numericId) && isCount(count) && isCount(next)) cards[numericId] = next;
    }
  }
  return normalizeAccountStash({ inventory, cards });
}

/** 依實例識別碼更新保護狀態。找不到裝備或狀態相同時沿用原倉庫。 */
export function setItemProtection(stash: AccountStash, uid: string, safe: boolean): AccountStash {
  if (!stash.inventory.some((gear) => gear.uid === uid && Boolean(gear.safe) !== safe)) return stash;
  return {
    ...stash,
    inventory: stash.inventory.map((gear) => gear.uid === uid ? { ...gear, safe } : gear),
  };
}

/** 表示角色各欄位正在使用的裝備實例，供移除裝備時檢查和解除引用。 */
export interface EquipmentReference {
  readonly id: string;
  readonly equipped: Readonly<Record<string, string>>;
}

/** 移除歸屬於指定角色的裝備，保留帳號共用裝備。 */
export function removeCharacterGear(stash: AccountStash, characterId: string): AccountStash {
  return { ...stash, inventory: stash.inventory.filter(({ owner }) => owner !== characterId) };
}

/** 移除成功時同時提供新倉庫和穿戴狀態，失敗時只回傳阻擋原因。 */
export type GearRemovalResult =
  | { readonly ok: true; readonly stash: AccountStash; readonly equipment: readonly EquipmentReference[] }
  | { readonly ok: false; readonly reason: 'missing' | 'protected' | 'another-owner' | 'equipped-by-other' | 'card-overflow' };

/** 計算裝備上的卡片退回卡片冊後的數量。任何一疊超過可儲存上限時回傳 undefined。 */
export function restoreGearCards(cards: AccountStash['cards'], sockets: GearInstance['cards']): AccountStash['cards'] | undefined {
  if (!sockets.some(Boolean)) return cards;
  const restored = { ...cards };
  for (const id of sockets) {
    if (!id) continue;
    const count = (restored[id] ?? 0) + 1;
    if (!isCount(count)) return undefined;
    restored[id] = count;
  }
  return restored;
}

/** 移除裝備並退回卡片。若卡片冊無法容納，保留原倉庫與穿戴狀態。 */
export function removeGearSafely(
  stash: AccountStash,
  uid: string,
  characterId: string,
  equipment: readonly EquipmentReference[],
): GearRemovalResult {
  const gear = stash.inventory.find((item) => item.uid === uid);
  if (!gear) return { ok: false, reason: 'missing' };
  if (gear.safe) return { ok: false, reason: 'protected' };
  if (gear.owner && gear.owner !== characterId) return { ok: false, reason: 'another-owner' };
  if (equipment.some((item) => item.id !== characterId && Object.values(item.equipped).includes(uid))) {
    return { ok: false, reason: 'equipped-by-other' };
  }
  const cards = restoreGearCards(stash.cards, gear.cards);
  if (!cards) return { ok: false, reason: 'card-overflow' };
  return {
    ok: true,
    stash: { ...stash, cards, inventory: stash.inventory.filter((item) => item.uid !== uid) },
    equipment: equipment.map((item) => ({
      ...item,
      equipped: Object.fromEntries(Object.entries(item.equipped).filter(([, equipped]) => equipped !== uid)),
    })),
  };
}
