import { AGI_HASTE_PER_POINT, hasteFactor } from '@entities/character';
import { applyTowerUpgradesToStats } from '../endless-tower';
import {
  BattlePickerChoiceKind,
  type BattlePickerChoice,
  type BattlePlayerStats,
  type BattleStatBreakdownRow,
  type PickerEffectPreview,
} from '../battle-state';
import { EMPTY_BUFF_SNAPSHOT } from '../combat/damage-pipeline';
import { type PassiveProgress } from '../progression/passive-upgrade';
import { type ComputedBattleStats, computeBattleStats } from '../player/player-init';
import { buildBattleStatBreakdown, computeStatStages } from '../battle-stat-breakdown';
import {
  applySkillUpgrade,
  basicAttackOverflowForStats,
  getActiveSkillSpec,
  computeEffectiveSkillMod,
  createRuntimeSkillSlot,
  sharedSkillUpgrades,
  skillTooltipStats,
} from '../skills/skill-executor';
import { buildAttackSpeedRow, attacksPerSecondFromIntervalMs, type AttackSpeedRow } from '../combat/attack-speed';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleStatProjection = Pick<BattleSimulationContext,
  | 'calculateStats' | 'cheat' | 'chooseRunItem' | 'config' | 'derived' | 'difficulty' | 'endless'
  | 'expandedContent' | 'getBuffSnapshot' | 'getSkillDeityEntry' | 'getSkillTooltipStats' | 'hp'
  | 'level' | 'loadout' | 'multiTargetRules' | 'nextPassiveBonuses' | 'overflowRules' | 'passives'
  | 'playerRunCardBonuses' | 'resolveRunItemSlot' | 'runItemSlots' | 'secondJobSkillRules' | 'skillDeitySlot'
  | 'skillLevelAffixRules' | 'skills' | 'stats' | 'statsWithSkillDeity' | 'syncSkillDeity' | 'toItemKeyedRunItems'
>;

/** 讀取目前技能、角色數值和增益。查詢不推進模擬。 */
export function getSkillTooltipStats(this: BattleStatProjection, id: string): ReturnType<typeof skillTooltipStats> {
  const slot = this.skills.find((skill) => skill.id === id);
  return slot && skillTooltipStats(
    slot, this.skills, this.stats, this.derived, this.getBuffSnapshot(), this.difficulty.easy === 1,
    { overflowRules: this.overflowRules, multiTargetRules: this.multiTargetRules },
  );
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
  if (kind === BattlePickerChoiceKind.NewSkill || kind === BattlePickerChoiceKind.UpgradeSkill || kind === BattlePickerChoiceKind.Deity) {
    if (!slot && kind !== BattlePickerChoiceKind.NewSkill) return undefined;
    const projected = slot ? { ...slot, history: [...slot.history] } : createRuntimeSkillSlot(targetId, false);
    if (kind === BattlePickerChoiceKind.UpgradeSkill && aspect && amount !== undefined) {
      applySkillUpgrade(projected, { aspect, amount, rarity });
    }
    const skills = slot ? this.skills.map((skill) => skill === slot ? projected : skill) : [...this.skills, projected];
    const after = kind === BattlePickerChoiceKind.Deity
      ? this.calculateStats(this.passives, new Map(this.runItemSlots).set('skill', this.skillDeitySlot(targetId)))
      : before;
    const modified = skillTooltipStats(projected, skills, after.stats, after.derived, this.getBuffSnapshot(),
      this.difficulty.easy === 1, { overflowRules: this.overflowRules, multiTargetRules: this.multiTargetRules });
    if (modified) return { skill: { before: this.getSkillTooltipStats(targetId), after: modified } };
  }
  return undefined;
}

/** 以同一套規則計算正式戰鬥或預覽的角色數值。 */
export function calculateStats(
  this: BattleStatProjection,
  passives: Readonly<Record<string, PassiveProgress>> = this.passives,
    slots = this.runItemSlots,
  ): ComputedBattleStats {
  const computed = computeBattleStats({
    character: this.cheat?.attributes ? {
      ...this.config.character, stats: { ...this.config.character.stats, ...this.cheat.attributes },
    } : this.config.character,
    stash: this.config.stash,
    pets: this.config.pets,
    achievementProgress: this.config.achievementProgress,
    activePerks: this.config.activePerks,
    runLevel: this.level,
    passives,
    runItems: this.toItemKeyedRunItems(slots),
    agiDexBuff: this.getBuffSnapshot().agiDex,
    overflowRules: this.overflowRules,
    forgeSkillRules: this.config.forgeSkillRules,
    legacyStarTide: this.config.legacyStarTide,
    skillLevelAffixRules: this.skillLevelAffixRules,
    easyMode: this.difficulty.easy === 1,
    expandedContent: this.expandedContent,
    secondJobSkillRules: this.secondJobSkillRules,
    standaloneBalanceRules: this.config.standaloneBalanceRules,
  });
  const baseStats = this.endless
    ? applyTowerUpgradesToStats(computed.stats, this.endless.towerUps)
    : computed.stats;
  const stats = this.cheat ? {
    ...baseStats, critChance: this.cheat.crit ?? baseStats.critChance,
    doubleChance: this.cheat.double ?? baseStats.doubleChance,
  } : baseStats;
  const entry = this.getSkillDeityEntry(slots);
  return {
    ...computed,
    ...(entry ? this.statsWithSkillDeity({ stats, derived: computed.derived }, entry.item, entry.vals.length) : { stats }),
  };
}

/** 更新實際屬性，並按最大生命值的變動調整剩餘生命。 */
export function recomputeStats(this: BattleStatProjection, initial: boolean): void {
  const prevMaxHp = initial ? 0 : this.stats?.maxHp ?? 0;
  this.syncSkillDeity();
  const computed = this.calculateStats();
  this.stats = computed.stats;
  this.derived = computed.derived;
  this.loadout = computed.loadout;

  if (!initial && prevMaxHp > 0) {
    if (this.stats.maxHp > prevMaxHp) {
      this.hp += this.stats.maxHp - prevMaxHp;
    }
    this.hp = Math.min(this.hp, this.stats.maxHp);
  }
}

/**
   * 整理角色資訊視窗的四欄分項（角色自帶／裝備加成／局內加成／總計）。
   *
   * 以戰鬥實際使用的 `this.stats` 當總計，因此無盡之塔強化與神祇修正造成的差額
   * 會落在局內欄，畫面上的總計永遠等於戰鬥真正套用的數值。
   */
export function statBreakdown(this: BattleStatProjection): readonly BattleStatBreakdownRow[] {
  return buildBattleStatBreakdown({
    character: this.config.character,
    stash: this.config.stash,
    pets: this.config.pets,
    achievementProgress: this.config.achievementProgress,
    activePerks: this.config.activePerks,
    runLevel: this.level,
    passives: this.passives,
    runItems: this.toItemKeyedRunItems(),
    agiDexBuff: this.getBuffSnapshot().agiDex,
    overflowRules: this.overflowRules,
    easyMode: this.difficulty.easy === 1,
    expandedContent: this.expandedContent,
    battleStats: this.stats,
  });
}

/**
   * 角色資訊視窗的攻擊速度分項（使用者 2026-12-09）。
   *
   * 以普攻間隔換算 ASPD：角色自帶與裝備階段重跑 `computeBattleStats()`，
   * 總計直接取戰鬥實際使用的普攻間隔，因此畫面顯示的 ASPD 就是戰鬥值。
   * 沒有普攻槽或未啟用溢出規則時回傳 null。
   */
export function attackSpeedBreakdown(this: BattleStatProjection): {
    readonly row: AttackSpeedRow;
    readonly baseAttacksPerSecond: number;
    readonly attacksPerSecond: number;
    /** 逾時普攻換來的傷害倍率；未溢出時省略。 */
    readonly overflowDamageMultiplier?: number;
  } | null {
  const basic = this.skills.find((slot) => slot.isBasic);
  const spec = basic ? getActiveSkillSpec(basic.id) : undefined;
  if (!basic || !spec || !this.overflowRules) return null;

  const { baseOnly, withGear } = computeStatStages({
    character: this.config.character,
    stash: this.config.stash,
    pets: this.config.pets,
    achievementProgress: this.config.achievementProgress,
    activePerks: this.config.activePerks,
    runLevel: this.level,
    passives: this.passives,
    runItems: this.toItemKeyedRunItems(),
    agiDexBuff: this.getBuffSnapshot().agiDex,
    overflowRules: this.overflowRules,
    easyMode: this.difficulty.easy === 1,
    expandedContent: this.expandedContent,
  });

  const buffs = this.getBuffSnapshot();
  const { up } = sharedSkillUpgrades(basic, this.skills, this.derived);
  const overflowFor = (stats: BattlePlayerStats, withBuffs: boolean) => {
    const { cdBonus } = computeEffectiveSkillMod(basic, spec, stats, this.derived, this.difficulty.easy === 1, up);
    return basicAttackOverflowForStats(spec, stats, withBuffs ? buffs : EMPTY_BUFF_SNAPSHOT, cdBonus);
  };

  // 角色自帶＝武器基礎攻速再加上自身 AGI 的加速（使用者 2026-12-09）；
  // 裝備欄取「有裝備」相對「無裝備」的差（含裝備 AGI 與冷卻縮減），
  // 其餘加速（天賦、等級、升級卡、料理、祝福、臨時增益）都算在局內加成欄。
  const selfInterval = 1000 * spec.cdBase * hasteFactor(AGI_HASTE_PER_POINT * baseOnly.agi);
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
