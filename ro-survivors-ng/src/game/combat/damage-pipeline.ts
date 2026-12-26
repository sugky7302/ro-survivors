import { statusCardBonus } from '../cards/regional-effects';
import { MVP_SKILL_SCALES } from './boss-multipliers';
/** 玩家與怪物共用七項傷害乘區，護盾在合計取整後吸收傷害。 */
import {
  computeCardAttackMultiplier,
  computeCardDefenseMultiplier,
  type CardAttackModifier,
  type CardDefenseModifier,
} from '../cards';
import { BASE_SKILL_TAGS, compileSkillTags, matchesSkillTags, secondaryScaling } from '../skills/expedition-skill';
import { affinity, mitigation, type DamageFactors, type HitModifiers } from './damage-factors';

import type { BattleDerivedPower } from '../characters/stats/compute-battle-stats';
import type { BattlePlayerStats } from '../characters/stats/stats.types';
import { getMonsterAttributes, getOriginalMonsterAttributes, MonsterElement, MonsterRace } from '../monsters';
import { SkillTag, type ActiveSkillSpec, type SkillHitFlags } from '../skills';
import {
  BLEED_DURATION_SEC,
  BOSS_BASIC_SCALED_JOBS,
  BOSS_BASIC_SWORD_LINE_SCALE,
  BOSS_POISON_MULT,
  BOSS_SKILL_DAMAGE_SCALE,
  DAMAGE_VARIANCE_MIN,
  DAMAGE_VARIANCE_SPAN,
  DOT_TICK_INTERVAL_SEC,
  elementalMultiplier,
  LOW_HP_THRESHOLD,
  MAX_TOTAL_COMBAT_REDUCTION,
  scaledBasicPower,
  SKILL_POWER_EXEMPT_IDS,
  TAEKWON_KICK_IDS,
} from './battle-constants';
import type { BattleMonsterStatuses, SkillDerivedPower } from './damage.types';

/** 玩家場上臨時增益查詢（由模擬器彙總同 ID buff 的數值） */
export interface ActiveBuffSnapshot {
  readonly damage: number;
  readonly morale: number;
  readonly blessing: number;
  readonly dodgeDmg: number;
  readonly ambush: number;
  readonly crit: number;
  readonly trueSight: number;
  readonly lifesteal: number;
  readonly flee: number;
  readonly armor: number;
  readonly reduction: number;
  readonly soulWard: number;
  readonly brace: number;
  readonly immune: boolean;
  readonly haste: number;
  /** 只套用自然普攻的臨時頻率倍率。 */
  readonly basicAttackRate?: number;
  readonly adrenaline: number;
  readonly speed: number;
  readonly slow: number;
  readonly regen: number;
  readonly pickup: number;
  readonly agiDex: number;
  readonly kaizel: boolean;
  readonly kaupeCharges: number;
  readonly autoguard: number;
  readonly fervorCharges: number;
  readonly bashGuard: number;
  readonly wallRage: number;
  readonly lastBreath: number;
  readonly hindsight: boolean;
  readonly enchantPoison: boolean;
  readonly safetywallCharges: number;
  readonly kaahi: boolean;
  readonly grace: number;
  readonly drumActive: boolean;
  readonly siegActive: boolean;
  readonly impoActive: boolean;
  readonly magniActive: boolean;
  readonly quickenActive: boolean;
  readonly wpActive: boolean;
  readonly cpActive: boolean;
}

export const EMPTY_BUFF_SNAPSHOT: ActiveBuffSnapshot = {
  damage: 0,
  morale: 0,
  blessing: 0,
  dodgeDmg: 0,
  ambush: 0,
  crit: 0,
  trueSight: 0,
  lifesteal: 0,
  flee: 0,
  armor: 0,
  reduction: 0,
  soulWard: 0,
  brace: 0,
  immune: false,
  haste: 0,
  adrenaline: 0,
  speed: 0,
  slow: 0,
  regen: 0,
  pickup: 0,
  agiDex: 0,
  kaizel: false,
  kaupeCharges: 0,
  autoguard: 0,
  fervorCharges: 0,
  bashGuard: 0,
  wallRage: 0,
  lastBreath: 0,
  hindsight: false,
  enchantPoison: false,
  safetywallCharges: 0,
  kaahi: false,
  grace: 0,
  drumActive: false,
  siegActive: false,
  impoActive: false,
  magniActive: false,
  quickenActive: false,
  wpActive: false,
  cpActive: false,
};

/** 可變怪物狀態結構（內部模擬器持有，轉換後輸出為唯讀 BattleMonsterStatuses） */
export interface MutableMonsterStatuses {
  shadowStacks?: number;
  poisonLayers?: DotLayer[];
  bleedLayers?: DotLayer[];
  poisonMs: number;
  poisonStacks: number;
  poisonDps: number;
  poisonTickMs: number;
  poisonSrc: string;
  /** 依來源分開的中毒 DPS（原作 `e.poisons` 以 src 為 key，總 DPS 為各來源相加）。 */
  poisonBySource: Record<string, number>;
  burnMs: number;
  burnDps: number;
  burnTickMs: number;
  burnSrc: string;
  bleedMs: number;
  bleedDps: number;
  bleedTickMs: number;
  bleedSrc: string;
  chillMs?: number;
  /** 冰晶牢限制行走的截止時間，與冰凍分開。 */
  icePrisonUntilMs?: number;
  slowMs: number;
  slowFactor: number;
  blindMs: number;
  blindAngle: number;
  stunMs: number;
  freezeMs: number;
  petrifyMs: number;
  sleepMs: number;
  curseMs: number;
  silenceMs: number;
  vulnMs: number;
  vulnMult: number;
  markedMs: number;
  totemArmorMs: number;
  revengeMs: number;
  weakMs: number;
  weakFactor: number;
  // 天賦鉤子追蹤欄位（對齊 bundle Vu / preyUntil / meltFor* / detectMark / vendMark）
  signumMs: number;
  signumValue: number;
  signumBurst: number;
  preyMs: number;
  meltForMammoMs: number;
  meltForBasicMs: number;
  detectMarkMs: number;
  detectMarkValue: number;
  vendMarkMs: number;
  zenyMarkMs: number;
}

/** 為單一怪物建立獨立的異常狀態與毒傷來源表。 */
export function createEmptyMonsterStatuses(): MutableMonsterStatuses {
  return {
    poisonMs: 0,
    poisonStacks: 0,
    poisonDps: 0,
    poisonTickMs: 0,
    poisonSrc: 'envenom',
    poisonBySource: {},
    burnMs: 0,
    burnDps: 0,
    burnTickMs: 0,
    burnSrc: 'magnum',
    bleedMs: 0,
    bleedDps: 0,
    bleedTickMs: 0,
    bleedSrc: 'bleed',
    slowMs: 0,
    slowFactor: 0,
    blindMs: 0,
    blindAngle: 0,
    stunMs: 0,
    freezeMs: 0,
    petrifyMs: 0,
    sleepMs: 0,
    curseMs: 0,
    silenceMs: 0,
    vulnMs: 0,
    vulnMult: 0,
    markedMs: 0,
    totemArmorMs: 0,
    revengeMs: 0,
    weakMs: 0,
    weakFactor: 0,
    signumMs: 0,
    signumValue: 0,
    signumBurst: 0,
    preyMs: 0,
    meltForMammoMs: 0,
    meltForBasicMs: 0,
    detectMarkMs: 0,
    detectMarkValue: 0,
    vendMarkMs: 0,
    zenyMarkMs: 0,
  };
}

/** 每層保留獨立剩餘時間與結算進度。同一技能再次命中不延長先前的層。 */
export interface DotLayer {
  readonly source: string;
  readonly dps: number;
  remainingMs: number;
  tickMs: number;
  /** 已由毒牙提前結算的下一個完整週期。 */
  prepaidTick?: true;
}

/** 只在增減層數時刷新畫面摘要。中毒與流血的傷害歸屬仍從各層讀取。 */
function refreshLayers(statuses: MutableMonsterStatuses, kind: 'poison' | 'bleed', layers: DotLayer[]): void {
  let dps = 0;
  let duration = 0;
  let strongest: DotLayer | undefined;
  const sources: Record<string, number> = Object.create(null);
  for (const layer of layers) {
    dps += layer.dps;
    duration = Math.max(duration, layer.remainingMs);
    if (!strongest || layer.dps > strongest.dps) strongest = layer;
    if (kind === 'poison') sources[layer.source] = (sources[layer.source] ?? 0) + layer.dps;
  }
  if (kind === 'poison') {
    statuses.poisonBySource = sources;
    statuses.poisonStacks = layers.length;
  }
  statuses[kind === 'poison' ? 'poisonDps' : 'bleedDps'] = dps;
  statuses[kind === 'poison' ? 'poisonMs' : 'bleedMs'] = duration;
  if (strongest) statuses[kind === 'poison' ? 'poisonSrc' : 'bleedSrc'] = strongest.source;
}

/** 加入一層獨立中毒。達到技能上限時先替換最早加入的一層。 */
export function accumulatePoison(
  statuses: MutableMonsterStatuses, source: string, dps: number, ms: number, limit = Infinity,
): void {
  if (!(ms > 0 && dps > 0)) return;
  const layers = statuses.poisonLayers ??= [];
  if (layers.length >= limit) layers.splice(0, layers.length - Math.max(1, limit) + 1);
  layers.push({ source, dps, remainingMs: ms, tickMs: 0 });
  refreshLayers(statuses, 'poison', layers);
}

/** 灼燒只由較強或等強的新效果覆蓋。弱層不能刷新時間或改寫傷害來源。 */
export function applyBurn(statuses: MutableMonsterStatuses, source: string, dps: number, ms: number): void {
  if (!(ms > 0 && dps > 0) || (statuses.burnMs > 0 && statuses.burnDps > dps)) return;
  if (statuses.burnMs <= 0) statuses.burnTickMs = 0;
  statuses.burnDps = dps;
  statuses.burnMs = ms;
  statuses.burnSrc = source;
}

/** 消耗尚未結算的灼燒傷害。重複引爆已消耗的效果回傳零。 */
export function detonateBurn(statuses: MutableMonsterStatuses): number {
  const remaining = statuses.burnMs > 0 ? statuses.burnDps * (statuses.burnMs + statuses.burnTickMs) / 1000 : 0;
  statuses.burnDps = statuses.burnMs = statuses.burnTickMs = 0;
  return Math.round(remaining);
}

/** 建立畫面用的唯讀狀態。剩餘時間已結束的可選效果不列入結果。 */
export function toPublicMonsterStatuses(s: MutableMonsterStatuses): BattleMonsterStatuses {
  const status: { -readonly [Key in keyof BattleMonsterStatuses]: BattleMonsterStatuses[Key] } = {
    poisonMs: Math.max(0, Math.round(s.poisonMs)),
    poisonStacks: s.poisonStacks,
    poisonDps: s.poisonDps,
    burnMs: Math.max(0, Math.round(s.burnMs)),
    burnDps: s.burnDps,
    bleedMs: Math.max(0, Math.round(s.bleedMs)),
    bleedDps: s.bleedDps,
    slowMs: Math.max(0, Math.round(s.slowMs)),
    slowFactor: s.slowFactor,
    stunMs: Math.max(0, Math.round(s.stunMs)),
    freezeMs: Math.max(0, Math.round(s.freezeMs)),
    petrifyMs: Math.max(0, Math.round(s.petrifyMs)),
    vulnMs: Math.max(0, Math.round(s.vulnMs)),
    vulnMult: s.vulnMult,
    markedMs: Math.max(0, Math.round(s.markedMs)),
  };
  if (s.blindMs > 0) status.blindMs = Math.round(s.blindMs);
  if (s.zenyMarkMs > 0) status.zenyMarkMs = Math.round(s.zenyMarkMs);
  if (s.sleepMs > 0) status.sleepMs = Math.round(s.sleepMs);
  if (s.curseMs > 0) status.curseMs = Math.round(s.curseMs);
  if (s.silenceMs > 0) status.silenceMs = Math.round(s.silenceMs);
  return status;
}

/** 計算技能威力倍率（完全對齊 soul_linker `Weapon.power(e)`） */
export function computeSkillPower(
  spec: Pick<ActiveSkillSpec, 'id' | 'tags' | 'basicExp'>,
  derived: SkillDerivedPower,
): number {
  /** 依技能標籤決定威力曲線，不從技能名稱推斷攻擊類別。 */
  const has = (tag: (typeof spec.tags)[number]): boolean => spec.tags.includes(tag);
  const raw = has('hybrid')
    ? derived.powerHybrid * (1 + derived.hybridDmg)
    : has(SkillTag.Magic)
      ? derived.powerMagic
      : has(SkillTag.Physical)
        ? has(SkillTag.Melee)
          ? derived.powerMelee
          : derived.powerRanged
        : 1;

  if (has('basic')) {
    const jump = has('hybrid')
      ? derived.jumpHybrid
      : has(SkillTag.Magic)
        ? derived.jumpMagic
        : has(SkillTag.Physical)
          ? has(SkillTag.Melee)
            ? derived.jumpMelee
            : derived.jumpRanged
          : 1;
    return scaledBasicPower(raw, jump, spec.basicExp + derived.basicExpBonus);
  }

  const skillScale = SKILL_POWER_EXEMPT_IDS.includes(spec.id)
    ? 1
    : has('hybrid')
      ? derived.skillHybrid
      : has(SkillTag.Magic)
        ? derived.skillMagic
        : has(SkillTag.Physical)
          ? has(SkillTag.Melee)
            ? derived.skillMelee
            : derived.skillRanged
          : 1;

  const stat = secondaryScaling[spec.id];
  const bonus = stat && derived.scalingStats ? derived.scalingStats[stat] * 0.005 : 0;
  const power = raw * skillScale * (1 + bonus);
  if (!TAEKWON_KICK_IDS.has(spec.id)) return power;
  const physical = derived.standaloneBalanceRules ? derived.powerMelee * derived.skillMelee : power;
  return Math.max(physical, derived.powerMagic * derived.skillMagic);
}

/** 玩家是否處於低血量狀態（對齊 `Co.lowHp`） */
export function isPlayerLowHp(hp: number, maxHp: number, berserk: number): boolean {
  return berserk > 0 || hp < maxHp * LOW_HP_THRESHOLD;
}

/** 計算玩家全域傷害倍率（對齊 `Co.damageMultiplier` + 連擊加成） */
export function computePlayerDamageMultiplier(
  stats: BattlePlayerStats,
  buffs: ActiveBuffSnapshot,
  lowHp: boolean,
  comboDmgMult = 1,
): number {
  let mult =
    stats.damageMult *
    (1 + buffs.damage) *
    (1 + buffs.morale) *
    (1 + buffs.blessing) *
    (1 + buffs.dodgeDmg) *
    (1 + buffs.ambush) *
    comboDmgMult;
  if (stats.lowHpDamage > 0 && lowHp) {
    mult *= 1 + stats.lowHpDamage;
  }
  return mult;
}

/** 描述單次命中的輸入。亂數由單局提供，預覽須使用獨立的亂數來源。 */
export interface ComputeSkillDamageParams {
  readonly modifiers?: HitModifiers;
  /** 使用可溢出的暴擊階級。 */
  readonly overflowRules?: boolean;
  /** 自然普攻發動時決定的傷害倍率。 */
  readonly attackMultiplier?: number;
  readonly rawDamage: number;
  readonly skillId: string;
  readonly isBasic: boolean;
  readonly element: string;
  readonly hitFlags?: SkillHitFlags;
  readonly stats: BattlePlayerStats;
  readonly derived: BattleDerivedPower;
  readonly buffs: ActiveBuffSnapshot;
  readonly playerJobId: string;
  readonly lowHp: boolean;
  readonly playerStill: boolean;
  readonly comboDmgMult: number;
  /** 由 talent-hooks.evaluateDamageMultHooks 計算之額外天賦傷害倍率 */
  readonly talentDamageMult?: number;
  readonly easyMode: boolean;
  readonly monsterDefId: string;
  /** 正式戰鬥以關卡怪物等級決定基本雙防，未指定等級的測試木樁維持零防。 */
  readonly monsterLevel?: number;
  readonly monsterUndead?: boolean;
  readonly monsterIsBoss: boolean;
  /** 只有新版場次命中 MVP 才提供目前職業。 */
  readonly mvpJob?: string;
  readonly monsterIsElite: boolean;
  readonly monsterStatuses: MutableMonsterStatuses;
  /** 啟用擴充內容（預設 false）：改用 RO 10×10×4 相剋表並套用擴充卡片攻擊乘區。 */
  readonly expandedContent?: boolean;
  readonly expandedCardAttackModifiers?: readonly CardAttackModifier[];
  readonly rng: () => number;
}

/** 記錄命中結算、吸血與暴擊階級，讓後續效果沿用同一次判定。 */
export interface SkillDamageResult {
  readonly factors?: DamageFactors;
  readonly sources?: Readonly<Record<string, number>>;
  /** 只在溢出提高傷害時回傳，用於同一擊的副作用。 */
  readonly damageBeforeOverflow?: number;
  /** 新規則的暴擊階級。 */
  readonly critTier?: number;
  readonly amount: number;
  readonly crit: boolean;
  readonly elementMult: number;
  readonly lifestealHeal: number;
}

const magicMask = compileSkillTags(['magic']);
const physicalMask = compileSkillTags(['physical']);

/** 依技能輸出類型選擇防禦，轉屬不改變物魔分攤。 */
export function physicalShare(id: string): number {
  const mask = BASE_SKILL_TAGS[id];
  if (!mask || !matchesSkillTags(mask, magicMask)) return 1;
  if (id === 'arcane_shot' || id === 'fire_arrow') return 0.7;
  if (id === 'advanced_magic_crasher') return 0.3;
  return matchesSkillTags(mask, physicalMask) ? 0.5 : 0;
}

const exaltedMasks = (['magic', 'area', 'melee', 'projectile'] as const)
  .map(tag => ({ tag, mask: compileSkillTags([tag]) }));

const shares = new Map(Object.keys(BASE_SKILL_TAGS).map(id => [id, physicalShare(id)]));

/** 排除完全沒有計時或殘留倍率的怪物。讀檔留下的過期倍率仍交由正常路徑清除。 */
export function needsStatusTick(s: MutableMonsterStatuses): boolean {
  return !!(s.stunMs || s.blindMs || s.freezeMs || s.petrifyMs || s.sleepMs || s.curseMs || s.silenceMs ||
    s.slowMs || s.slowFactor || s.vulnMs || s.vulnMult || s.markedMs || s.totemArmorMs || s.revengeMs ||
    s.weakMs || s.weakFactor || s.signumMs || s.signumValue || s.signumBurst || s.preyMs || s.meltForMammoMs ||
    s.meltForBasicMs || s.detectMarkMs || s.detectMarkValue || s.vendMarkMs || s.zenyMarkMs ||
    s.poisonMs || s.bleedMs || s.burnMs);
}

/** 依本次命中狀態結算，僅在請求明細時建立七項乘區物件。 */
export function computeSkillDamage(params: ComputeSkillDamageParams): SkillDamageResult {
  if (params.rawDamage <= 0) {
    return { amount: 0, crit: false, elementMult: 1, lifestealHeal: 0 };
  }

  const { stats, derived, buffs, monsterStatuses, hitFlags } = params;
  const variance = DAMAGE_VARIANCE_MIN + params.rng() * DAMAGE_VARIANCE_SPAN;
  const mods = params.modifiers;
  const element = mods?.element ?? params.element;
  const refine = stats.refineMultiplier ?? 1;
  const additive = computePlayerDamageMultiplier(stats, buffs, params.lowHp, params.comboDmgMult) / refine +
    (mods?.increased ?? 0) + (stats.ghostBonus ?? 0) + (stats.masteryBonus ?? 0);
  let specialized = 1 + (mods?.specialized ?? 0) + statusCardBonus(derived.ext, monsterStatuses);
  let independent = (mods?.independent ?? 1) * refine;
  const tags = BASE_SKILL_TAGS[params.skillId];
  let exalted = 1;
  if (tags && stats.exaltedDamage) {
    let sum = 0;
    for (const { tag, mask } of exaltedMasks) {
      if (matchesSkillTags(tags, mask)) sum += stats.exaltedDamage[tag] ?? 0;
    }
    exalted += sum;
    independent *= exalted;
  }
  const vulnerability = (monsterStatuses.vulnMs > 0 ? monsterStatuses.vulnMult : 0) +
    (monsterStatuses.poisonMs > 0 ? stats.poisonVuln : 0);
  // 怪物目錄只有等級時，沿用基本等級每二級一點物防、每四級一點魔防。
  const level = params.monsterLevel ?? 0;
  const defense = mitigation(shares.get(params.skillId) ?? 1, element, mods,
    Math.floor(level / 2), Math.floor(level / 4), vulnerability, monsterStatuses.shadowStacks) *
    (monsterStatuses.totemArmorMs > 0 ? 0.75 : 1);

  // 對不死／Boss 加成
  const monsterInfo = params.expandedContent
    ? (getMonsterAttributes(params.monsterDefId) ?? getOriginalMonsterAttributes(params.monsterDefId))
    : getOriginalMonsterAttributes(params.monsterDefId);
  const isUndead = params.monsterUndead || monsterInfo?.race === MonsterRace.Undead || monsterInfo?.element === MonsterElement.Undead;
  if (isUndead || params.monsterIsBoss) {
    specialized += stats.bossUndeadMult - 1;
  }
  if (isUndead && hitFlags?.undeadMult) {
    specialized += hitFlags.undeadMult - 1;
  }

  // 對精英／Boss 加成
  if (params.monsterIsElite || params.monsterIsBoss) {
    specialized += stats.bossEliteMult - 1;
  } else if (hitFlags?.normalMult) {
    specialized += hitFlags.normalMult - 1;
  }

  const elemMult = mods?.element && mods.target?.element
    ? affinity(mods.element, mods.target)
    : elementalMultiplier(element, params.monsterDefId, Boolean(params.expandedContent));

  // 擴充卡片種族／屬性／體型攻擊乘區（RO 同類相加、不同類相乘；非擴充模式略過）
  if (params.expandedContent && params.expandedCardAttackModifiers?.length) {
    specialized += computeCardAttackMultiplier(params.expandedCardAttackModifiers, monsterInfo, true) - 1;
  }

  // 冰凍加傷
  if (hitFlags?.frozenBonus && monsterStatuses.freezeMs > 0) {
    specialized += hitFlags.frozenBonus;
  }

  // 靜止加傷
  if (derived.stillDmg > 0 && params.playerStill) {
    specialized += derived.stillDmg;
  }

  // 暴擊判定（含 blessCrit：有 Blessing 時普攻獲得額外暴擊率；擴充模式睡眠目標 +50% 被暴擊率）
  const blessCritBonus =
    params.isBasic && buffs.blessing > 0 ? (derived.ext['blessCrit'] ?? 0) : 0;
  const sleepCritBonus = params.expandedContent && monsterStatuses.sleepMs > 0 ? 0.5 : 0;
  const critChance =
    stats.critChance + buffs.crit + (hitFlags?.critBonus ?? 0) + blessCritBonus + sleepCritBonus;
  const roll = params.rng();
  const crit = roll < critChance;
  const critical = crit ? stats.critMult + buffs.trueSight + (hitFlags?.critDmg ?? 0) : 1;

  // 天賦 damageMult 鉤子群（19 個 ha.damageMult 鉤子彙總倍率）
  if (params.talentDamageMult !== undefined && params.talentDamageMult !== 1) {
    independent *= params.talentDamageMult;
  }

  // 非簡易模式下對 Boss 的技能倍率平衡（MQ / CQ）
  if (params.monsterIsBoss && !params.easyMode) {
    const jobScales = params.mvpJob ? MVP_SKILL_SCALES[params.mvpJob] : undefined;
    const bossScale = jobScales?.[params.skillId] ?? BOSS_SKILL_DAMAGE_SCALE[params.skillId] ??
      (params.isBasic && BOSS_BASIC_SCALED_JOBS.includes(params.playerJobId)
        ? BOSS_BASIC_SWORD_LINE_SCALE
        : undefined);
    if (bossScale !== undefined) {
      independent *= bossScale;
    }
  }

  const base = params.rawDamage * variance;
  const attackBonus = params.isBasic ? Math.max(0, (params.attackMultiplier ?? 1) - 1) : 0;
  const scaled = base * independent * critical * elemMult * specialized * defense;
  const baseAmount = Math.max(1, Math.round(scaled * additive));
  const amount = Math.max(1, Math.round(scaled * (additive + attackBonus)));
  const totalLifesteal = stats.lifesteal + buffs.lifesteal;
  const lifestealHeal = totalLifesteal > 0 ? baseAmount * totalLifesteal : 0;

  return {
    amount, crit, elementMult: elemMult, lifestealHeal,
    ...(amount > baseAmount && { damageBeforeOverflow: baseAmount }),
    ...(params.overflowRules && crit && { critTier: 1 }),
    ...(mods?.details && { sources: {
      refine, exalted, mastery: stats.masteryBonus ?? 0, ghost: stats.ghostBonus ?? 0,
      overflow: attackBonus, increased: mods.increased ?? 0, separate: mods.independent ?? 1,
    }, factors: {
      base, additive: additive + attackBonus, independent, critical, elemental: elemMult, specialized, mitigation: defense,
    } }),
  };
}

/** 提供受擊當下的屬性與護盾。真實傷害略過一般防禦判定。 */
export interface ComputePlayerHurtParams {
  readonly modifiers?: HitModifiers;
  readonly rawDamage: number;
  readonly trueDamage?: boolean;
  readonly attackerWeakFactor?: number;
  readonly stats: BattlePlayerStats;
  readonly buffs: ActiveBuffSnapshot;
  readonly shield: number;
  /** 啟用擴充內容（預設 false）：依攻擊怪物本體屬性與種族套用擴充卡片防禦減傷。 */
  readonly expandedContent?: boolean;
  /** 攻擊來源怪物 ID（原作怪物無獨立攻擊屬性欄位，擴充模式採該怪物之屬性／種族／體型）。 */
  readonly attackerDefId?: string;
  readonly expandedCardDefenseModifiers?: readonly CardDefenseModifier[];
  readonly rng: () => number;
}

/** 區分一般格擋、技能格擋與閃避，供呼叫端執行受擊反應。 */
export interface PlayerHurtResult {
  readonly factors?: DamageFactors;
  readonly dodged: boolean;
  readonly blocked: boolean;
  readonly guarded?: true;
  readonly shieldAbsorbed: number;
  readonly hpDamage: number;
  readonly consumedKaupe: boolean;
}

/** 計算怪物對玩家的最終傷害（對齊 `Co.hurtPlayer`） */
export function computeMonsterDamageToPlayer(params: ComputePlayerHurtParams): PlayerHurtResult {
  if (params.buffs.immune || params.rawDamage <= 0) {
    return { dodged: false, blocked: true, shieldAbsorbed: 0, hpDamage: 0, consumedKaupe: false };
  }

  // 凱巫佩（Kaupe）充能完全閃避
  if (!params.trueDamage && params.buffs.kaupeCharges > 0) {
    return { dodged: true, blocked: false, shieldAbsorbed: 0, hpDamage: 0, consumedKaupe: true };
  }

  // 自動防禦（Auto Guard）格擋
  if (!params.trueDamage && params.buffs.autoguard > 0 && params.rng() < params.buffs.autoguard) {
    return { dodged: false, blocked: true, guarded: true, shieldAbsorbed: 0, hpDamage: 0, consumedKaupe: false };
  }

  // 閃避判定（結合裝備／屬性 Flee 與 buff Flee）
  const combinedFlee =
    params.buffs.flee > 0
      ? 1 - (1 - params.stats.flee) * (1 - params.buffs.flee)
      : params.stats.flee;
  if (!params.trueDamage && params.rng() < combinedFlee) {
    return { dodged: true, blocked: false, shieldAbsorbed: 0, hpDamage: 0, consumedKaupe: false };
  }

  return resolveLandedHit(params);
}

/** 命中後先由護盾吸收原始傷害，剩餘再計入減傷，略過先前已消耗亂數的迴避判定。 */
function resolveLandedHit(params: ComputePlayerHurtParams): PlayerHurtResult {
  let dmg = params.rawDamage;
  if (params.attackerWeakFactor && params.attackerWeakFactor > 0) {
    dmg *= Math.max(0.1, 1 - params.attackerWeakFactor);
  }

  // 護盾直接扣減傷前的原始傷害（視為真實傷害）。只有護盾吸收不完的剩餘傷害才套用護甲與減傷。
  const shieldAbsorbed = Math.min(params.shield, dmg);
  const overflow = dmg - shieldAbsorbed;
  if (overflow <= 0 && shieldAbsorbed > 0) {
    return { dodged: false, blocked: false, shieldAbsorbed, hpDamage: 0, consumedKaupe: false };
  }

  let hpDamage: number;
  let factors: DamageFactors | undefined;
  if (params.trueDamage) {
    hpDamage = Math.max(1, Math.round(overflow));
  } else {
    const brace = params.buffs.brace;
    const drCap = Math.max(MAX_TOTAL_COMBAT_REDUCTION, brace);
    const totalDr = Math.min(
      drCap,
      params.stats.damageReduction + params.buffs.reduction + params.buffs.soulWard + brace,
    );
    const afterArmor = overflow - params.stats.armor - params.buffs.armor;
    const mods = params.modifiers;
    const attacker = params.expandedContent && params.attackerDefId
      ? getMonsterAttributes(params.attackerDefId) ?? getOriginalMonsterAttributes(params.attackerDefId)
      : undefined;
    const element = mods?.element ?? 'neutral';
    const elemental = mods?.target?.element ? affinity(element, mods.target) : 1;
    // 明示的招式屬性優先。舊攻擊依怪物本體判斷卡片抗性。種族與體型分開相乘。
    const cardElement = element === 'dark' ? 'shadow' : mods?.element ?? attacker?.element ?? 'neutral';
    let cardDefenseMult = 1;
    let cardResistance = params.stats.elementResists?.[element] ?? 0;
    if (params.expandedContent && params.expandedCardDefenseModifiers?.length) {
      const cards = params.expandedCardDefenseModifiers;
      if (attacker) cardDefenseMult = computeCardDefenseMultiplier(cards, { race: attacker.race, size: attacker.size });
      for (const card of cards) {
        if (card.kind === 'elementResist' && card.target === cardElement) cardResistance += card.value;
      }
    }
    const defense = mitigation(1, element, mods, params.stats.def, params.stats.mdef,
      0, 0, cardResistance, params.stats.ghostDefense) * (1 - totalDr) * cardDefenseMult;
    const additive = 1 + (mods?.increased ?? 0);
    const independent = mods?.independent ?? 1;
    const specialized = 1 + (mods?.specialized ?? 0);
    hpDamage = Math.max(1, Math.round(afterArmor * additive * independent * elemental * specialized * defense));
    if (mods?.details) factors = {
      base: afterArmor, additive, independent, critical: 1, elemental, specialized, mitigation: defense,
    };
  }

  return {
    dodged: false,
    blocked: false,
    ...(factors && { factors }),
    shieldAbsorbed,
    hpDamage,
    consumedKaupe: false,
  };
}

/** 命中怪物後套用異常狀態與持續傷害（DoT） */
export function applyHitStatuses(params: {
  readonly statuses: MutableMonsterStatuses;
  readonly hitDamage: number;
  readonly crit: boolean;
  readonly skillId: string;
  readonly hitFlags?: SkillHitFlags;
  readonly stats: BattlePlayerStats;
  readonly derived: BattleDerivedPower;
  readonly lowHp: boolean;
  readonly monsterIsBoss: boolean;
  /** 火球術 burnRamp 燃燒增傷倍率（來源：main-B5fPZH1M.js `ignite` `@546672`），預設 1。 */
  readonly rng: () => number;
}): { readonly knockForce: number } {
  const { statuses, hitFlags, stats, derived, hitDamage, crit, skillId, monsterIsBoss } = params;
  const dotMult = 1 + stats.dotDmg;

  // 控場狀態（Boss 免疫硬控）
  if (!monsterIsBoss) {
    if (hitFlags?.stun && hitFlags.stun > 0) {
      statuses.stunMs = Math.max(statuses.stunMs, hitFlags.stun * 1000);
    } else if (stats.stunChance > 0 && params.rng() < stats.stunChance) {
      statuses.stunMs = Math.max(statuses.stunMs, 1000);
    }
    if (crit && derived.critStun > 0) {
      statuses.stunMs = Math.max(statuses.stunMs, derived.critStun * 1000);
    }

    // 冰封之箭只在原生冰箭造成傷害時逐發判定。轉換箭不帶天賦命中標記。
    const chance = hitFlags?.['coldBoltFreezeChance'];
    const frozenBolt = skillId === 'coldbolt' && hitDamage > 0 && typeof chance === 'number' && params.rng() < chance;
    const freeze = Math.max(hitFlags?.freeze ?? 0, frozenBolt ? 1 : 0);
    if (freeze > 0) {
      statuses.freezeMs = Math.max(statuses.freezeMs, freeze * 1000);
      statuses.petrifyMs = 0;
    }

    if (stats.petrifyChance > 0 && params.rng() < stats.petrifyChance) {
      statuses.petrifyMs = Math.max(statuses.petrifyMs, 2500);
    }
  }

  // 緩速
  if (hitFlags?.slow && hitFlags.slow > 0) {
    const slowMs = (hitFlags.slowTime ?? 3) * 1000;
    statuses.slowMs = Math.max(statuses.slowMs, slowMs);
    statuses.slowFactor = Math.max(statuses.slowFactor, Math.min(0.65, hitFlags.slow));
  }

  // 易傷／標記
  if (hitFlags?.mark && hitFlags.mark > 0) {
    const markMs = (hitFlags.markTime ?? 5) * 1000;
    statuses.vulnMs = Math.max(statuses.vulnMs, markMs);
    statuses.vulnMult = Math.max(statuses.vulnMult, hitFlags.mark);
    statuses.markedMs = Math.max(statuses.markedMs, markMs);
  }

  // 弱化怪物攻擊力（支援 weak 與 weaken 兩鍵名）
  const weakVal = hitFlags?.weak ?? (typeof hitFlags?.['weaken'] === 'number' ? (hitFlags['weaken'] as number) : 0);
  const weakTime = hitFlags?.weakTime ?? (typeof hitFlags?.['weakenTime'] === 'number' ? (hitFlags['weakenTime'] as number) : 5);
  if (weakVal > 0) {
    statuses.weakMs = Math.max(statuses.weakMs, weakTime * 1000);
    statuses.weakFactor = Math.max(statuses.weakFactor, weakVal);
  }

  // 機率暈眩（mod.hit 的 stunChance）
  if (!monsterIsBoss && typeof hitFlags?.['stunChance'] === 'number' && hitFlags['stunChance'] > 0) {
    if (params.rng() < (hitFlags['stunChance'] as number)) {
      statuses.stunMs = Math.max(statuses.stunMs, (hitFlags.stun ?? 1.2) * 1000);
    }
  }

  // 流血
  const bleedRatio = (hitFlags?.bleed ?? 0) + (stats.lowHpBleed > 0 && params.lowHp ? stats.lowHpBleed : 0);
  const flatBleed = hitFlags?.bleedDps ? hitFlags.bleedDps * derived.powerMelee * dotMult : 0;
  if ((bleedRatio > 0 || flatBleed > 0) && hitDamage > 0) {
    const newDps = (hitDamage * bleedRatio * dotMult) / BLEED_DURATION_SEC + flatBleed;
    const layers = statuses.bleedLayers ??= [];
    layers.push({ source: skillId, dps: newDps, remainingMs: BLEED_DURATION_SEC * 1000, tickMs: 0 });
    refreshLayers(statuses, 'bleed', layers);
  }

  if (hitFlags?.burn && hitFlags.burn > 0 && hitDamage > 0) {
    const secs = hitFlags.burnTime ?? 3;
    const total = hitDamage * hitFlags.burn * dotMult;
    applyBurn(statuses, skillId, total / secs, secs * 1000);
  }

  if ((hitFlags?.poison && hitFlags.poison > 0) || (hitFlags?.poisonDps && hitFlags.poisonDps > 0)) {
    const maxStacks = Math.max(1, 3 + Math.floor(stats.poisonStack));
    const durSecs = (4 + stats.poisonTime);
    const addDps =
      ((hitFlags.poisonDps ?? hitDamage * (hitFlags.poison ?? 0.25)) *
        (1 + stats.poisonDmg) *
        dotMult *
        derived.poisonIntX) /
      durSecs;
    accumulatePoison(statuses, skillId, addDps, durSecs * 1000, maxStacks);
  }

  return { knockForce: hitFlags?.knock ?? 0 };
}

/** 記錄單次持續傷害的技能來源及可回復的生命值。 */
export interface DotTickDamage {
  readonly status: 'poison' | 'burn' | 'bleed';
  readonly skillId: string;
  readonly amount: number;
  readonly crit: boolean;
  readonly bleedHeal: number;
}

/** 原地壓縮到期層，僅結算存活時間內的完整週期。舊存檔沒有分層資料時交由摘要計時。 */
function tickLayers(
  statuses: MutableMonsterStatuses, kind: 'poison' | 'bleed', dt: number,
  multiplier: number, steal: number, ticks: DotTickDamage[], rate = 1,
): boolean {
  const layers = kind === 'poison' ? statuses.poisonLayers : statuses.bleedLayers;
  if (!layers?.length) return false;
  const interval = DOT_TICK_INTERVAL_SEC * 1000;
  let retained = 0;
  for (const layer of layers) {
    layer.tickMs += Math.min(dt, layer.remainingMs) * rate;
    layer.remainingMs -= dt;
    while (layer.tickMs >= interval) {
      layer.tickMs -= interval;
      if (layer.prepaidTick) {
        delete layer.prepaidTick;
        continue;
      }
      const amount = Math.max(1, Math.round(layer.dps * DOT_TICK_INTERVAL_SEC * multiplier));
      ticks.push({ status: kind, skillId: layer.source, amount, crit: false, bleedHeal: amount * steal });
    }
    if (layer.remainingMs > 0) layers[retained++] = layer;
  }
  if (retained !== layers.length) {
    layers.length = retained;
    refreshLayers(statuses, kind, layers);
  } else {
    statuses[kind === 'poison' ? 'poisonMs' : 'bleedMs'] -= dt;
  }
  return true;
}

/** 推進怪物異常狀態計時與 0.5 秒 DoT 結算（對齊 `Co.updateEnemies`） */
export function tickMonsterStatuses(params: {
  readonly statuses: MutableMonsterStatuses;
  readonly dtMs: number;
  readonly stats: BattlePlayerStats;
  readonly derived: BattleDerivedPower;
  readonly buffs: ActiveBuffSnapshot;
  readonly monsterIsBoss: boolean;
  readonly easyMode: boolean;
  readonly holdDots?: boolean;
  /** 保留持續傷害原有的一階暴擊基礎。 */
  readonly venom?: { readonly tickRate: number; readonly criticalEfficiency: number };
  readonly burnCritAdjustment?: number;
  readonly rng: () => number;
}): DotTickDamage[] {
  const { statuses, dtMs, stats, derived, buffs, monsterIsBoss, easyMode, rng } = params;
  const ticks: DotTickDamage[] = [];
  const tickIntervalMs = DOT_TICK_INTERVAL_SEC * 1000;

  // 倒數所有狀態時間
  statuses.stunMs = Math.max(0, statuses.stunMs - dtMs);
  statuses.blindMs = Math.max(0, statuses.blindMs - dtMs);
  statuses.freezeMs = Math.max(0, statuses.freezeMs - dtMs);
  statuses.petrifyMs = Math.max(0, statuses.petrifyMs - dtMs);
  statuses.sleepMs = Math.max(0, statuses.sleepMs - dtMs);
  statuses.curseMs = Math.max(0, statuses.curseMs - dtMs);
  statuses.silenceMs = Math.max(0, statuses.silenceMs - dtMs);
  if (statuses.chillMs) statuses.chillMs = Math.max(0, statuses.chillMs - dtMs);
  statuses.slowMs = Math.max(0, statuses.slowMs - dtMs);
  if (statuses.slowMs <= 0) statuses.slowFactor = 0;
  statuses.vulnMs = Math.max(0, statuses.vulnMs - dtMs);
  if (statuses.vulnMs <= 0) statuses.vulnMult = 0;
  statuses.markedMs = Math.max(0, statuses.markedMs - dtMs);
  statuses.totemArmorMs = Math.max(0, statuses.totemArmorMs - dtMs);
  statuses.revengeMs = Math.max(0, statuses.revengeMs - dtMs);
  statuses.weakMs = Math.max(0, statuses.weakMs - dtMs);
  if (statuses.weakMs <= 0) statuses.weakFactor = 0;
  statuses.signumMs = Math.max(0, statuses.signumMs - dtMs);
  if (statuses.signumMs <= 0) {
    statuses.signumValue = 0;
    statuses.signumBurst = 0;
  }
  statuses.preyMs = Math.max(0, statuses.preyMs - dtMs);
  statuses.meltForMammoMs = Math.max(0, statuses.meltForMammoMs - dtMs);
  statuses.meltForBasicMs = Math.max(0, statuses.meltForBasicMs - dtMs);
  statuses.detectMarkMs = Math.max(0, statuses.detectMarkMs - dtMs);
  if (statuses.detectMarkMs <= 0) statuses.detectMarkValue = 0;
  statuses.vendMarkMs = Math.max(0, statuses.vendMarkMs - dtMs);
  statuses.zenyMarkMs = Math.max(0, statuses.zenyMarkMs - dtMs);

  if (params.holdDots) return ticks;

  const poisonMult = (1 + stats.poisonVuln) * (monsterIsBoss && !easyMode ? BOSS_POISON_MULT : 1);
  if (statuses.poisonMs > 0 && !tickLayers(statuses, 'poison', dtMs, poisonMult, 0, ticks, params.venom?.tickRate)) {
    statuses.poisonMs = Math.max(0, statuses.poisonMs - dtMs);
    statuses.poisonTickMs += dtMs * (params.venom?.tickRate ?? 1);
    if (statuses.poisonTickMs >= tickIntervalMs) {
      statuses.poisonTickMs -= tickIntervalMs;
      let dmg = Math.max(
        1,
        Math.round(statuses.poisonDps * DOT_TICK_INTERVAL_SEC * (1 + stats.poisonVuln)),
      );
      if (monsterIsBoss && !easyMode) {
        dmg = Math.max(1, Math.round(dmg * BOSS_POISON_MULT));
      }
      ticks.push({ status: 'poison', skillId: statuses.poisonSrc, amount: dmg, crit: false, bleedHeal: 0 });
    }
    if (statuses.poisonMs <= 0) {
      statuses.poisonDps = 0;
      statuses.poisonStacks = 0;
      statuses.poisonTickMs = 0;
      statuses.poisonBySource = {};
    }
  }

  // 2. 流血 DoT
  if (statuses.bleedMs > 0 && !tickLayers(statuses, 'bleed', dtMs, 1, derived.bleedLifesteal, ticks)) {
    statuses.bleedMs = Math.max(0, statuses.bleedMs - dtMs);
    statuses.bleedTickMs += dtMs;
    if (statuses.bleedTickMs >= tickIntervalMs) {
      statuses.bleedTickMs -= tickIntervalMs;
      const dmg = Math.max(1, Math.round(statuses.bleedDps * DOT_TICK_INTERVAL_SEC));
      const bleedHeal = derived.bleedLifesteal > 0 ? dmg * derived.bleedLifesteal : 0;
      ticks.push({ status: 'bleed', skillId: statuses.bleedSrc, amount: dmg, crit: false, bleedHeal });
    }
    if (statuses.bleedMs <= 0) {
      statuses.bleedDps = 0;
      statuses.bleedTickMs = 0;
    }
  }

  // 3. 燃燒 DoT
  if (statuses.burnMs > 0) {
    statuses.burnTickMs += Math.min(dtMs, statuses.burnMs);
    statuses.burnMs = Math.max(0, statuses.burnMs - dtMs);
    while (statuses.burnTickMs >= tickIntervalMs) {
      statuses.burnTickMs -= tickIntervalMs;
      const crit = !params.venom && derived.burnCrit > 0 && rng() < stats.critChance + buffs.crit;
      const dmg = Math.max(
        1,
        Math.round(statuses.burnDps * DOT_TICK_INTERVAL_SEC * (crit ? stats.critMult + (params.burnCritAdjustment ?? 0) : 1)),
      );
      ticks.push({ status: 'burn', skillId: statuses.burnSrc, amount: dmg, crit, bleedHeal: 0 });
    }
    if (statuses.burnMs <= 0) {
      statuses.burnDps = 0;
      statuses.burnTickMs = 0;
    }
  }

  // 燃燒也只判定一次暴擊。暴傷效率只作用於超過基礎傷害的部分。
  if (params.venom) {
    for (const [index, tick] of ticks.entries()) {
      if (rng() >= stats.critChance + buffs.crit) continue;
      const bonus = Math.max(0, stats.critMult - 1) * params.venom.criticalEfficiency;
      ticks[index] = { ...tick, amount: Math.round(tick.amount * (1 + bonus)), crit: true };
    }
  }
  return ticks;
}
