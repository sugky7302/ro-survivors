import { isAwakened } from '../character-growth.rules';
import { activeAdvancement, secondarySpecialization } from '../advancement';
import { ADVANCED_SKILLS, matchesTalentRoute } from '../../skills/advanced-skills.catalog';
import { REGIONAL_EFFECTS } from '../../cards/regional-effects';
import { applyStatDelta, createBaseStats, getOrCreateSkillMod, type MutableSkillMod } from './stat-accumulator';
import { derivePrimaryStats, finalMaxHp } from './primary-stats';
import { OVERFLOW_CRIT_BASE } from '../../combat/combat-overflow';
import type { AccountStash, GearInstance } from '../../inventory/account-stash';
import { activeAchievementPerks, type AchievementProgress, type PerkId } from '../../achievements';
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
} from '../../cards';
import { GearSlotKind, type WeaponType } from '../../items/item-identifiers';
import { BASIC_ATTACK_SKILL_ID, EQUIPMENT_SLOTS } from '../../items/rarity.catalog';
import type { Character } from '../character.types';
import {
  isForgeSkillEffectKind, ForgeSkillEffectKind, type ForgeSkillEffect,
} from '../../equipment/forge-skill-effect';
import { activeRuneWord, collectRuneEffects } from '../../equipment/runes.rules';
import { readForgeState } from '../../equipment/forge.rules';
import { computeRefinedBaseStats, getGearAffixRefineMultiplier } from '../../equipment/refine.rules';
import {
  getEquipmentById, getSkillDamageAffixes, isTwoHandedWeapon,
} from '../../equipment/equipment.rules';
import { getGearStatEffects } from '../../equipment/gear-effects.rules';
import { readGearSkillLevelAffix } from '../../equipment/skill-level-affix.rules';
import type { GearAffix } from '../../equipment/equipment.types';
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
} from '../../jewels';
import { getJob } from '../../jobs';
import { petBonuses, type PetCollection } from '../../pets';
import { ACTIVE_SKILL_SPECS, getJobSkillPool, PASSIVE_SKILL_SPECS, type SkillHitFlags } from '../../skills';
import { TALENT_CATALOG, getJobLineage, isSecondJobTalent, type TalentStartSkill } from '../../talents';

import {
  BASE_CRIT_MULT,
  BERSERK_HP_MULT,
  DIMINISH_AREA_RUN,
  DIMINISH_PASSIVE_STATS,
  INT_POISON_MULT_PER_POINT,
  JOB_SKILL_POWER_SCALE,
  MAX_CHEST_DISCOUNT,
  MAX_DAMAGE_REDUCTION,
  RUN_LEVEL_DAMAGE_PER_LEVEL,
  RUN_LEVEL_HP_PER_LEVEL,
  diminishCurve,
  diminishRunStat,
  powerCurve,
  resolveBasicSkillId,
} from '../../combat/battle-constants';
import type { BattlePlayerStats } from './stats.types';
import { EXPANDED_RUN_ITEM_SPECS, RUN_ITEM_SPECS, runItemStatBonus } from '../../run-items';
import { passiveBonuses, type PassiveProgress } from './passive-upgrade';
import { TALENT_EFFECT_DETAILS } from '../../talents';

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
  readonly weaponType?: WeaponType;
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
  weapons: readonly WeaponType[] | undefined,
  needsShield: boolean | undefined,
  weaponType: WeaponType | undefined,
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
  const awakened = isAwakened(character);
  const jobRank: 1 | 2 = awakened || activeJobDef?.rank === 2 ? 2 : 1;

  const stats = createBaseStats(baseJobDef, input.overflowRules ? OVERFLOW_CRIT_BASE : BASE_CRIT_MULT);
  if (awakened) stats.maxHp *= 2.5;
  const advanced = activeAdvancement(character);
  const baseHp = stats.maxHp;
  const secondary = secondarySpecialization(character);
  const skillMods: Record<string, MutableSkillMod> = {};
  const ext: Record<string, number> = {};
  const skillHitMods: Record<string, Record<string, number | boolean | string | undefined>> = {};

  /** 命中數值可累加，其他設定以最後提供的有效值為準。 */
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
          if (REGIONAL_EFFECTS.has(eff.stat)) ext[eff.stat] = (ext[eff.stat] ?? 0) + eff.value;
          else applyStatDelta(stats, eff.stat, eff.value);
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
    if (!matchesTalentRoute(node, character)) continue;
    if (node.learn && ADVANCED_SKILLS.has(node.learn) &&
        node.branch !== character.spec && node.branch !== secondary) continue;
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
  const primary = derivePrimaryStats(stats, stats.atk, stats.matk, jobRank, stats, advanced ? 1.15 : 1);
  const { powerMelee, powerRanged, powerMagic, powerHybrid } = primary;
  stats.atk = primary.meleeAtk;
  stats.atkRanged = primary.rangedAtk;
  stats.matk = primary.matk;

  const jumpMelee = powerMelee / powerCurve(stats.atk, 1);
  const jumpRanged = powerRanged / powerCurve(stats.atkRanged, 1);
  const jumpMagic = powerMagic / powerCurve(stats.matk, 1);
  const jumpHybrid =
    powerHybrid / powerCurve(stats.atkRanged + stats.matk, 1);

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

  stats.haste = primary.haste;
  stats.flee = primary.flee;
  // 進階倍率只套用在體質修正後的基礎生命，固定生命不重複放大。
  if (advanced) {
    const flatHp = stats.maxHp - baseHp;
    stats.maxHp = (Math.floor(baseHp * (1 + primary.maxHpBonus) * 1.25) + flatHp) * (1 + stats.maxHpPct);
  } else {
    stats.maxHp *= 1 + primary.maxHpBonus + stats.maxHpPct;
  }
  stats.regen = primary.regen;
  stats.potionMult = primary.potionMult;
  stats.critChance = primary.critChance;
  stats.doubleChance = primary.doubleCast;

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

  stats.areaRun = stats.areaMult - 1 - stats.areaBase;
  stats.areaMult = 1 + stats.areaBase + diminishCurve(stats.areaRun, DIMINISH_AREA_RUN);
  stats.reachMult = 1 + stats.reachBase + diminishRunStat(stats.reachMult - 1 - stats.reachBase);
  stats.speedMult = 1 + stats.speedBase + diminishRunStat(stats.speedMult - 1 - stats.speedBase);

  stats.maxHp = finalMaxHp(stats.maxHp + (ext['basilicaHp'] ?? 0));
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
