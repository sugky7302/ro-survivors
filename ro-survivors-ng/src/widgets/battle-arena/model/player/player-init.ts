import { OVERFLOW_CRIT_BASE } from '@entities/character';
/**
 * 角色戰鬥開場與即時屬性合成器（純函式）。
 * 整合：角色六維素質、職業基礎值、裝備（含精煉與稀有隱性詞條）、裝備詞綴、卡片、寶石、
 * 天賦（屬性＋技能修飾＋起始技能＋習得技能）、寵物加成、局內被動（含遞減曲線）、局內道具、
 * 局內等級成長（+3% 傷害 / +0.5% HP 每等）與 MJ / xr / xJ / AJ 終算規則。
 */

import type { AccountStash, GearInstance } from '@entities/account-stash';
import { activeAchievementPerks, type AchievementProgress, type PerkId } from '@entities/achievement';
import {
  EXPANDED_CARD_CATALOG,
  ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS,
  collectExpandedCardModifiers,
  collectExpandedCardStatusInflictors,
  collectExpandedCardStatusOnHitTaken,
  getCardById,
  getExpandedCardById,
  type CardAttackModifier,
  type CardDefenseModifier,
  type CardStatusInflictModifier,
  type CardStatusOnHitTakenModifier,
} from '@entities/card';
import type { Character } from '@entities/character';
import {
  isForgeSkillEffectKind,
  activeRuneWord,
  collectRuneEffects,
  ForgeSkillEffectKind,
  readForgeState,
  type ForgeSkillEffect,
  GearSlotKind,
  BASIC_ATTACK_SKILL_ID,
  EQUIPMENT_SLOTS,
  computeRefinedBaseStats,
  getEquipmentById,
  getGearStatEffects,
  getGearAffixRefineMultiplier,
  getSkillDamageAffixes,
  readGearSkillLevelAffix,
  isTwoHandedWeapon,
  type GearAffix,
} from '@entities/item';
import {
  JEWEL_BASIC_SKILL_PREFIX,
  JEWEL_FIXED_STAT_TO_PLAYER_STAT,
  JEWEL_TWO_HANDED_MULTIPLIER,
  getJewelValue,
  getJewelRequiredJob,
  canSocketJewelInSlot,
  parseJewelKey,
  JewelColor,
  JewelUtilityKind,
} from '@entities/jewel';
import { getJob, type JobDef } from '@entities/job';
import { petBonuses, type PetCollection } from '@entities/pet';
import { ACTIVE_SKILL_SPECS, getJobSkillPool } from '@entities/skill';
import { TALENT_CATALOG, getJobLineage, isSecondJobTalent, type TalentStartSkill } from '@entities/talent';

import {
  AGI_FLEE_PER_POINT,
  AGI_HASTE_PER_POINT,
  BASE_CRIT_CHANCE,
  BASE_CRIT_MULT,
  BASE_LEVEL_UP_HEAL_PCT,
  BASE_PICKUP_RADIUS,
  BERSERK_HP_MULT,
  DEX_DOUBLE_PER_POINT,
  DIMINISH_AREA_RUN,
  DIMINISH_PASSIVE_STATS,
  INT_POISON_MULT_PER_POINT,
  JOB_SKILL_POWER_SCALE,
  LUK_CRIT_PER_POINT,
  LUK_DOUBLE_PER_POINT,
  LUK_FLEE_PER_POINT,
  MAX_CHEST_DISCOUNT,
  MAX_DAMAGE_REDUCTION,
  MAX_FLEE_CHANCE,
  MIN_PLAYER_MAX_HP,
  RUN_LEVEL_DAMAGE_PER_LEVEL,
  RUN_LEVEL_HP_PER_LEVEL,
  VIT_HP_PCT_PER_POINT,
  VIT_POTION_MULT_PER_POINT,
  VIT_REGEN_PER_POINT,
  createEmptySkillMod,
  diminishCurve,
  diminishRunStat,
  effectivePrimaryStat,
  powerCurve,
  resolveBasicSkillId,
} from '../battle-constants';
import type { BattlePlayerStats, BattleSkillModDelta } from '../battle-state';
import { EXPANDED_RUN_ITEM_SPECS, runItemStatBonus } from '@entities/run-item';
import { RUN_ITEM_SPECS } from '../battle-tables';
import { PASSIVE_SKILL_SPECS, type SkillHitFlags } from '@entities/skill';
import { passiveBonuses, type PassiveProgress } from '../progression/passive-upgrade';
import { TALENT_EFFECT_DETAILS } from '../talent-effects';

/** 內建戰鬥衍生倍率（含職階威力曲線、基礎普攻跳階與二轉係數，供 damage-pipeline 使用） */
export interface BattleDerivedPower {
  /** 新局技能採用上游 1.4.0 戰鬥平衡。 */
  readonly standaloneBalanceRules?: boolean;
  readonly powerMelee: number;
  readonly powerRanged: number;
  readonly powerMagic: number;
  readonly powerHybrid: number;
  readonly jumpMelee: number;
  readonly jumpRanged: number;
  readonly jumpMagic: number;
  readonly jumpHybrid: number;
  readonly skillMelee: number;
  readonly skillRanged: number;
  readonly skillMagic: number;
  readonly skillHybrid: number;
  readonly poisonIntX: number;
  readonly basicExpBonus: number;
  readonly hybridDmg: number;
  readonly berserk: number;
  readonly stillDmg: number;
  readonly critStun: number;
  readonly burnCrit: number;
  readonly bleedLifesteal: number;
  readonly endureReflect: number;
  readonly sonicBlow: number;
  readonly firestorm: number;
  readonly jobRank: 1 | 2;
  readonly activeJobId: string;
  /** 天賦與職業擴充效果表（對應 bundle `stats.ext`，透過 `queryTalentExt` 讀取即原作 `ie(t, key)`） */
  readonly ext: Readonly<Record<string, number>>;
  /** 天賦附加的技能命中效果表（對應 bundle `loadout.mods[skill].hit`） */
  readonly skillHitMods: Readonly<Record<string, SkillHitFlags>>;
  /** 依目標技能保存合法的入場詞綴來源數。 */
  readonly skillLevelSources?: Readonly<Record<string, number>>;
}

/** 查詢天賦擴充數值（精確對應原作 `ie(t, "name")`） */
export function queryTalentExt(derived: Pick<BattleDerivedPower, 'ext'>, key: string): number {
  return derived.ext[key] ?? 0;
}

/** 裝備／天賦／成就組裝後的戰前配置摘要 */
export interface BattleLoadoutSummary {
  readonly weaponItemId?: number;
  readonly weaponType?: string;
  readonly shieldItemId?: number;
  readonly hasShield: boolean;
  readonly basicSkillId: string;
  readonly learnedSkills: readonly string[];
  readonly startSkills: readonly TalentStartSkill[];
  readonly perks: Readonly<Record<PerkId, number>>;
  /** 擴充模式（expandedContent=true）下由已穿戴裝備卡片彙整之種族／屬性／體型攻防修正；非擴充模式恆為空。 */
  readonly expandedAttackModifiers: readonly CardAttackModifier[];
  readonly expandedDefenseModifiers: readonly CardDefenseModifier[];
  /** 擴充模式（E3）下由已穿戴裝備卡片彙整之對怪異常狀態施加詞綴；非擴充模式恆為空。 */
  readonly expandedStatusInflictors: readonly CardStatusInflictModifier[];
  /** 擴充模式（E3）下由已穿戴裝備卡片彙整之受擊反制異常狀態詞綴；非擴充模式恆為空。 */
  readonly expandedStatusOnHitTaken: readonly CardStatusOnHitTakenModifier[];
}

/** 完整計算結果：公開 BattlePlayerStats + 內部衍生倍率 + 戰前配置 */
export interface ComputedBattleStats {
  readonly stats: BattlePlayerStats;
  readonly derived: BattleDerivedPower;
  readonly loadout: BattleLoadoutSummary;
}

/** 單次屬性重算輸入參數 */
export interface ComputeStatsInput {
  /** 啟用新版技能威力及成長。 */
  readonly standaloneBalanceRules?: boolean;
  /** 套用新版戰鬥的一階暴擊基礎值。 */
  readonly overflowRules?: boolean;
  /** 一般出征採用 S2 技能池時才合成新二轉節點。 */
  readonly secondJobSkillRules?: boolean;
  /** 舊快照續玩時保留原規則。 */
  readonly forgeSkillRules?: boolean;
  /** 已錄製的舊入場配裝沿用當時的星瀾資格。 */
  readonly legacyStarTide?: boolean;
  readonly skillLevelAffixRules?: boolean;
  readonly character: Character;
  readonly stash: AccountStash;
  readonly pets?: PetCollection;
  readonly achievementProgress?: AchievementProgress;
  readonly activePerks?: readonly PerkId[];
  readonly runLevel: number;
  readonly passives: Readonly<Record<string, PassiveProgress>>;
  readonly runItems: Readonly<Record<string, { readonly stacks: number; readonly vals: readonly number[] }>>;
  readonly agiDexBuff?: number;
  readonly easyMode?: boolean;
  /** 是否啟用擴充內容（預設 false，非擴充模式忽略擴充卡片）。 */
  readonly expandedContent?: boolean;
}

interface MutableStats {
  str: number;
  agi: number;
  vit: number;
  int: number;
  dex: number;
  luk: number;
  atk: number;
  matk: number;
  atkRanged: number;
  def: number;
  armor: number;
  maxHp: number;
  maxHpPct: number;
  damageMult: number;
  damageReduction: number;
  critChance: number;
  critMult: number;
  doubleChance: number;
  pierceChance: number;
  flee: number;
  speedMult: number;
  speedBase: number;
  haste: number;
  castHaste: number;
  areaMult: number;
  areaBase: number;
  areaRun: number;
  reachMult: number;
  reachBase: number;
  projSpeedMult: number;
  extraProjectiles: number;
  pickupRadius: number;
  regen: number;
  regenStill: number;
  regenMoving: number;
  regen5: number;
  regenPct5: number;
  lifesteal: number;
  levelUpHeal: number;
  expMult: number;
  zenyMult: number;
  discovery: number;
  potionMult: number;
  potionDropMult: number;
  bossUndeadMult: number;
  bossEliteMult: number;
  lowHpDamage: number;
  lowHpBleed: number;
  poisonDmg: number;
  dotDmg: number;
  poisonStack: number;
  poisonTime: number;
  poisonSlow: number;
  poisonVuln: number;
  poisonSpread: number;
  stunChance: number;
  petrifyChance: number;
  revives: number;
  chestDiscount: number;
  freeChest: number;
  extraGemChance: number;
  // 內部延伸欄位
  intPoints: number;
  basicExpBonus: number;
  hybridDmg: number;
  berserk: number;
  stillDmg: number;
  critStun: number;
  burnCrit: number;
  bleedLifesteal: number;
  endureReflect: number;
  sonicBlow: number;
  firestorm: number;
}

interface MutableSkillMod {
  dmg: number;
  cd: number;
  area: number;
  reach: number;
  count: number;
  targets: number;
  pierce: number;
  speed: number;
  duration: number;
  effect: number;
}

/** 將指定 key/value 累加至 MutableStats（對齊 bundle 屬性鍵名） */
function applyStatDelta(target: MutableStats, key: string, value: number): void {
  if (!Number.isFinite(value) || value === 0) return;
  switch (key) {
    case 'str':
      target.str += value;
      break;
    case 'agi':
      target.agi += value;
      break;
    case 'vit':
      target.vit += value;
      break;
    case 'int':
      target.int += value;
      break;
    case 'dex':
      target.dex += value;
      break;
    case 'luk':
      target.luk += value;
      break;
    case 'atk':
      target.atk += value;
      break;
    case 'matk':
      target.matk += value;
      break;
    case 'def':
      target.def += value;
      break;
    case 'armor':
      target.armor += value;
      break;
    case 'maxHp':
      target.maxHp += value;
      break;
    case 'maxHpPct':
      target.maxHpPct += value;
      break;
    case 'damageMult':
      target.damageMult += value;
      break;
    case 'damageReduction':
      target.damageReduction += value;
      break;
    case 'critChance':
      target.critChance += value;
      break;
    case 'critMult':
      target.critMult += value;
      break;
    case 'doubleChance':
      target.doubleChance += value;
      break;
    case 'pierceChance':
      target.pierceChance += value;
      break;
    case 'flee':
      target.flee += value;
      break;
    case 'speedMult':
      target.speedMult += value;
      break;
    case 'haste':
      target.haste += value;
      break;
    case 'castHaste':
      target.castHaste += value;
      break;
    case 'areaMult':
      target.areaMult += value;
      break;
    case 'reachMult':
      target.reachMult += value;
      break;
    case 'projSpeedMult':
      target.projSpeedMult += value;
      break;
    case 'extraProjectiles':
      target.extraProjectiles += value;
      break;
    case 'pickupRadius':
      target.pickupRadius += value;
      break;
    case 'regen':
      target.regen += value;
      break;
    case 'regenStill':
      target.regenStill += value;
      break;
    case 'regenMoving':
      target.regenMoving += value;
      break;
    case 'regen5':
      target.regen5 += value;
      break;
    case 'regenPct5':
      target.regenPct5 += value;
      break;
    case 'lifesteal':
      target.lifesteal += value;
      break;
    case 'levelUpHeal':
      target.levelUpHeal += value;
      break;
    case 'expMult':
      target.expMult += value;
      break;
    case 'zenyMult':
      target.zenyMult += value;
      break;
    case 'discovery':
      target.discovery += value;
      break;
    case 'potionMult':
      target.potionMult += value;
      break;
    case 'potionDropMult':
      target.potionDropMult += value;
      break;
    case 'bossUndeadMult':
      target.bossUndeadMult += value;
      break;
    case 'bossEliteMult':
      target.bossEliteMult += value;
      break;
    case 'lowHpDamage':
      target.lowHpDamage += value;
      break;
    case 'lowHpBleed':
      target.lowHpBleed += value;
      break;
    case 'poisonDmg':
      target.poisonDmg += value;
      break;
    case 'dotDmg':
      target.dotDmg += value;
      break;
    case 'poisonStack':
      target.poisonStack += value;
      break;
    case 'poisonTime':
      target.poisonTime += value;
      break;
    case 'poisonSlow':
      target.poisonSlow += value;
      break;
    case 'poisonVuln':
      target.poisonVuln += value;
      break;
    case 'poisonSpread':
      target.poisonSpread += value;
      break;
    case 'stunChance':
      target.stunChance += value;
      break;
    case 'petrifyChance':
      target.petrifyChance += value;
      break;
    case 'revives':
      target.revives += value;
      break;
    case 'chestDiscount':
      target.chestDiscount += value;
      break;
    case 'freeChest':
      target.freeChest += value;
      break;
    case 'extraGemChance':
      target.extraGemChance += value;
      break;
    case 'basicExpBonus':
      target.basicExpBonus += value;
      break;
    case 'hybridDmg':
      target.hybridDmg += value;
      break;
    case 'berserk':
      target.berserk += value;
      break;
    case 'stillDmg':
      target.stillDmg += value;
      break;
    case 'critStun':
      target.critStun += value;
      break;
    case 'burnCrit':
      target.burnCrit += value;
      break;
    case 'bleedLifesteal':
      target.bleedLifesteal += value;
      break;
    case 'endureReflect':
      target.endureReflect += value;
      break;
    case 'sonicBlow':
      target.sonicBlow += value;
      break;
    case 'firestorm':
      target.firestorm += value;
      break;
    default:
      break;
  }
}

function getOrCreateSkillMod(
  map: Record<string, MutableSkillMod>,
  skillId: string,
): MutableSkillMod {
  let mod = map[skillId];
  if (!mod) {
    mod = { ...createEmptySkillMod() };
    map[skillId] = mod;
  }
  return mod;
}

/** 合併兩份技能增量（純函式） */
export function addSkillMod(
  a: BattleSkillModDelta,
  b: Partial<BattleSkillModDelta>,
): BattleSkillModDelta {
  return {
    dmg: a.dmg + (b.dmg ?? 0),
    cd: a.cd + (b.cd ?? 0),
    area: a.area + (b.area ?? 0),
    reach: a.reach + (b.reach ?? 0),
    count: a.count + (b.count ?? 0),
    targets: a.targets + (b.targets ?? 0),
    pierce: a.pierce + (b.pierce ?? 0),
    speed: a.speed + (b.speed ?? 0),
    duration: a.duration + (b.duration ?? 0),
    effect: a.effect + (b.effect ?? 0),
  };
}

/** 取得角色所有已穿戴裝備實例 */
function getEquippedGearInstances(
  character: Character,
  stash: AccountStash,
): Array<{ readonly slot: string; readonly instance: GearInstance }> {
  const byUid = new Map<string, GearInstance>();
  for (const item of stash.inventory) {
    byUid.set(item.uid, item);
  }
  const equipped: Array<{ readonly slot: string; readonly instance: GearInstance }> = [];
  for (const slotDef of EQUIPMENT_SLOTS) {
    const uid = character.equipped[slotDef.id];
    if (!uid) continue;
    const instance = byUid.get(uid);
    if (instance) {
      equipped.push({ slot: slotDef.id, instance });
    }
  }
  return equipped;
}

/** 檢查天賦條件（武器類型與盾牌需求，對應 bundle AE(k, wtype, hasShield)） */
function meetsTalentGearRequirement(
  weapons: readonly string[] | undefined,
  needsShield: boolean | undefined,
  weaponType: string | undefined,
  hasShield: boolean,
): boolean {
  if (needsShield && !hasShield) return false;
  if (weapons && weapons.length > 0) {
    if (!weaponType || !weapons.includes(weaponType)) return false;
  }
  return true;
}

/** 解析成就系統提供的 perk 次數表 */
function resolvePerks(
  progress: AchievementProgress | undefined,
  activePerks: readonly PerkId[] | undefined,
): Readonly<Record<PerkId, number>> {
  const base: Record<PerkId, number> = {
    reroll: 0,
    reroll_card: 0,
    banish: 0,
    banish_up: 0,
    focus: 0,
  };
  if (progress) {
    const fromProgress = activeAchievementPerks(progress);
    for (const key of Object.keys(base) as PerkId[]) {
      base[key] = fromProgress[key] ?? 0;
    }
  } else if (activePerks) {
    for (const perkId of activePerks) {
      base[perkId] = Math.max(1, base[perkId] + 1);
    }
  }
  return base;
}

/** 建立職業基礎數值物件（對齊 soul_linker `bJ(jobDef)`） */
function createBaseStats(jobDef: JobDef | undefined, critMult: number): MutableStats {
  return {
    str: 1,
    agi: 1,
    vit: 1,
    int: 1,
    dex: 1,
    luk: 1,
    atk: 0,
    matk: 0,
    atkRanged: 0,
    def: 0,
    armor: jobDef?.armor ?? 0,
    maxHp: jobDef?.hp ?? 100,
    maxHpPct: 0,
    damageMult: 1,
    damageReduction: 0,
    critChance: BASE_CRIT_CHANCE,
    critMult,
    doubleChance: 0,
    pierceChance: 0,
    flee: 0,
    speedMult: 1,
    speedBase: 0,
    haste: 0,
    castHaste: 0,
    areaMult: 1,
    areaBase: 0,
    areaRun: 0,
    reachMult: 1,
    reachBase: 0,
    projSpeedMult: 1,
    extraProjectiles: 0,
    pickupRadius: BASE_PICKUP_RADIUS,
    regen: 0,
    regenStill: 0,
    regenMoving: 0,
    regen5: 0,
    regenPct5: 0,
    lifesteal: 0,
    levelUpHeal: BASE_LEVEL_UP_HEAL_PCT,
    expMult: 1,
    zenyMult: 1,
    discovery: 0,
    potionMult: 1,
    potionDropMult: 1,
    bossUndeadMult: 1,
    bossEliteMult: 1,
    lowHpDamage: 0,
    lowHpBleed: 0,
    poisonDmg: 0,
    dotDmg: 0,
    poisonStack: 0,
    poisonTime: 0,
    poisonSlow: 0,
    poisonVuln: 0,
    poisonSpread: 0,
    stunChance: 0,
    petrifyChance: 0,
    revives: 0,
    chestDiscount: 0,
    freeChest: 0,
    extraGemChance: 0,
    intPoints: 1,
    basicExpBonus: 0,
    hybridDmg: 0,
    berserk: 0,
    stillDmg: 0,
    critStun: 0,
    burnCrit: 0,
    bleedLifesteal: 0,
    endureReflect: 0,
    sonicBlow: 0,
    firestorm: 0,
  };
}

/**
 * 計算角色完整戰鬥屬性、內部威力倍率與戰前配置摘要。
 * 執行順序完全對齊原作 `Co.recomputeStats` / `yg` / `CJ` / `MJ` / `AJ`：
 * 1. 職業基礎 (`bJ`) + 角色六維素質 + 天賦 + 裝備/精煉/詞綴/卡片/寶石 + 寵物
 * 2. 鎖定局前 `areaBase / reachBase / speedBase` (`CJ`)
 * 3. 套用局內道具 (`runItems`) 與局內被動技能 (`passives`, 含 `_w` 遞減曲線)
 * 4. 套用敏捷／靈巧臨時增益 (`agiDexBuff`)
 * 5. `MJ` 終算（`P0` 軟上限、`xr` 威力曲線、六維衍生屬性、狂暴血量倍率）
 * 6. 局內等級加成 (`1 + 0.03*(lv-1)` 傷害、`1 + 0.005*(lv-1)` HP)
 * 7. 上下限夾限（DR≤60%、Flee≤50%、寶箱折扣≤60%）與 `AJ` 局內範圍／射程／移速遞減
 */
export function computeBattleStats(input: ComputeStatsInput): ComputedBattleStats {
  const { character, stash } = input;
  const activeJobId = character.promotion ?? character.job;
  const activeJobDef = getJob(activeJobId) ?? getJob(character.job);
  const baseJobDef = getJob(character.job) ?? activeJobDef;
  const jobRank: 1 | 2 = (activeJobDef?.rank === 2 ? 2 : 1);

  const stats = createBaseStats(baseJobDef, input.overflowRules ? OVERFLOW_CRIT_BASE : BASE_CRIT_MULT);
  const skillMods: Record<string, MutableSkillMod> = {};
  const ext: Record<string, number> = {};
  const skillHitMods: Record<string, Record<string, number | boolean | string | undefined>> = {};

  const mergeHitMod = (skillId: string, hit: SkillHitFlags): void => {
    const dest = (skillHitMods[skillId] ??= {});
    for (const [k, v] of Object.entries(hit)) {
      if (typeof v === 'number') {
        dest[k] = (typeof dest[k] === 'number' ? (dest[k] as number) : 0) + v;
      } else if (v !== undefined) {
        dest[k] = v;
      }
    }
  };

  // 1. 角色六維素質（character.stats 每項預設起始為 1，累加超出 1 的部分）
  stats.str += Math.max(0, character.stats.str - 1);
  stats.agi += Math.max(0, character.stats.agi - 1);
  stats.vit += Math.max(0, character.stats.vit - 1);
  stats.int += Math.max(0, character.stats.int - 1);
  stats.dex += Math.max(0, character.stats.dex - 1);
  stats.luk += Math.max(0, character.stats.luk - 1);
  stats.intPoints = character.stats.int;

  // 2. 裝備解析（主武器、副手盾牌與全部穿戴裝備）
  const equipped = getEquippedGearInstances(character, stash);
  const weaponEntry = equipped.find((e) => e.slot === 'weapon');
  const shieldEntry = equipped.find((e) => e.slot === 'shield');
  const weaponDef = weaponEntry ? getEquipmentById(weaponEntry.instance.itemId) : undefined;
  const shieldDef = shieldEntry ? getEquipmentById(shieldEntry.instance.itemId) : undefined;
  const weaponType = weaponDef?.wtype;
  const hasShield = Boolean(shieldDef && shieldDef.slot === GearSlotKind.Shield);
  const basicSkillId = resolveBasicSkillId(weaponType);

  // 3. 裝備基礎值、精煉、靜態詞條、稀有隱性、詞綴、卡片、寶石
  const jobLineage = getJobLineage(activeJobId);
  const useForgeSkillRules = input.forgeSkillRules !== false && equipped.some(({ instance }) => readForgeState(instance));
  const forgeSkillAffixes: ForgeSkillEffect[] = [];
  const skillLevelSources: Record<string, number> = {};
  const equippedCardIds: number[] = [];
  for (const { instance } of equipped) {
    const def = getEquipmentById(instance.itemId);
    if (!def) continue;

    // 3a. 基礎 ATK / MATK / DEF（含精煉成長）
    const base = computeRefinedBaseStats(instance);
    stats.atk += base.atk;
    stats.matk += base.matk;
    stats.def += base.def;

    // 3b~3d. 靜態詞條＋稀有內建詞條＋隨機詞綴，全部受精煉倍率（原作 Ri / vL）
    for (const eff of getGearStatEffects(instance)) {
      applyStatDelta(stats, eff.stat, eff.value);
    }

    const levelTarget = input.skillLevelAffixRules && readGearSkillLevelAffix(instance);
    if (levelTarget) skillLevelSources[levelTarget] = (skillLevelSources[levelTarget] ?? 0) + 1;

    // 3d. 技能／普攻傷害詞綴（受精煉倍率）
    const refineMult = getGearAffixRefineMultiplier(instance);
    const typedAffixes = (instance.affixes ?? []) as readonly GearAffix[];
    if (useForgeSkillRules && readForgeState(instance)) {
      for (const { stat, value, skill, tags } of typedAffixes) {
        if (!isForgeSkillEffectKind(stat) || !Number.isFinite(value)) continue;
        if (stat === ForgeSkillEffectKind.Projectile) {
          const spec = skill ? ACTIVE_SKILL_SPECS[skill] : undefined;
          if (!spec || !jobLineage.some((job) => getJobSkillPool(job).includes(spec.id)) ||
              (spec.needsShield && !hasShield) || (spec.weapons && (!weaponType || !spec.weapons.includes(weaponType)))) continue;
        }
        if (tags !== undefined && (!Array.isArray(tags) || !tags.every((tag) => typeof tag === 'string'))) continue;
        forgeSkillAffixes.push({ stat, value, skill, tags });
      }
    }
    const skillAffixes = getSkillDamageAffixes(typedAffixes, refineMult);
    for (const sa of skillAffixes) {
      const key = sa.skill === BASIC_ATTACK_SKILL_ID ? basicSkillId : sa.skill;
      getOrCreateSkillMod(skillMods, key).dmg += sa.dmg;
    }

    // 3e. 鑲嵌卡片（非擴充模式僅讀原作 CARD_CATALOG；擴充模式一併讀取 EXPANDED_CARD_CATALOG）
    for (const cardId of instance.cards) {
      if (!cardId) continue;
      equippedCardIds.push(cardId);
      const card =
        getCardById(cardId) ?? (input.expandedContent ? getExpandedCardById(cardId) : undefined);
      if (!card) continue;
      for (const bonus of card.bonuses) {
        for (const eff of bonus.effects) {
          applyStatDelta(stats, eff.stat, eff.value);
        }
      }
    }

    // 3f. 鑲嵌寶石（雙手武器乘 2 倍；色碼 b/o/g 固定屬性、r 紅技能增傷、y 黃技能實效）
    if (instance.jewels) {
      const twoHandedMult = isTwoHandedWeapon(def) ? JEWEL_TWO_HANDED_MULTIPLIER : 1;
      for (const jewelKey of instance.jewels) {
        if (typeof jewelKey !== 'string' || !jewelKey) continue;
        const parsed = parseJewelKey(jewelKey);
        if (!parsed) continue;
        if (useForgeSkillRules && instance.forge !== undefined) {
          const requiredJob = getJewelRequiredJob(parsed);
          if (!canSocketJewelInSlot(parsed.color, def.slot) || (requiredJob && !jobLineage.includes(requiredJob))) continue;
        }
        const val = getJewelValue(parsed, twoHandedMult);
        if (parsed.color === JewelColor.Aquamarine || parsed.color === JewelColor.Topaz || parsed.color === JewelColor.Emerald) {
          const statKey =
            JEWEL_FIXED_STAT_TO_PLAYER_STAT[
              parsed.what as keyof typeof JEWEL_FIXED_STAT_TO_PLAYER_STAT
            ];
          if (statKey) applyStatDelta(stats, statKey, val);
        } else if (parsed.color === JewelColor.Ruby) {
          if (parsed.what.startsWith(JEWEL_BASIC_SKILL_PREFIX)) {
            getOrCreateSkillMod(skillMods, basicSkillId).dmg += val;
          } else {
            getOrCreateSkillMod(skillMods, parsed.what).dmg += val;
          }
        } else if (parsed.color === JewelColor.Citrine && parsed.util) {
          const targetSkill = parsed.what.startsWith(JEWEL_BASIC_SKILL_PREFIX)
            ? basicSkillId
            : parsed.what;
          const mod = getOrCreateSkillMod(skillMods, targetSkill);
          if (parsed.util === JewelUtilityKind.Haste) mod.cd += val;
          else if (parsed.util === JewelUtilityKind.Area) mod.area += val;
          else if (parsed.util === JewelUtilityKind.Reach) mod.reach += val;
          else if (parsed.util === JewelUtilityKind.Pierce) mod.pierce += val;
        }
      }
    }
  }

  if (useForgeSkillRules) {
    const equippedItems = equipped.map(({ instance }) => instance);
    const choice = character.runeWordChoice;
    const word = activeRuneWord(character.equipped, equippedItems, choice, { legacyStarTide: input.legacyStarTide })?.word;
    const assigned = choice?.skill;
    const skill = assigned ? ACTIVE_SKILL_SPECS[assigned] : undefined;
    const validSkill = skill && jobLineage.some((job) => getJobSkillPool(job).includes(skill.id)) &&
      (!skill.needsShield || hasShield) && (!skill.weapons || (weaponType !== undefined && skill.weapons.includes(weaponType)));
    const rune = collectRuneEffects(equippedItems, word, validSkill ? assigned : undefined);
    stats.maxHpPct += rune.hp;
    stats.armor += rune.armor;
    stats.speedMult += rune.speed;
    stats.pickupRadius *= 1 + rune.pickup;
    forgeSkillAffixes.push(...rune.skills);
  }
  const gearProjectiles = useForgeSkillRules ? stats.extraProjectiles : undefined;
  const equipmentSkillMods = useForgeSkillRules
    ? Object.fromEntries(Object.entries(skillMods).map(([id, mod]) => [id, { ...mod }])) : undefined;

  // 4. 天賦（屬性增量、技能修飾、起始技能、習得技能）
  const learnedSkills: string[] = [];
  const startSkills: TalentStartSkill[] = [];

  for (const [talentId, rank] of Object.entries(character.talents)) {
    if (!rank || rank <= 0) continue;
    const node = TALENT_CATALOG[talentId];
    if (!node || !jobLineage.includes(node.job) || (!input.secondJobSkillRules && isSecondJobTalent(talentId))) continue;
    if (node.learn) learnedSkills.push(node.learn);
    if (!meetsTalentGearRequirement(node.weapons, node.needsShield, weaponType, hasShield)) {
      continue;
    }

    // 4a. 屬性增量（優先使用非線性 statByRank，否則 statPerRank * rank）
    if (node.statByRank && node.statByRank.length > 0) {
      const idx = Math.min(rank, node.statByRank.length) - 1;
      const entry = node.statByRank[idx];
      if (entry) {
        for (const [k, v] of Object.entries(entry)) {
          applyStatDelta(stats, k, v);
        }
      }
    } else if (node.statPerRank) {
      for (const [k, v] of Object.entries(node.statPerRank)) {
        if (k === 'boltConduit' || k === 'allColdBolt') {
          ext[k] = (ext[k] ?? 0) | v;
        } else if (k === 'elemConverge') {
          ext[k] = (ext[k] ?? 0) + v * rank;
        } else {
          applyStatDelta(stats, k, v * rank);
        }
      }
    }

    // 4b. 技能修飾（含 modAlso 與 modOwn）
    const detail = TALENT_EFFECT_DETAILS[talentId];
    if (node.mod && node.mod.per) {
      const targetSkills = [node.mod.skill, ...(detail?.modAlso ?? [])];
      for (const skillKey of targetSkills) {
        const mod = getOrCreateSkillMod(skillMods, skillKey);
        const perMap =
          skillKey === node.mod.skill && detail?.modOwn
            ? { ...node.mod.per, ...detail.modOwn }
            : node.mod.per;
        for (const [aspect, delta] of Object.entries(perMap)) {
          if (aspect === 'cone' && skillKey === 'bash') {
            mergeHitMod(skillKey, { slam: delta * rank });
          } else if (aspect in mod) {
            (mod as unknown as Record<string, number>)[aspect] += delta * rank;
          }
        }
      }
    }

    // 4b-2. 天賦進階擴充鍵（extByRank）、條件武器屬性（gearStat）與命中附加效果（modHitByRank）
    if (detail) {
      if (detail.extByRank && detail.extByRank.length > 0) {
        const idx = Math.min(rank, detail.extByRank.length) - 1;
        const extMap = detail.extByRank[idx];
        if (extMap) {
          for (const [ek, ev] of Object.entries(extMap)) {
            ext[ek] = (ext[ek] ?? 0) + ev;
          }
        }
      }

      if (detail.gearStat && weaponType && detail.gearStat.weapons.includes(weaponType)) {
        if (detail.gearStat.statByRank && detail.gearStat.statByRank.length > 0) {
          const idx = Math.min(rank, detail.gearStat.statByRank.length) - 1;
          const gStat = detail.gearStat.statByRank[idx];
          if (gStat) {
            for (const [gk, gv] of Object.entries(gStat)) {
              applyStatDelta(stats, gk, gv);
            }
          }
        }
        if (detail.gearStat.extByRank && detail.gearStat.extByRank.length > 0) {
          const idx = Math.min(rank, detail.gearStat.extByRank.length) - 1;
          const gExt = detail.gearStat.extByRank[idx];
          if (gExt) {
            for (const [gk, gv] of Object.entries(gExt)) {
              ext[gk] = (ext[gk] ?? 0) + gv;
            }
          }
        }
      }

      if (detail.modHitSkill && detail.modHitByRank && detail.modHitByRank.length > 0) {
        const idx = Math.min(rank, detail.modHitByRank.length) - 1;
        const hitObj = detail.modHitByRank[idx];
        if (hitObj) {
          const targets = [detail.modHitSkill, ...(detail.modAlso ?? [])];
          for (const targetSkill of targets) {
            mergeHitMod(targetSkill, hitObj);
          }
        }
      }
    }

    // 4c. 起始攜帶技能
    if (node.start) {
      startSkills.push(node.start);
    }
  }

  // 5. 寵物加成
  if (character.pet && input.pets) {
    const bonuses = petBonuses(input.pets, character.pet);
    for (const bonus of bonuses) {
      applyStatDelta(stats, bonus.stat, bonus.value);
    }
  }

  // 6. 記錄局前基礎值（CJ）
  stats.areaBase = stats.areaMult - 1;
  stats.reachBase = stats.reachMult - 1;
  stats.speedBase = stats.speedMult - 1;

  // 7. 局內道具（runItems；擴充模式一併支援 E4 5 種擴充料理／消耗品）
  const diminishEnabled = !input.easyMode;
  for (const [itemId, entry] of Object.entries(input.runItems)) {
    const spec =
      RUN_ITEM_SPECS[itemId] ??
      (input.expandedContent ? EXPANDED_RUN_ITEM_SPECS[itemId] : undefined);
    if (!spec || entry.vals.length === 0) continue;
    for (const eff of spec.effects) {
      const rawDelta = runItemStatBonus(entry.vals, eff);
      const curveKey = 'curve' in spec ? (spec.curve as keyof typeof DIMINISH_PASSIVE_STATS | undefined) : undefined;
      const delta =
        diminishEnabled && curveKey && DIMINISH_PASSIVE_STATS[curveKey]
          ? diminishCurve(rawDelta, DIMINISH_PASSIVE_STATS[curveKey])
          : rawDelta;
      if (eff.key.startsWith('ext.')) {
        const extKey = eff.key.slice(4);
        ext[extKey] = (ext[extKey] ?? 0) + delta;
      } else {
        applyStatDelta(stats, eff.key, delta);
      }
    }
  }

  // 8. 局內被動技能（套用 _w 遞減曲線）
  for (const [passiveId, progress] of Object.entries(input.passives)) {
    if (typeof progress === 'number' && progress <= 0) continue;
    const spec = PASSIVE_SKILL_SPECS[passiveId];
    if (!spec) continue;
    const prevDmg = stats.damageMult;
    const prevCritMult = stats.critMult;
    const prevHaste = stats.haste;
    const prevExp = stats.expMult;
    const prevHp = stats.maxHp;

    for (const [stat, delta] of Object.entries(passiveBonuses(spec.stats, progress))) {
      applyStatDelta(stats, stat, delta);
    }

    if (diminishEnabled) {
      stats.damageMult = prevDmg + diminishCurve(stats.damageMult - prevDmg, DIMINISH_PASSIVE_STATS.damageMult);
      stats.critMult = prevCritMult + diminishCurve(stats.critMult - prevCritMult, DIMINISH_PASSIVE_STATS.critMult);
      stats.haste = prevHaste + diminishCurve(stats.haste - prevHaste, DIMINISH_PASSIVE_STATS.haste);
      stats.expMult = prevExp + diminishCurve(stats.expMult - prevExp, DIMINISH_PASSIVE_STATS.expMult);
      if (prevHp > 0 && stats.maxHp > prevHp) {
        stats.maxHp = prevHp * (1 + diminishCurve(stats.maxHp / prevHp - 1, DIMINISH_PASSIVE_STATS.maxHp));
      }
    }
  }

  // 9. 臨時 AGI/DEX 增益（如心神凝聚 Concentration）
  const agiDexBuff = input.agiDexBuff ?? 0;
  if (agiDexBuff > 0) {
    stats.agi *= 1 + agiDexBuff;
    stats.dex *= 1 + agiDexBuff;
  }

  // 10. MJ 終算（素質軟上限 P0、ATK/MATK 威力曲線 xr、六維衍生屬性）
  const effStr = effectivePrimaryStat(stats.str);
  const effDex = effectivePrimaryStat(stats.dex);
  const effInt = effectivePrimaryStat(stats.int);

  stats.atkRanged = stats.atk + effStr + 3 * effDex;
  stats.atk += 3 * effStr;
  stats.matk += 3 * effInt;
  stats.doubleChance += DEX_DOUBLE_PER_POINT * stats.dex;

  const powerMelee = powerCurve(stats.atk, jobRank);
  const powerRanged = powerCurve(stats.atkRanged, jobRank);
  const powerMagic = powerCurve(stats.matk, jobRank);
  const powerHybrid = powerCurve(stats.atkRanged + stats.matk, jobRank);

  const jumpMelee = powerCurve(stats.atk, jobRank) / powerCurve(stats.atk, 1);
  const jumpRanged = powerCurve(stats.atkRanged, jobRank) / powerCurve(stats.atkRanged, 1);
  const jumpMagic = powerCurve(stats.matk, jobRank) / powerCurve(stats.matk, 1);
  const jumpHybrid =
    powerCurve(stats.atkRanged + stats.matk, jobRank) / powerCurve(stats.atkRanged + stats.matk, 1);

  const jobSkillScale = input.standaloneBalanceRules ? 1 : JOB_SKILL_POWER_SCALE[activeJobId] ?? 1;
  const skillMelee =
    jobSkillScale === 1 ? 1 : powerCurve(stats.atk, jobRank, jobSkillScale) / powerMelee;
  const skillRanged =
    jobSkillScale === 1 ? 1 : powerCurve(stats.atkRanged, jobRank, jobSkillScale) / powerRanged;
  const skillMagic =
    jobSkillScale === 1 ? 1 : powerCurve(stats.matk, jobRank, jobSkillScale) / powerMagic;
  const skillHybrid =
    jobSkillScale === 1
      ? 1
      : powerCurve(stats.atkRanged + stats.matk, jobRank, jobSkillScale) / powerHybrid;

  const poisonIntX = 1 + INT_POISON_MULT_PER_POINT * Math.max(0, stats.intPoints - 1);

  stats.haste += AGI_HASTE_PER_POINT * stats.agi;
  stats.flee += AGI_FLEE_PER_POINT * stats.agi;
  stats.maxHp *= 1 + VIT_HP_PCT_PER_POINT * stats.vit + stats.maxHpPct;
  stats.regen += VIT_REGEN_PER_POINT * stats.vit;
  stats.potionMult += VIT_POTION_MULT_PER_POINT * stats.vit;
  stats.critChance += LUK_CRIT_PER_POINT * stats.luk;
  stats.flee += LUK_FLEE_PER_POINT * stats.luk;
  stats.doubleChance += LUK_DOUBLE_PER_POINT * stats.luk;

  if (stats.berserk > 0) {
    stats.maxHp *= BERSERK_HP_MULT;
  }

  // 11. 局內等級成長（每升 1 等 +3% damageMult、+0.5% maxHp）
  const extraLevels = Math.max(0, input.runLevel - 1);
  stats.damageMult *= 1 + RUN_LEVEL_DAMAGE_PER_LEVEL * extraLevels;
  stats.maxHp *= 1 + RUN_LEVEL_HP_PER_LEVEL * extraLevels;

  // 12. 整數與上下限夾限 + AJ 局內範圍／射程／移速遞減
  stats.extraProjectiles = Math.floor(stats.extraProjectiles + 1e-6);
  stats.revives = Math.floor(stats.revives + 1e-6);
  stats.chestDiscount = Math.min(MAX_CHEST_DISCOUNT, Math.max(0, stats.chestDiscount));
  stats.damageReduction = Math.min(MAX_DAMAGE_REDUCTION, Math.max(0, stats.damageReduction));
  stats.flee = Math.min(MAX_FLEE_CHANCE, Math.max(0, stats.flee));

  stats.areaRun = stats.areaMult - 1 - stats.areaBase;
  stats.areaMult = 1 + stats.areaBase + diminishCurve(stats.areaRun, DIMINISH_AREA_RUN);
  stats.reachMult = 1 + stats.reachBase + diminishRunStat(stats.reachMult - 1 - stats.reachBase);
  stats.speedMult = 1 + stats.speedBase + diminishRunStat(stats.speedMult - 1 - stats.speedBase);

  stats.maxHp = Math.max(MIN_PLAYER_MAX_HP, Math.round(stats.maxHp + (ext['basilicaHp'] ?? 0)));
  stats.regen5 += stats.maxHp * stats.regenPct5;

  const publicStats: BattlePlayerStats = {
    str: stats.str,
    agi: stats.agi,
    vit: stats.vit,
    int: stats.int,
    dex: stats.dex,
    luk: stats.luk,
    atk: stats.atk,
    matk: stats.matk,
    atkRanged: stats.atkRanged,
    def: stats.def,
    armor: stats.armor,
    maxHp: stats.maxHp,
    maxHpPct: stats.maxHpPct,
    damageMult: stats.damageMult,
    damageReduction: stats.damageReduction,
    critChance: stats.critChance,
    critMult: stats.critMult,
    doubleChance: stats.doubleChance,
    pierceChance: stats.pierceChance,
    flee: stats.flee,
    speedMult: stats.speedMult,
    speedBase: stats.speedBase,
    haste: stats.haste,
    castHaste: stats.castHaste,
    areaMult: stats.areaMult,
    areaBase: stats.areaBase,
    areaRun: stats.areaRun,
    reachMult: stats.reachMult,
    reachBase: stats.reachBase,
    projSpeedMult: stats.projSpeedMult,
    extraProjectiles: stats.extraProjectiles,
    pickupRadius: stats.pickupRadius,
    regen: stats.regen,
    regenStill: stats.regenStill,
    regenMoving: stats.regenMoving,
    regen5: stats.regen5,
    regenPct5: stats.regenPct5,
    lifesteal: stats.lifesteal,
    levelUpHeal: stats.levelUpHeal,
    expMult: stats.expMult,
    zenyMult: stats.zenyMult,
    discovery: stats.discovery,
    potionMult: stats.potionMult,
    potionDropMult: stats.potionDropMult,
    bossUndeadMult: stats.bossUndeadMult,
    bossEliteMult: stats.bossEliteMult,
    lowHpDamage: stats.lowHpDamage,
    lowHpBleed: stats.lowHpBleed,
    poisonDmg: stats.poisonDmg,
    dotDmg: stats.dotDmg,
    poisonStack: stats.poisonStack,
    poisonTime: stats.poisonTime,
    poisonSlow: stats.poisonSlow,
    poisonVuln: stats.poisonVuln,
    poisonSpread: stats.poisonSpread,
    stunChance: stats.stunChance,
    petrifyChance: stats.petrifyChance,
    revives: stats.revives,
    chestDiscount: stats.chestDiscount,
    freeChest: stats.freeChest,
    extraGemChance: stats.extraGemChance,
    skillMods,
    ...(equipmentSkillMods && { equipmentSkillMods, forgeSkillAffixes, gearProjectiles }),
  };

  const derived: BattleDerivedPower = {
    ...(input.standaloneBalanceRules && { standaloneBalanceRules: true }),
    powerMelee,
    powerRanged,
    powerMagic,
    powerHybrid,
    jumpMelee,
    jumpRanged,
    jumpMagic,
    jumpHybrid,
    skillMelee,
    skillRanged,
    skillMagic,
    skillHybrid,
    poisonIntX,
    basicExpBonus: stats.basicExpBonus,
    hybridDmg: stats.hybridDmg,
    berserk: stats.berserk,
    stillDmg: stats.stillDmg,
    critStun: stats.critStun,
    burnCrit: stats.burnCrit,
    bleedLifesteal: stats.bleedLifesteal,
    endureReflect: stats.endureReflect,
    sonicBlow: stats.sonicBlow,
    firestorm: stats.firestorm,
    jobRank,
    activeJobId,
    ext,
    skillHitMods,
    ...(Object.keys(skillLevelSources).length && { skillLevelSources }),
  };

  const {
    attackModifiers: expandedAttackModifiers,
    defenseModifiers: expandedDefenseModifiers,
  } = collectExpandedCardModifiers(
    equippedCardIds,
    EXPANDED_CARD_CATALOG,
    Boolean(input.expandedContent),
  );

  const expandedStatusInflictors = collectExpandedCardStatusInflictors(
    equippedCardIds,
    EXPANDED_CARD_CATALOG,
    Boolean(input.expandedContent),
    ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS,
  );
  const expandedStatusOnHitTaken = collectExpandedCardStatusOnHitTaken(
    equippedCardIds,
    EXPANDED_CARD_CATALOG,
    Boolean(input.expandedContent),
  );

  const loadout: BattleLoadoutSummary = {
    weaponItemId: weaponEntry?.instance.itemId,
    weaponType,
    shieldItemId: shieldEntry?.instance.itemId,
    hasShield,
    basicSkillId,
    learnedSkills,
    startSkills,
    perks: resolvePerks(input.achievementProgress, input.activePerks),
    expandedAttackModifiers,
    expandedDefenseModifiers,
    expandedStatusInflictors,
    expandedStatusOnHitTaken,
  };

  return { stats: publicStats, derived, loadout };
}
