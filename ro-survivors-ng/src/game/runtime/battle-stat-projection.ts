import type { SkillTooltipStat } from '../skills/skill-tooltip-stats';
import { expeditionAttack, sharedRunSkillPeers } from '../skills/skill-modifiers';
import { PSI_MANTLE_DURATION_MS, PSI_MANTLE_SHIELD } from '../skills/casts/mage/psi-mantle';
import type { BattleSkillUpgradeEntry } from '../skills/skill-state';
import { AGI_HASTE_PER_POINT } from '../combat/combat.constants';
import { hasteFactor } from '../combat/cast-time';
import { BattlePickerChoiceKind, type BattlePickerChoice, type PickerEffectPreview } from '../progression/picker-state';
import type { BattlePlayerStats, BattleStatBreakdownRow } from '../characters/stats/stats.types';
import { EMPTY_BUFF_SNAPSHOT } from '../combat/damage-pipeline';
import type { PassiveProgress } from '../characters/stats/passive-upgrade';
import type { ComputedBattleStats, ComputeStatsInput } from '../characters/stats/compute-battle-stats';
import { projectBattleStats, adjustedHp } from '../characters/stats/battle-stat-projection';
import { buildBattleStatBreakdown, computeStatStages } from '../characters/stats/battle-stat-breakdown';
import {
  activeSkillTiming,
  applySkillUpgrade,
  boltCastId,
  basicAttackOverflowForStats,
  getActiveSkillSpec,
  computeEffectiveSkillMod,
  createRuntimeSkillSlot,
  sharedSkillUpgrades,
  skillTooltipStats,
} from '../skills/skill-executor';
import { buildAttackSpeedRow, attacksPerSecondFromIntervalMs, type AttackSpeedRow } from '../combat/attack-speed';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { commonTalents, talentBranchFits } from '../progression/talent-cards';
import { talentCardText } from '../talents/talent-text-keys';
import { roomTrackLoadout, roomTrackTiming } from './room-tracks';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleStatProjection = Pick<BattleSimulationContext,
  | 'buildSkillHost' | 'calculateStats' | 'cheat' | 'chooseRunItem' | 'config' | 'derived' | 'difficulty' | 'endless'
  | 'expandedContent' | 'getBuffSnapshot' | 'getSkillTooltipStats' | 'hp'
  | 'level' | 'loadout' | 'multiTargetRules' | 'nextPassiveBonuses' | 'overflowRules' | 'passives'
  | 'playerRunCardBonuses' | 'resolveRunItemSlot' | 'runItemSlots' | 'secondJobSkillRules'
  | 'skillLevelAffixRules' | 'skills' | 'stats' | 'toItemKeyedRunItems'
>;

const convertedProjections = new WeakMap<ComputedBattleStats['derived'], ComputedBattleStats>();

/** 取得這次屬性重算保存的無天賦數值，供冰霜轉換施放與延遲命中使用。 */
export function convertedBoltStats(derived: ComputedBattleStats['derived']): ComputedBattleStats | undefined {
  return convertedProjections.get(derived);
}

/** 讀取目前技能、角色數值和增益。查詢不推進模擬。 */
export function getSkillTooltipStats(this: BattleStatProjection, id: string): ReturnType<typeof skillTooltipStats> {
  const slot = this.skills.find((skill) => skill.id === id);
  const { stats, derived } = boltCastId(id, this.derived) !== id ? convertedBoltStats(this.derived) ?? this : this;
  const info = slot && skillTooltipStats(
    slot, this.skills, stats, derived, this.getBuffSnapshot(), this.difficulty.easy === 1,
    { expeditionAgi: this.config.phasedSkills ? stats.agi : undefined, overflowRules: this.overflowRules, multiTargetRules: this.multiTargetRules,
      combatBalanceRules: this.config.combatBalanceRules },
  );
  const current = info && id === 'psi_mantle' ? withPsiMantleShield(info, this.stats) : info;
  if (!current || !slot || !this.config.roomTrial) return current;
  const track = roomTrackLoadout(this.skills)?.get(slot);
  if (!track) return current;
  // 投射數、目標數、範圍和元素箭發數已在 slot.mods，只有出手後才套用的計時需要補算。
  const raw = activeSkillTiming(slot, this.buildSkillHost(this.getBuffSnapshot()));
  if (!raw) return current;
  const adjusted = roomTrackTiming(track, raw);
  return {
    ...current, cooldownMs: adjusted.intervalMs,
    castSeconds: track.afterHit ? 0 : adjusted.castMs / 1000,
    beforeTrack: { cooldownMs: raw.actionMs + raw.cooldownMs, castSeconds: raw.castMs / 1000 },
  };
}

/** 能量外套的「持續時間成長」實際放大的是護盾量，持續時間本身固定；改列實際數值，不顯示百分比加成。 */
function withPsiMantleShield<T extends { readonly detail: readonly SkillTooltipStat[] }>(
  info: T, stats: { readonly int: number; readonly maxHp: number },
): T {
  const bonus = info.detail.find((row) => row.labelKey === 'skill.tooltip.duration' && 'value' in row && row.format === 'modifier');
  const durationFactor = 1 + (bonus && 'value' in bonus ? bonus.value : 0);
  const { intFactor, maxHpFactor, minShield } = PSI_MANTLE_SHIELD;
  const shield = Math.max(minShield, Math.round((stats.int * intFactor + stats.maxHp * maxHpFactor) * durationFactor));
  return {
    ...info,
    detail: [
      ...info.detail.filter((row) => row.labelKey !== 'skill.tooltip.duration'),
      { labelKey: 'skill.tooltip.shieldAmount', value: shield },
      { labelKey: 'skill.tooltip.duration', value: PSI_MANTLE_DURATION_MS / 1000, format: 'seconds' },
    ],
  };
}

/** 用正式技能及角色規則預算單張卡。預覽不改動技能歷程、道具槽或隨機狀態。 */
export function previewPickerChoice(this: BattleStatProjection, choice: BattlePickerChoice): PickerEffectPreview | undefined {
  const { targetId, kind, amount, aspect, rarity } = choice;
  const before = { stats: this.stats, derived: this.derived };
  if (kind === BattlePickerChoiceKind.Passive) {
    const next = this.nextPassiveBonuses(choice);
    if (!next) return undefined;
    return { player: {
      before,
      after: this.calculateStats({ ...this.passives, [targetId]: next }),
      runCardsBefore: this.playerRunCardBonuses(),
    } };
  }
  if (kind === BattlePickerChoiceKind.RunItem) {
    const slotId = this.resolveRunItemSlot(choice.descriptionKey, targetId);
    if (!slotId) return undefined;
    const slots = new Map(this.runItemSlots);
    this.chooseRunItem(slotId, targetId, amount ?? 0.1, rarity, slots);
    return { player: {
      before,
      after: this.calculateStats(this.passives, slots),
      runCardsBefore: this.playerRunCardBonuses(),
    } };
  }

  const slot = this.skills.find((skill) => skill.id === targetId);
  if (kind === BattlePickerChoiceKind.NewSkill || kind === BattlePickerChoiceKind.UpgradeSkill) {
    if (!slot && kind !== BattlePickerChoiceKind.NewSkill) return undefined;
    const projected = slot ? { ...slot, history: [...slot.history] } : createRuntimeSkillSlot(targetId, false);
    if (kind === BattlePickerChoiceKind.UpgradeSkill && aspect && amount !== undefined) {
      applySkillUpgrade(projected, { aspect, amount, rarity, extraTargets: choice.extraTargets, extraCd: choice.extraCd, levels: choice.levels, effect: choice.effect });
    }
    const skills = slot ? this.skills.map((skill) => skill === slot ? projected : skill) : [...this.skills, projected];
    const after = boltCastId(targetId, this.derived) !== targetId ? convertedBoltStats(this.derived) ?? before : before;
    const modified = skillTooltipStats(projected, skills, after.stats, after.derived, this.getBuffSnapshot(),
      this.difficulty.easy === 1, { expeditionAgi: this.config.phasedSkills ? after.stats.agi : undefined, overflowRules: this.overflowRules, multiTargetRules: this.multiTargetRules, combatBalanceRules: this.config.combatBalanceRules });
    if (modified) {
      const skill = { before: this.getSkillTooltipStats(targetId), after: targetId === 'psi_mantle' ? withPsiMantleShield(modified, after.stats) : modified };
      return { skill };
    }
  }
  return undefined;
}

/** 共用開局規則與單局狀態，讓屬性分項採用與實際結算相同的版本旗標。 */
function statInputs(
  host: BattleStatProjection, passives = host.passives, slots = host.runItemSlots,
): ComputeStatsInput {
  return {
    character: host.config.character,
    stash: host.config.stash,
    pets: host.config.pets,
    achievementProgress: host.config.achievementProgress,
    activePerks: host.config.activePerks,
    runLevel: host.level,
    passives,
    runItems: host.toItemKeyedRunItems(slots),
    agiDexBuff: host.getBuffSnapshot().agiDex,
    overflowRules: host.overflowRules,
    forgeSkillRules: host.config.forgeSkillRules,
    skillLevelAffixRules: host.skillLevelAffixRules,
    easyMode: host.difficulty.easy === 1,
    expandedContent: host.expandedContent,
    secondJobSkillRules: host.secondJobSkillRules,
    standaloneBalanceRules: host.config.standaloneBalanceRules,
    combatBalanceRules: !!host.config.combatBalanceRules,
  };
}

/** 以同一套規則計算正式戰鬥或預覽的角色數值。 */
export function calculateStats(
  this: BattleStatProjection,
  passives: Readonly<Record<string, PassiveProgress>> = this.passives,
  slots = this.runItemSlots,
): ComputedBattleStats {
  const computed = projectBattleStats(
    statInputs(this, passives, slots), this.endless?.towerUps, this.cheat,
  );
  if (!this.config.talentGrowthRules) return computed;
  const { agi, vit, luk } = computed.stats;
  const { mastery = 0, precision = 0, ferocity = 0 } = this.config.expeditionPlan ?? {};
  const stats = mastery || precision || ferocity ? {
    ...computed.stats, masteryBonus: mastery * 0.05, critChance: computed.stats.critChance + precision * 0.02,
    critMult: computed.stats.critMult + ferocity * 0.1,
  } : computed.stats;
  return { ...computed, stats, derived: { ...computed.derived, scalingStats: { agi, vit, luk } } };
}

/** 更新實際屬性，並按最大生命值的變動調整剩餘生命。 */
export function recomputeStats(this: BattleStatProjection, initial: boolean): void {
  const prevMaxHp = initial ? 0 : this.stats?.maxHp ?? 0;
  const computed = this.calculateStats();
  this.stats = computed.stats;
  this.derived = computed.derived;
  this.loadout = computed.loadout;
  if (computed.derived.ext['allColdBolt']) {
    const input = statInputs(this);
    const clean = projectBattleStats({ ...input, character: { ...input.character, talents: {} } },
      this.endless?.towerUps, this.cheat);
    const { agi, vit, luk } = clean.stats;
    convertedProjections.set(computed.derived, { ...clean, derived: { ...clean.derived,
      ...(this.config.talentGrowthRules && { scalingStats: { agi, vit, luk } }),
      ext: { ...clean.derived.ext, allColdBolt: 1 },
    } });
  }

  if (!initial) this.hp = adjustedHp(this.hp, prevMaxHp, this.stats.maxHp);
}

/**
 * 整理角色資訊視窗的四欄分項（角色自帶／裝備加成／局內加成／總計）。
 *
 * 以戰鬥實際使用的 `this.stats` 當總計，因此無盡之塔強化與神祇修正造成的差額
 * 會落在局內欄，畫面上的總計永遠等於戰鬥真正套用的數值。
 */
export function statBreakdown(this: BattleStatProjection): readonly BattleStatBreakdownRow[] {
  return buildBattleStatBreakdown({
    ...statInputs(this),
    battleStats: this.stats,
  });
}

/**
 * 角色資訊視窗的攻擊速度分項。
 *
 * 以普攻間隔換算 ASPD：角色自帶與裝備階段重跑 `computeBattleStats()`，
 * 總計直接取戰鬥實際使用的普攻間隔，因此畫面顯示的 ASPD 就是戰鬥值。
 * 沒有普攻槽或未啟用溢出規則時回傳 null。
 */
export function attackSpeedBreakdown(this: BattleStatProjection, stages?: ReturnType<typeof computeStatStages>): {
    readonly row: AttackSpeedRow;
    readonly baseAttacksPerSecond: number;
    readonly attacksPerSecond: number;
    /** 逾時普攻換來的傷害倍率；未溢出時省略。 */
    readonly overflowDamageMultiplier?: number;
  } | null {
  const basic = this.skills.find((slot) => slot.isBasic);
  const spec = basic ? getActiveSkillSpec(basic.id) : undefined;
  if (!basic || !spec || !this.overflowRules) return null;

  const { baseOnly, withGear } = stages ?? computeStatStages(statInputs(this));

  const buffs = this.getBuffSnapshot();
  const { up } = sharedSkillUpgrades(basic, this.skills, this.derived);
  /** 各階段都套用技能修飾，只有實戰總值包含臨時增益。 */
  const overflowFor = (stats: BattlePlayerStats, withBuffs: boolean) => {
    const { cdBonus } = computeEffectiveSkillMod(basic, spec, stats, this.derived, this.difficulty.easy === 1, up);
    const active = withBuffs ? buffs : EMPTY_BUFF_SNAPSHOT;
    return this.config.phasedSkills ? expeditionAttack(stats.agi, stats, active, cdBonus, true)
      : basicAttackOverflowForStats(spec, stats, active, cdBonus);
  };

  // 角色自帶＝武器基礎攻速再加上自身 AGI 的加速；
  // 裝備欄取「有裝備」相對「無裝備」的差（含裝備 AGI 與冷卻縮減），
  // 其餘加速（天賦、等級、升級卡、料理、祝福、臨時增益）都算在局內加成欄。
  const selfInterval = this.config.phasedSkills
    ? expeditionAttack(baseOnly.agi, baseOnly, EMPTY_BUFF_SNAPSHOT, 0, false).cooldownMs
    : 1000 * spec.cdBase * hasteFactor(AGI_HASTE_PER_POINT * baseOnly.agi);
  const unmounted = overflowFor(baseOnly, false);
  const gear = overflowFor(withGear, false);
  const total = overflowFor(this.stats, true);
  return {
    row: buildAttackSpeedRow(selfInterval, unmounted.cooldownMs, gear.cooldownMs, total.cooldownMs),
    baseAttacksPerSecond: attacksPerSecondFromIntervalMs(selfInterval),
    attacksPerSecond: attacksPerSecondFromIntervalMs(total.cooldownMs),
    ...(total.damageMultiplier > 1 && { overflowDamageMultiplier: total.damageMultiplier }),
  };
}

/** 同次面板取樣共用角色與配裝分項，不跨幀保留可變狀態。 */
export function statWindowBreakdown(this: BattleStatProjection) {
  const input = statInputs(this);
  const stages = computeStatStages(input);
  const host = this.buildSkillHost(this.getBuffSnapshot());
  return {
    damage: { ...this.loadout.damageSources, total: this.stats.damageMult },
    rows: buildBattleStatBreakdown({ ...input, battleStats: this.stats }, stages),
    timings: this.skills.flatMap(slot => {
      const timing = activeSkillTiming(slot, host);
      return timing ? [{ id: slot.id, ...timing }] : [];
    }),
    speed: attackSpeedBreakdown.call(this, stages),
  };
}

/** 導管類天賦共享來的強化，依來源技能分開。 */
export interface SharedSkillUpgradeGroup {
  /** 強化原本所屬的技能。 */
  readonly skillId: string;
  /** 促成共享的天賦名稱鍵；找不到時省略。 */
  readonly talentNameKey?: string;
  readonly history: readonly BattleSkillUpgradeEntry[];
  readonly damage: number;
}

const BOLT_ORDER = ['firebolt', 'coldbolt', 'lightning'] as const;

/** 導管類天賦共享給這招的其他箭術強化（歷程與傷害加成）。查詢不推進模擬。 */
export function getSharedSkillUpgrades(this: BattleStatProjection, skillId: string): {
  readonly history: BattleSkillUpgradeEntry[]; readonly damage: number; readonly groups: SharedSkillUpgradeGroup[];
} {
  const slot = this.skills.find((skill) => skill.id === skillId);
  const peers = slot ? sharedRunSkillPeers(slot, this.skills, this.derived) : [];
  // 找出讓這招共享的天賦：冰系全體共享，或對應本招元素的導管。
  const bit = 1 << Math.max(0, BOLT_ORDER.findIndex((id) => id === skillId));
  let talentNameKey: string | undefined;
  for (const id of Object.keys(this.config.expeditionPlan?.pickedTalents ?? {})) {
    const stat = TALENT_CATALOG[id]?.statPerRank;
    if (!stat) continue;
    if (stat['allColdBolt'] || ((stat['boltConduit'] ?? 0) & bit)) { talentNameKey = TALENT_CATALOG[id]!.nameKey; break; }
  }
  const groups = peers.map((peer) => ({
    skillId: peer.id, ...(talentNameKey && { talentNameKey }), history: peer.history, damage: peer.mods.dmg,
  }));
  return { history: peers.flatMap((peer) => peer.history), damage: peers.reduce((sum, peer) => sum + peer.mods.dmg, 0), groups };
}

/** 技能提示列出的已選天賦。 */
export interface SkillTalentInfo {
  readonly id: string;
  readonly nameKey: string;
  readonly descriptionKey: string;
  /** 通用天賦可重複取得，這裡是已取得次數。 */
  readonly count?: number;
}

/**
 * 列出本局已取得、且作用在指定技能上的天賦。查詢不推進模擬。
 * 沒有綁定單一技能的天賦（職業被動、通用天賦）一律列在普攻的技能資訊裡，否則玩家在任何提示都看不到。
 * 元素類天賦（elem:）列在同元素的主動技能上。
 */
export function getSkillTalents(this: BattleStatProjection, skillId: string): SkillTalentInfo[] {
  const plan = this.config.expeditionPlan;
  const picked = plan?.pickedTalents;
  const result: SkillTalentInfo[] = [];
  const isBasic = skillId === this.loadout.basicSkillId;
  const converted = boltCastId(skillId, this.derived) !== skillId;
  for (const id of Object.keys(picked ?? {})) {
    const node = TALENT_CATALOG[id];
    if (!node) continue;
    if (converted) {
      if (node.statPerRank?.['allColdBolt']) result.push({ id, nameKey: node.nameKey, descriptionKey: talentCardText(node) });
      continue;
    }
    const target = node.mod?.skill ?? node.learn ?? node.start?.skill;
    // 依名稱（指定單一技能）或標籤比對；沒指定技能的通用天賦也列在普攻。
    const known = !target || target.startsWith('elem:') || !!ACTIVE_SKILL_SPECS[target];
    const mine = known ? (!target && isBasic) || talentBranchFits(id, skillId) : isBasic;
    if (mine) result.push({ id, nameKey: node.nameKey, descriptionKey: talentCardText(node) });
  }
  if (isBasic && plan) {
    for (const id of commonTalents) {
      if (plan[id]) result.push({ id, nameKey: 'talent.pool.' + id, descriptionKey: 'talent.pool.' + id + 'Effect', count: plan[id] });
    }
  }
  return result;
}
