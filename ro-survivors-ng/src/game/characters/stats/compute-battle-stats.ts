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
import { REGIONAL_EFFECTS } from '../../cards/regional-effects';
import { OVERFLOW_CRIT_BASE } from '../../combat/combat-overflow';
import { RUN_LEVEL_DAMAGE_PER_LEVEL } from '../../combat/combat.constants';
import { baseThreshold } from '../../equipment/base-progress';
import {
  getEquipmentById, getSkillDamageAffixes,
} from '../../equipment/equipment.rules';
import type { GearAffix } from '../../equipment/equipment.types';
import { expeditionSets } from '../../equipment/expedition-sets';
import {
  ForgeSkillEffectKind,
  isForgeSkillEffectKind,
  type ForgeSkillEffect,
} from '../../equipment/forge-skill-effect';
import { readForgeState } from '../../equipment/forge.rules';
import { getGearStatEffects } from '../../equipment/gear-effects.rules';
import { computeRefinedBaseStats, getGearAffixRefineMultiplier } from '../../equipment/refine.rules';
import { readGearSkillLevelAffix } from '../../equipment/skill-level-affix.rules';
import type { AccountStash, GearInstance } from '../../inventory/account-stash';
import { GearSlotKind, type WeaponType } from '../../items/item-identifiers';
import { BASIC_ATTACK_SKILL_ID, EQUIPMENT_SLOTS } from '../../items/rarity.catalog';
import { getJob } from '../../jobs';
import { petBonuses, petDefinition, type PetCollection } from '../../pets';
import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS, getJobSkillPool, type SkillHitFlags } from '../../skills';
import { matchesTalentRoute } from '../../skills/advanced-skills.catalog';
import { TALENT_CATALOG, getJobLineage, isSecondJobTalent, type TalentStartSkill } from '../../talents';
import { combatRank } from '../character-growth.rules';
import type { Character } from '../character.types';
import { derivePrimaryStats, finalMaxHp } from './primary-stats';
import { applyStatDelta, createBaseStats, getOrCreateSkillMod, type MutableSkillMod } from './stat-accumulator';

import {
  BASE_CRIT_MULT,
  BERSERK_HP_MULT,
  DIMINISH_AREA_RUN,
  DIMINISH_PASSIVE_STATS,
  JOB_SKILL_POWER_SCALE,
  MAX_CHEST_DISCOUNT,
  MAX_DAMAGE_REDUCTION,
  diminishCurve,
  diminishRunStat,
  powerCurve,
  resolveBasicSkillId,
} from '../../combat/battle-constants';
import { EXPANDED_RUN_ITEM_SPECS, RUN_ITEM_SPECS, runItemStatBonus } from '../../run-items';
import { TALENT_EFFECT_DETAILS } from '../../talents';
import { passiveBonuses, type PassiveProgress } from './passive-upgrade';
import type { BattlePlayerStats } from './stats.types';

/** 內建戰鬥衍生倍率（含職階威力曲線、基礎普攻跳階與二轉係數，供 damage-pipeline 使用） */
export interface BattleDerivedPower {
  readonly scalingStats?: Readonly<Record<'agi' | 'vit' | 'luk', number>>;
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
  /** 保留各來源的實際增量及獨立乘區，讓角色視窗不必重算裝備和被動效果。 */
  readonly damageSources: {
    readonly gear: number;
    readonly cards: number;
    readonly talents: number;
    readonly items: number;
    readonly passives: number;
    readonly refine: number;
    readonly levelRate: number;
    readonly levelSteps: number;
    readonly levelFactor: number;
    readonly beforeTower: number;
  };
  readonly weaponItemId?: number;
  readonly weaponType?: WeaponType;
  readonly shieldItemId?: number;
  readonly hasShield: boolean;
  readonly basicSkillId: string;
  /** 天賦明示習得的技能。 */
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
  /** 只有明確傳入 false 的舊單局沿用 2.6.0 前的天賦數值；局外查詢省略即採新值。 */
  readonly combatBalanceRules?: boolean;
  /** 套用新版戰鬥的一階暴擊基礎值。 */
  readonly overflowRules?: boolean;
  /** 一般出征採用 S2 技能池時才合成新二轉節點。 */
  readonly secondJobSkillRules?: boolean;
  /** 舊快照續玩時保留原規則。 */
  readonly forgeSkillRules?: boolean;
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

/** 屬性卡在配裝或選卡時展開目標，命中時只讀取技能索引。 */
const elementTargets = new Map(['fire', 'water'].map(element => ['elem:' + element,
  Object.values(ACTIVE_SKILL_SPECS).filter(spec => spec.element === element).map(spec => spec.id)] as const));

/** 將元素條件轉成可套用的技能，轉暗後的隕石術不再吃火系卡。 */
function talentTargets(key: string): string[] {
  const targets = elementTargets.get(key);
  return targets ?? [key];
}

/**
 * 計算角色完整戰鬥屬性、內部威力倍率與戰前配置摘要。
 * 先合計職業、裝備與局內效果，再按基本等級換算六素質。局內等級成長獨立乘算。
 */
export function computeBattleStats(input: ComputeStatsInput): ComputedBattleStats {
  const { character, stash } = input;
  const activeJobId = character.promotion ?? character.job;
  const activeJobDef = getJob(activeJobId) ?? getJob(character.job);
  const baseJobDef = getJob(character.job) ?? activeJobDef;
  const jobRank = combatRank(character);

  const stats = createBaseStats(baseJobDef, input.overflowRules ? OVERFLOW_CRIT_BASE : BASE_CRIT_MULT);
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

  // 3. 裝備基礎值、精煉、靜態詞條、稀有隱性、詞綴、卡片
  let powerMultiplier = 1;
  let gearDiscovery = 0;
  let cardDamage = 0;
  let defenseBonus = 0;
  const exaltedDamage: Record<string, number> = {};
  let attackRate = 0;
  const elementResists: Record<string, number> = {};
  let flatAspd = 0;
  const jobLineage = getJobLineage(activeJobId);
  const useForgeSkillRules = input.forgeSkillRules !== false && equipped.some(({ instance }) => instance.baseProgress || readForgeState(instance));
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
    const threshold = baseThreshold(instance.baseProgress, instance.refine);
    if (instance.baseProgress?.branch === 'defense') defenseBonus += threshold;
    if (instance.baseProgress?.branch === 'power') powerMultiplier += threshold;
    if (instance.baseProgress?.branch === 'speed') flatAspd += threshold;

    // 3b~3d. 新基底的靜態詞條與隨機詞綴不受精煉放大。
    for (const eff of getGearStatEffects(instance)) {
      if (eff.stat === 'discovery' && Number.isFinite(eff.value)) gearDiscovery += eff.value;
      applyStatDelta(stats, eff.stat, eff.value);
    }

    const levelTarget = input.skillLevelAffixRules && readGearSkillLevelAffix(instance);
    if (levelTarget) {
      // 同一件裝備只套用一條加級詞綴，避免同時把品質與階級當成技能等級。
      const level = (instance.affixes as readonly GearAffix[]).find(affix =>
        affix.stat === 'skillLevel' && affix.skill === levelTarget && (affix.value === 1 || affix.value === 2));
      skillLevelSources[levelTarget] = (skillLevelSources[levelTarget] ?? 0) + (instance.baseProgress ? level!.value : 1);
    }

    // 3d. 技能／普攻傷害詞綴依裝備版本決定倍率。
    const refineMult = getGearAffixRefineMultiplier(instance);
    const typedAffixes = (instance.affixes ?? []) as readonly GearAffix[];
    if (instance.baseProgress) {
      for (const { stat, value } of typedAffixes) {
        if (!Number.isFinite(value) || value <= 0 || typeof stat !== 'string') continue;
        if (stat === 'extraEcho') stats.doubleChance += value;
        if (stat.startsWith('more_')) {
          const tag = stat.slice(5);
          exaltedDamage[tag] = (exaltedDamage[tag] ?? 0) + value;
        }
        if (stat === 'attackRate') attackRate += value;
        if (stat === 'echoRate') stats.doubleChance += value;
        if (stat.startsWith('resist_')) {
          const id = stat.slice(7);
          elementResists[id] = (elementResists[id] ?? 0) + value;
        }
        if (stat.startsWith('damage_')) forgeSkillAffixes.push({ stat: 'skillElement', skill: stat.slice(7), value });
        if (stat.startsWith('shape_')) forgeSkillAffixes.push({ stat: 'skillShapeDamage', tags: [stat.slice(6)], value });
        if (stat === 'skillSummon' || stat === 'skillHealing') forgeSkillAffixes.push({ stat, value });
      }
    }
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
    const beforeCards = stats.damageMult;
    for (const cardId of instance.cards) {
      if (!cardId) continue;
      if ((cardId === 94318 || cardId === 94324) && equippedCardIds.includes(cardId)) continue;
      equippedCardIds.push(cardId);
      const card =
        getCardById(cardId) ?? (input.expandedContent ? getExpandedCardById(cardId) : undefined);
      if (!card) continue;
      for (const bonus of card.bonuses) {
        for (const eff of bonus.effects) {
          if (eff.stat === 'flatAspd') flatAspd += eff.value;
          else if (REGIONAL_EFFECTS.has(eff.stat)) ext[eff.stat] = (ext[eff.stat] ?? 0) + eff.value;
          else applyStatDelta(stats, eff.stat, eff.value);
        }
      }
    }
    cardDamage += stats.damageMult - beforeCards;
  }

  if (input.pets && character.pet && petDefinition(character.pet)?.battleBonuses) {
    for (const bonus of petBonuses(input.pets, character.pet)) {
      applyStatDelta(stats, bonus.stat, bonus.value);
      if (character.pet === 'aliza' && bonus.stat === 'potionMult') ext['alizaHealing'] = bonus.value;
    }
  }
  const whispers = ext['giantWhisper'] ?? 0;
  if (character.stats.str >= 80) stats.atk += whispers * 20;
  if (character.stats.luk >= 80) stats.critChance += whispers * 0.03;
  if (character.stats.dex >= 77 && ext['counterStunChance']) ext['counterStunChance'] *= 3;
  if (ext['darkIllusion']) stats.castHaste += ext['darkIllusion'];
  if (ext['performerDamage']) {
    for (const skill of ['arrow_vulcan', 'dissonance']) getOrCreateSkillMod(skillMods, skill).dmg += ext['performerDamage'];
  }

  // 鐘塔卡片：飛行魔書讓服事系每張額外 +1 INT／護甲；時間支配者提高 MATK。
  if (ext['rideword'] && jobLineage.includes('acolyte')) {
    stats.int += ext['rideword'];
    stats.armor += ext['rideword'];
  }

  const sets = expeditionSets(equipped.map(entry => entry.instance));
  const gearProjectiles = useForgeSkillRules ? stats.extraProjectiles : undefined;
  const equipmentSkillMods = useForgeSkillRules
    ? Object.fromEntries(Object.entries(skillMods).map(([id, mod]) => [id, { ...mod }])) : undefined;

  const afterGear = stats.damageMult;

  // 4. 天賦（屬性增量、技能修飾、起始技能、習得技能）
  const learnedSkills: string[] = [];
  const startSkills: TalentStartSkill[] = [];

  for (const [talentId, rank] of Object.entries(character.talents)) {
    if (!rank || rank <= 0) continue;
    const node = TALENT_CATALOG[talentId];
    if (!node || !jobLineage.includes(node.job) || (!input.secondJobSkillRules && isSecondJobTalent(talentId))) continue;
    if (!matchesTalentRoute(node, character)) continue;
    if (node.learn) learnedSkills.push(node.learn);
    if (!meetsTalentGearRequirement(node.weapons, node.needsShield, weaponType, hasShield)) {
      continue;
    }

    if (talentId === 'mage.2.echo') ext['echoResonance'] = 1;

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
      // 舊續玩與舊重播的拳刃修練維持每級 3%。
      const perRank = talentId === 'assassin.0.p0' && input.combatBalanceRules === false
        ? { damageMult: 0.03 } : node.statPerRank;
      for (const [k, v] of Object.entries(perRank)) {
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
      const targetSkills = [...talentTargets(node.mod.skill), ...(detail?.modAlso ?? [])];
      for (const skillKey of targetSkills) {
        const mod = getOrCreateSkillMod(skillMods, skillKey);
        const perMap: Readonly<Record<string, number>> =
          skillKey === node.mod.skill && detail?.modOwn
            ? { ...node.mod.per, ...detail.modOwn }
            : node.mod.per;
        for (const [aspect, delta] of Object.entries(perMap)) {
          if (aspect === 'bolts') {
            mod.effect += delta * rank;
          } else if (aspect === 'cone' && skillKey === 'basic') {
            ext['basicCleave'] = 1;
          } else if (aspect === 'double' || aspect === 'cast' || aspect === 'splash' || aspect === 'splashR') {
            // 濺射半徑以公尺指定，只有傷害比例隨天賦等級增加。
            const key = aspect + ':' + skillKey;
            ext[key] = aspect === 'splashR' ? delta : (ext[key] ?? 0) + delta * rank;
          } else if (aspect === 'cone' && skillKey === 'bash') {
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
          const targets = [...talentTargets(detail.modHitSkill), ...(detail.modAlso ?? [])];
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

  // 6. 記錄局前基礎值（CJ）
  stats.areaBase = stats.areaMult - 1;
  stats.reachBase = stats.reachMult - 1;
  stats.speedBase = stats.speedMult - 1;

  const beforeItems = stats.damageMult;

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

  const beforePassives = stats.damageMult;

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

  // 10. 合計基本等級、六素質與裝備，再計算技能威力。
  const primary = derivePrimaryStats(stats, stats.atk, stats.matk, jobRank, stats, character.level);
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

  const poisonIntX = 1;

  stats.haste = primary.haste;
  stats.flee = primary.flee;
  stats.def = primary.def * (1 + defenseBonus);
  stats.maxHp = primary.unroundedHp * (1 + stats.maxHpPct);
  stats.regen = primary.regen;
  stats.potionMult = primary.potionMult;
  stats.critChance = primary.critChance;
  stats.doubleChance = primary.doubleCast;

  if (stats.berserk > 0) {
    stats.maxHp *= BERSERK_HP_MULT;
  }

  // 11. 整數與上下限夾限 + AJ 局內範圍／射程／移速遞減
  stats.extraProjectiles = Math.floor(stats.extraProjectiles + 1e-6);
  stats.revives = Math.floor(stats.revives + 1e-6);
  stats.chestDiscount = Math.min(MAX_CHEST_DISCOUNT, Math.max(0, stats.chestDiscount));
  stats.damageReduction = Math.min(MAX_DAMAGE_REDUCTION, Math.max(0, stats.damageReduction));

  stats.areaRun = stats.areaMult - 1 - stats.areaBase;
  stats.areaMult = 1 + stats.areaBase + diminishCurve(stats.areaRun, DIMINISH_AREA_RUN);
  stats.reachMult = 1 + stats.reachBase + diminishRunStat(stats.reachMult - 1 - stats.reachBase);
  stats.speedMult = 1 + stats.speedBase + diminishRunStat(stats.speedMult - 1 - stats.speedBase);

  if (ext['timeholderMatk']) stats.matk *= 1 + ext['timeholderMatk'];
  const castleHp = (character.stats.vit >= 80 ? whispers * 0.03 : 0) +
    (ext['darkIllusion'] && equippedCardIds.includes(4168) ? 0.1 : 0);
  stats.maxHp = finalMaxHp((stats.maxHp + (ext['basilicaHp'] ?? 0)) * (1 + castleHp));
  stats.regen5 += stats.maxHp * stats.regenPct5;

  const {
    attackModifiers: expandedAttackModifiers,
    defenseModifiers: expandedDefenseModifiers,
  } = collectExpandedCardModifiers(
    equippedCardIds,
    EXPANDED_CARD_CATALOG,
    Boolean(input.expandedContent),
  );

  // 念屬性防禦只取一次，超出抗性上限的無屬性抗性換成全技能加算增傷。
  const ghostDefense = equippedCardIds.includes(4047);
  const neutralResist = ghostDefense ? expandedDefenseModifiers.reduce((sum, mod) =>
    mod.kind === 'elementResist' && mod.target === 'neutral' ? sum + mod.value : sum, elementResists['neutral'] ?? 0) : 0;
  const levelSteps = Math.max(0, input.runLevel - 1);
  const levelFactor = (1 + RUN_LEVEL_DAMAGE_PER_LEVEL) ** levelSteps;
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
    mdef: primary.mdef,
    perfectFlee: primary.perfectFlee,
    luckGoldBonus: primary.goldBonus,
    luckDiscoveryBonus: primary.discoveryBonus + sets.discovery,
    gearDiscovery,
    armor: stats.armor,
    maxHp: stats.maxHp,
    maxHpPct: stats.maxHpPct,
    // 局內等級成長：每級傷害 ×1.03（乘法）。Arvin 12/17 確認看局內等級，不是帳號角色等級。
    damageMult: stats.damageMult * powerMultiplier * levelFactor,
    ...(powerMultiplier !== 1 && { refineMultiplier: powerMultiplier }),
    ...(ghostDefense && { ghostDefense: true, ghostBonus: Math.max(0, neutralResist - 0.75) / 2 }),
    ...(Object.keys(exaltedDamage).length && { exaltedDamage }),
    ...(attackRate && { attackRate }),
    ...(Object.keys(elementResists).length && { elementResists }),
    ...(flatAspd && { flatAspd }),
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
    zenyMult: stats.zenyMult + sets.gold,
    discovery: stats.discovery + sets.discovery,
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
    damageSources: {
      gear: afterGear - 1 - cardDamage,
      cards: cardDamage,
      talents: beforeItems - afterGear,
      items: beforePassives - beforeItems,
      passives: stats.damageMult - beforePassives,
      refine: powerMultiplier - 1,
      levelRate: RUN_LEVEL_DAMAGE_PER_LEVEL, levelSteps, levelFactor,
      beforeTower: publicStats.damageMult,
    },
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
