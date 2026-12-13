/**
 * 寶石純規則函式：鍵值解析、開孔數量、欄位相容性、數值與分數計算、分解、打造與插拔。
 * 職業參數使用共用識別碼，裝備欄位由呼叫端提供。
 */

import type { JobId } from '../jobs/job.constants';
import {
  JEWEL_BASIC_SKILL_PREFIX,
  JEWEL_BREAK_DUST,
  JEWEL_COLOR_META,
  JEWEL_CRAFT_DUST_COST,
  JEWEL_CRAFT_KAFRA_COST,
  JEWEL_CRAFT_QUALITY_ODDS,
  JEWEL_DOUBLE_SOCKET_MIN_QUALITY,
  JEWEL_FIXED_STATS,
  JEWEL_FIXED_STAT_TO_PLAYER_STAT,
  JEWEL_MIN_ITEM_TIER,
  JEWEL_SKILL_TABLE,
  JEWEL_VALUE_CURVES,
} from './jewels.catalog';
import {
  type FixedJewelStatKey,
  type JewelBaseJobId,
  type JewelBreakResult,
  JewelColor,
  type JewelCraftResult,
  type JewelQuality,
  type JewelSkillOwner,
  type JewelSocketMutationResult,
  type JewelStockMap,
  type JewelUtilityKind,
  type ParsedJewel,
} from './jewel.types';

const JEWEL_GS_SKILL_DMG_WEIGHT = 60;
const JEWEL_GS_SKILL_UTIL_WEIGHT = 30;

const JEWEL_BASE_WEIGHTS: Readonly<Record<string, number>> = {
  str: 1,
  agi: 1.5,
  vit: 1.5,
  int: 1,
  dex: 1.5,
  luk: 1.5,
  critChance: 150,
  haste: 250,
  areaMult: 100,
  critMult: 50,
  maxHp: 0.25,
  regen: 12,
  damageReduction: 250,
};

const JEWEL_SCALING_OVERRIDES: Readonly<
  Record<'melee' | 'ranged' | 'magic', Readonly<Record<string, number>>>
> = {
  melee: { str: 3, dex: 1.5, critChance: 180 },
  ranged: { dex: 3, str: 1, critChance: 180 },
  magic: { int: 3, dex: 2.5, str: 0.3, critChance: 180 },
};

const JOB_LINEAGE_MAP: Readonly<Record<string, readonly string[]>> = {
  swordsman: ['swordsman'],
  knight: ['swordsman', 'knight'],
  crusader: ['swordsman', 'crusader'],
  mage: ['mage'],
  wizard: ['mage', 'wizard'],
  sage: ['mage', 'sage'],
  archer: ['archer'],
  hunter: ['archer', 'hunter'],
  bard: ['archer', 'bard'],
  acolyte: ['acolyte'],
  priest: ['acolyte', 'priest'],
  monk: ['acolyte', 'monk'],
  thief: ['thief'],
  assassin: ['thief', 'assassin'],
  rogue: ['thief', 'rogue'],
  merchant: ['merchant'],
  blacksmith: ['merchant', 'blacksmith'],
  alchemist: ['merchant', 'alchemist'],
  taekwon: ['taekwon'],
  star_gladiator: ['taekwon', 'star_gladiator'],
  soul_linker: ['taekwon', 'soul_linker'],
  ninja: ['ninja'],
  gunslinger: ['gunslinger'],
};

const JOB_SCALING_MAP: Readonly<Record<string, 'melee' | 'ranged' | 'magic'>> = {
  swordsman: 'melee',
  mage: 'magic',
  archer: 'ranged',
  acolyte: 'magic',
  thief: 'melee',
  merchant: 'melee',
  taekwon: 'melee',
  ninja: 'ranged',
  gunslinger: 'ranged',
  knight: 'melee',
  crusader: 'melee',
  wizard: 'magic',
  sage: 'magic',
  hunter: 'ranged',
  bard: 'ranged',
  priest: 'magic',
  monk: 'melee',
  assassin: 'melee',
  rogue: 'melee',
  blacksmith: 'melee',
  alchemist: 'melee',
  star_gladiator: 'melee',
  soul_linker: 'magic',
};

/** 產生某基礎職業的普攻寶石 what 鍵值（對應 bundle p_） */
export function makeBasicJewelWhat(job: JewelBaseJobId): string {
  return `${JEWEL_BASIC_SKILL_PREFIX}-${job}`;
}

/** 解析紅／黃寶石 what 所屬的職業與技能（對應 bundle Vu） */
export function resolveJewelSkillOwner(what: string): JewelSkillOwner | null {
  const prefix = `${JEWEL_BASIC_SKILL_PREFIX}-`;
  if (what.startsWith(prefix)) {
    const job = what.slice(prefix.length) as JewelBaseJobId;
    return job in JEWEL_SKILL_TABLE ? { job, skill: JEWEL_BASIC_SKILL_PREFIX } : null;
  }
  if (what === JEWEL_BASIC_SKILL_PREFIX) return null;
  for (const job of Object.keys(JEWEL_SKILL_TABLE) as JewelBaseJobId[]) {
    if (JEWEL_SKILL_TABLE[job][what]) {
      return { job, skill: what };
    }
  }
  return null;
}

/** 判定是否為普攻紅寶石（全職業通用的基礎攻擊傷害，對應 bundle gw） */
export function isBasicRedJewel(parsed: ParsedJewel): boolean {
  return parsed.color === JewelColor.Ruby && parsed.what.startsWith(`${JEWEL_BASIC_SKILL_PREFIX}-`);
}

/**
 * 解析寶石字串鍵值（對應 bundle na）。
 * 格式：
 * - 綠／橘／藍：`<color>.<stat>.<0..4>`
 * - 紅：`r.<skill>.<0..4>`
 * - 黃：`y.<skill>.<util>.<0..4>`
 */
export function parseJewelKey(key: string): ParsedJewel | null {
  if (typeof key !== 'string' || key.length > 48) return null;
  const parts = key.split('.');
  const color = parts[0] as JewelColor;
  const quality = Number(parts[parts.length - 1]);
  if (!Number.isInteger(quality) || quality < 0 || quality > 4) return null;
  const q = quality as JewelQuality;

  if (color === JewelColor.Emerald || color === JewelColor.Topaz || color === JewelColor.Aquamarine) {
    const stat = parts[1] as FixedJewelStatKey;
    if (parts.length !== 3 || !JEWEL_FIXED_STATS[color].includes(stat)) return null;
    return { color, what: stat, quality: q };
  }

  if (color === JewelColor.Ruby) {
    if (parts.length !== 3) return null;
    const what = parts[1] ?? '';
    const owner = resolveJewelSkillOwner(what);
    if (!owner || !JEWEL_SKILL_TABLE[owner.job][owner.skill]?.dmg) return null;
    return { color: 'r', what, quality: q };
  }

  if (color === JewelColor.Citrine) {
    if (parts.length !== 4) return null;
    const what = parts[1] ?? '';
    const util = parts[2] as JewelUtilityKind;
    const owner = resolveJewelSkillOwner(what);
    if (!owner) return null;
    const spec = JEWEL_SKILL_TABLE[owner.job][owner.skill];
    if (!spec) return null;
    const validUtil = spec.utils.includes(util) || (spec.legacy?.includes(util) ?? false);
    if (!validUtil) return null;
    return { color: 'y', what, util, quality: q };
  }

  return null;
}

/** 將 ParsedJewel 序列化為標準鍵值字串（對應 bundle f_） */
export function formatJewelKey(parsed: ParsedJewel): string {
  return parsed.util
    ? `${parsed.color}.${parsed.what}.${parsed.util}.${parsed.quality}`
    : `${parsed.color}.${parsed.what}.${parsed.quality}`;
}

/** 計算寶石數值（雙手武器時 multiplier 傳入 2，對應 bundle pg） */
export function getJewelValue(parsed: ParsedJewel, multiplier: number = 1): number {
  const curveKey =
    parsed.color === JewelColor.Ruby ? 'dmg' : parsed.color === JewelColor.Citrine ? `u:${parsed.util ?? ''}` : parsed.what;
  const curve = JEWEL_VALUE_CURVES[curveKey];
  return (curve?.[parsed.quality] ?? 0) * multiplier;
}

/** 檢查某顏色寶石是否能鑲嵌在指定裝備欄位（acc1 / acc2 會自動歸一為 acc，對應 bundle tx） */
export function canSocketJewelInSlot(color: JewelColor, gearSlot: string): boolean {
  const allowed = JEWEL_COLOR_META[color].allowedSlots;
  if (allowed === null) return true;
  const normalized = gearSlot === 'acc1' || gearSlot === 'acc2' ? 'acc' : gearSlot;
  return allowed.includes(normalized);
}

/**
 * 計算裝備擁有的寶石孔數（對應 bundle ub）。
 * Tier < 3 -> 0 孔；Tier >= 3 且品質 < 5 -> 1 孔；Tier >= 3 且品質 >= 5（聖物）-> 2 孔。
 */
export function getJewelSocketCount(tier: number = 1, quality: number = 0): number {
  if (tier < JEWEL_MIN_ITEM_TIER) return 0;
  return quality >= JEWEL_DOUBLE_SOCKET_MIN_QUALITY ? 2 : 1;
}

/** 取得技能寶石綁定的基礎職業 ID（普攻紅寶石與固定屬性寶石回傳 null，對應 bundle v_） */
export function getJewelRequiredJob(parsed: ParsedJewel): JewelBaseJobId | null {
  if ((parsed.color === JewelColor.Ruby || parsed.color === JewelColor.Citrine) && !isBasicRedJewel(parsed)) {
    return resolveJewelSkillOwner(parsed.what)?.job ?? null;
  }
  return null;
}

/**
 * 計算單顆寶石的裝備分數（對應 bundle nI）。
 * @param key 寶石鍵值
 * @param jobId 角色職業 ID（支援一轉與二轉職業）
 * @param multiplier 武器倍率（雙手武器為 2，其餘為 1）
 */
export function scoreJewel(key: string, jobId: JobId, multiplier: number = 1): number {
  const parsed = parseJewelKey(key);
  if (!parsed) return 0;
  const value = getJewelValue(parsed, multiplier);

  if (parsed.color !== JewelColor.Ruby && parsed.color !== JewelColor.Citrine) {
    const playerStat = JEWEL_FIXED_STAT_TO_PLAYER_STAT[parsed.what as FixedJewelStatKey];
    if (!playerStat) return 0;
    const scaling = JOB_SCALING_MAP[jobId] ?? 'melee';
    const weight =
      JEWEL_SCALING_OVERRIDES[scaling][playerStat] ?? JEWEL_BASE_WEIGHTS[playerStat] ?? 0;
    return Math.max(0, Math.round(weight * value));
  }

  const owner = resolveJewelSkillOwner(parsed.what);
  const lineage = JOB_LINEAGE_MAP[jobId] ?? [jobId];
  if (!owner || (!lineage.includes(owner.job) && !isBasicRedJewel(parsed))) {
    return 0;
  }
  const weight = parsed.color === JewelColor.Ruby ? JEWEL_GS_SKILL_DMG_WEIGHT : JEWEL_GS_SKILL_UTIL_WEIGHT;
  return Math.max(0, Math.round(value * weight));
}

/** 計算一組寶石孔位的總裝備分數 */
export function scoreJewelSlots(
  slots: readonly (string | null)[] | undefined,
  jobId: JobId,
  multiplier: number = 1,
): number {
  if (!slots || slots.length === 0) return 0;
  let total = 0;
  for (const key of slots) {
    if (key) total += scoreJewel(key, jobId, multiplier);
  }
  return total;
}

/** 取得單顆寶石分解可得的粉塵量 */
export function getJewelBreakDust(key: string): number {
  const parsed = parseJewelKey(key);
  return parsed ? JEWEL_BREAK_DUST[parsed.quality] : 0;
}

/**
 * 批次分解寶石（純函式，回傳獲得粉塵、分解顆數與更新後的寶石庫存）。
 */
export function breakJewels(
  stock: JewelStockMap,
  toBreak: Readonly<Record<string, number>>,
): JewelBreakResult {
  const nextStock: Record<string, number> = { ...stock };
  let dustGained = 0;
  let brokenCount = 0;

  for (const [key, reqCount] of Object.entries(toBreak)) {
    const owned = nextStock[key] ?? 0;
    const count = Math.min(owned, Math.max(0, Math.trunc(reqCount)));
    if (count <= 0) continue;
    const dustEach = getJewelBreakDust(key);
    if (dustEach <= 0) continue;
    dustGained += dustEach * count;
    brokenCount += count;
    const remaining = owned - count;
    if (remaining > 0) {
      nextStock[key] = remaining;
    } else {
      delete nextStock[key];
    }
  }

  return { dustGained, brokenCount, stock: nextStock };
}

/** 列出指定顏色（與可選職業過濾）在打造時可產出的所有無品質前綴候選清單 */
export function listCraftableJewelTemplates(
  color: JewelColor,
  jobFilter?: JewelBaseJobId,
): readonly { readonly what: string; readonly util?: JewelUtilityKind }[] {
  if (color === JewelColor.Emerald || color === JewelColor.Topaz || color === JewelColor.Aquamarine) {
    return JEWEL_FIXED_STATS[color].map((stat) => ({ what: stat }));
  }
  const jobs: JewelBaseJobId[] = jobFilter
    ? [jobFilter]
    : (Object.keys(JEWEL_SKILL_TABLE) as JewelBaseJobId[]);

  const templates: { what: string; util?: JewelUtilityKind }[] = [];
  for (const job of jobs) {
    const skillMap = JEWEL_SKILL_TABLE[job];
    for (const [skill, spec] of Object.entries(skillMap)) {
      const what = skill === JEWEL_BASIC_SKILL_PREFIX ? makeBasicJewelWhat(job) : skill;
      if (color === JewelColor.Ruby) {
        if (spec.dmg) templates.push({ what });
      } else {
        for (const util of spec.utils) {
          templates.push({ what, util });
        }
      }
    }
  }
  return templates;
}

/** 依打造品質權重（A5: 35 / 30 / 20 / 11.5 / 3.5）決定品質 0..4 */
export function rollJewelQuality(rng: () => number = Math.random): JewelQuality {
  const total = JEWEL_CRAFT_QUALITY_ODDS.reduce((sum, w) => sum + w, 0);
  let roll = rng() * total;
  for (let i = 0; i < JEWEL_CRAFT_QUALITY_ODDS.length; i++) {
    roll -= JEWEL_CRAFT_QUALITY_ODDS[i] ?? 0;
    if (roll < 0) return i as JewelQuality;
  }
  return 0;
}

/**
 * 打造一顆指定顏色的隨機寶石（消耗 100 粉塵 + 1000 卡普拉點數，純函式不可變）。
 */
export function craftJewel(
  color: JewelColor,
  dust: number,
  kafra: number,
  stock: JewelStockMap,
  options?: { readonly jobFilter?: JewelBaseJobId; readonly rng?: () => number },
): JewelCraftResult {
  if (!(color in JEWEL_COLOR_META)) {
    return {
      ok: false,
      reason: 'invalid_color',
      jewelKey: null,
      parsed: null,
      dustRemaining: dust,
      kafraRemaining: kafra,
      stock: { ...stock },
    };
  }
  if (dust < JEWEL_CRAFT_DUST_COST) {
    return {
      ok: false,
      reason: 'insufficient_dust',
      jewelKey: null,
      parsed: null,
      dustRemaining: dust,
      kafraRemaining: kafra,
      stock: { ...stock },
    };
  }
  if (kafra < JEWEL_CRAFT_KAFRA_COST) {
    return {
      ok: false,
      reason: 'insufficient_kafra',
      jewelKey: null,
      parsed: null,
      dustRemaining: dust,
      kafraRemaining: kafra,
      stock: { ...stock },
    };
  }

  const templates = listCraftableJewelTemplates(color, options?.jobFilter);
  if (templates.length === 0) {
    return {
      ok: false,
      reason: 'no_candidates',
      jewelKey: null,
      parsed: null,
      dustRemaining: dust,
      kafraRemaining: kafra,
      stock: { ...stock },
    };
  }

  const rng = options?.rng ?? Math.random;
  const pickIdx = Math.min(templates.length - 1, Math.floor(rng() * templates.length));
  const picked = templates[pickIdx]!;
  const quality = rollJewelQuality(rng);
  const parsed: ParsedJewel = picked.util
    ? { color, what: picked.what, util: picked.util, quality }
    : { color, what: picked.what, quality };
  const jewelKey = formatJewelKey(parsed);
  const nextStock: Record<string, number> = { ...stock };
  nextStock[jewelKey] = (nextStock[jewelKey] ?? 0) + 1;

  return {
    ok: true,
    jewelKey,
    parsed,
    dustRemaining: dust - JEWEL_CRAFT_DUST_COST,
    kafraRemaining: kafra - JEWEL_CRAFT_KAFRA_COST,
    stock: nextStock,
  };
}

/** 更新操作中的寶石庫存副本，數量用盡時移除對應的寶石鍵。 */
function addJewelToStock(stock: Record<string, number>, key: string, delta: number): void {
  const next = (stock[key] ?? 0) + delta;
  if (next > 0) {
    stock[key] = next;
  } else {
    delete stock[key];
  }
}

/** 免費鑲嵌寶石（替換舊寶石時自動退回庫存） */
export function socketJewel(
  slots: readonly (string | null)[],
  stock: JewelStockMap,
  slotIndex: number,
  jewelKey: string,
  gearSlot: string,
): JewelSocketMutationResult {
  const parsed = parseJewelKey(jewelKey);
  if (
    !parsed ||
    slotIndex < 0 ||
    slotIndex >= slots.length ||
    !canSocketJewelInSlot(parsed.color, gearSlot)
  ) {
    return { changed: false, slots, stock: { ...stock }, removedJewelKey: null };
  }
  const existing = slots[slotIndex] ?? null;
  if (existing === jewelKey || (stock[jewelKey] ?? 0) <= 0) {
    return { changed: false, slots, stock: { ...stock }, removedJewelKey: null };
  }

  const nextSlots = [...slots];
  const nextStock: Record<string, number> = { ...stock };
  if (existing !== null) {
    addJewelToStock(nextStock, existing, 1);
  }
  addJewelToStock(nextStock, jewelKey, -1);
  nextSlots[slotIndex] = jewelKey;

  return {
    changed: true,
    slots: nextSlots,
    stock: nextStock,
    removedJewelKey: existing,
  };
}

/** 免費拆除指定孔位的寶石並退回庫存 */
export function unsocketJewel(
  slots: readonly (string | null)[],
  stock: JewelStockMap,
  slotIndex: number,
): JewelSocketMutationResult {
  if (slotIndex < 0 || slotIndex >= slots.length) {
    return { changed: false, slots, stock: { ...stock }, removedJewelKey: null };
  }
  const existing = slots[slotIndex] ?? null;
  if (existing === null) {
    return { changed: false, slots, stock: { ...stock }, removedJewelKey: null };
  }
  const nextSlots = [...slots];
  const nextStock: Record<string, number> = { ...stock };
  nextSlots[slotIndex] = null;
  addJewelToStock(nextStock, existing, 1);
  return {
    changed: true,
    slots: nextSlots,
    stock: nextStock,
    removedJewelKey: existing,
  };
}
