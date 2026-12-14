import { JOB_SCALING_BY_ID } from '../jobs/jobs.catalog';
/**
 * 寶石純規則函式：鍵值解析、開孔數量、欄位相容性、數值與分數計算。
 * 職業參數使用共用識別碼，裝備欄位由呼叫端提供。
 */

import type { JobId } from '../jobs/job.constants';
import {
  JEWEL_BASIC_SKILL_PREFIX,
  JEWEL_COLOR_META,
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
  JewelColor,
  type JewelQuality,
  type JewelSkillOwner,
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
    const scaling = JOB_SCALING_BY_ID[jobId] ?? 'melee';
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
