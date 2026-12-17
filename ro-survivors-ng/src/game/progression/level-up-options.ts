import { FOCUS_WEIGHT_MULTIPLIER } from '../achievements/achievement.constants';
import {
  passiveBonuses, rollPassiveBonuses, type PassiveBonuses, type PassiveProgress,
} from '../characters/stats/passive-upgrade';
import { RARITY_UPGRADE_MULTS } from '../combat/battle-constants';
import { RUN_LEVEL_CARD_CHOICES } from '../combat/combat.constants';
import { RARITIES } from '../items';
import type { WeaponType } from '../items/item-identifiers';
import type { JobId } from '../jobs/job.constants';
import { getStartSkill } from '../jobs/jobs.rules';
import { rollQualityIndex } from '../loot/loot-system';
import { getJobSkillPool } from '../skills/job-skill-pool.catalog';
import {
  eligibleCastCards, eligibleEvolution, eligibleThresholdCards, EVOLVE_EFFECT, EVOLVE_PAIR_WEIGHT, EVOLVE_RARITY, evolutionTrackedSkills,
} from '../skills/mechanic-cards.catalog';
import { getSkillAspectRemaining, rollSkillUpgrade } from '../skills/rules/skill-upgrade-roll';
import { PROJECTILE_CAP_SKILLS } from '../skills/skill-count-unit';
import type { RuntimeSkillSlot } from '../skills/skill-execution-host';
import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import type { SkillUpgradeEntry } from '../skills/skill-upgrade-values';
import { getJobLineage } from '../talents/talent.rules';
import { rollExpeditionQuality } from './expedition-quality';
import { BattlePickerChoiceKind, type BattlePickerChoice } from './picker-state';
import { acceptsSkillTalents, commonTalentChoice, commonTalents, talentCards } from './talent-cards';
import { rollGenericUpgrade, rollTalentCard, rollThresholdEntry, skillCardKind } from './skill-card-draw';

/** 橘卡強化改出施放類機制卡的機率。 */
const CAST_CARD_CHANCE = 0.35;

/** 升級選卡的局內狀態；舊局可指定保留原始候選順序。 */
export interface LevelPickerRollContext {
  readonly expedition?: import('../equipment/loadouts/expedition-pool').ExpeditionPlan;
  readonly firstLevel?: boolean;
  readonly jobId: JobId;
  readonly promotionId?: JobId;
  /** 舊快照和舊重播指定 false，沿用以儲存欄位查詢的候選。 */
  readonly skillPoolRules?: boolean;
  readonly maxSkills: number;
  readonly learnedTalentSkills: readonly string[];
  readonly weaponType?: WeaponType;
  readonly hasShield: boolean;
  readonly slots: readonly string[];
  readonly activeSkills: readonly RuntimeSkillSlot[];
  readonly passiveRanks: Readonly<Record<string, number>>;
  /** 各被動技能已累積的升級量（`this.passives`），供升級卡顯示「目前值」。 */
  readonly passiveValues?: Readonly<Record<string, PassiveProgress>>;
  readonly discovery: number;
  readonly easyMode: boolean;
  readonly banishedIds: ReadonlySet<string>;
  readonly focusedIds: ReadonlySet<string>;
  readonly rng: () => number;
}

// 沿用已存入暫停快照的三個原作升級方向。其他欄位使用被動屬性名稱。
const PASSIVE_STAT_ASPECT: Readonly<Record<string, string>> = {
  damageMult: 'dmg',
  areaMult: 'area',
  haste: 'cd',
};

/** 逐項保留被動加成及升級前的值，供抽卡和續戰共用。 */
export function passiveUpgradeLines(bonuses: PassiveBonuses, current: PassiveBonuses): NonNullable<BattlePickerChoice['lines']> {
  return Object.entries(bonuses).map(([stat, amount]) => ({
    part: { aspect: PASSIVE_STAT_ASPECT[stat] ?? stat, amount },
    current: current[stat] ?? 0,
    base: 0,
  }));
}

/** 依 Focus 權重（3 倍）從候選清單抽出一張並移除（對齊 `Co.takeChoice`） */
function takeWeightedChoice(
  pool: BattlePickerChoice[],
  focusedIds: ReadonlySet<string>,
  rng: () => number,
  expedition?: LevelPickerRollContext['expedition'],
  boost?: ReadonlySet<string>,
): BattlePickerChoice {
  const weightOf = (c: BattlePickerChoice): number =>
    (focusedIds.has(c.targetId) ? FOCUS_WEIGHT_MULTIPLIER : 1) *
    (boost?.has(c.targetId) ? EVOLVE_PAIR_WEIGHT : 1) *
    (c.kind === 'new_skill' ? (expedition?.pool.find(skill => skill.id === c.targetId)?.weight ?? 100) / 100 : 1);
  const total = pool.reduce((sum, c) => sum + weightOf(c), 0);
  let r = rng() * total;
  let idx = 0;
  for (; idx < pool.length - 1; idx++) {
    r -= weightOf(pool[idx]!);
    if (r < 0) break;
  }
  return pool.splice(idx, 1)[0]!;
}

/** 產生可新習得技能候選清單（對齊 `Co.freshChoices`） */
function buildFreshSkillChoices(ctx: LevelPickerRollContext): BattlePickerChoice[] {
  const occupied = ctx.expedition ? ctx.activeSkills.filter(s => !s.isBasic).length : ctx.slots.length;
  if (occupied >= ctx.maxSkills) return [];

  const jobs = ctx.skillPoolRules === false
    ? [ctx.jobId, ...(ctx.promotionId ? [ctx.promotionId] : [])]
    : getJobLineage(ctx.promotionId ?? ctx.jobId);
  const poolSet = ctx.expedition
    ? new Set(ctx.expedition.pool.filter(skill => !ctx.expedition!.banished.includes(skill.id)).map(skill => skill.id))
    : new Set([...jobs.flatMap(getJobSkillPool), ...ctx.learnedTalentSkills]);

  const owned = new Set<string>([
    ...ctx.activeSkills.map((s) => s.id),
    ...Object.keys(ctx.passiveRanks),
  ]);

  const choices: BattlePickerChoice[] = [];
  for (const skillId of poolSet) {
    if (owned.has(skillId) || ctx.banishedIds.has(skillId)) continue;

    const activeSpec = ACTIVE_SKILL_SPECS[skillId];
    if (activeSpec) {
      if (activeSpec.needsShield && !ctx.hasShield) continue;
      if (
        activeSpec.weapons &&
        activeSpec.weapons.length > 0 &&
        (!ctx.weaponType || !activeSpec.weapons.includes(ctx.weaponType))
      ) {
        continue;
      }
      choices.push({
        id: `new:${skillId}`,
        kind: 'new_skill',
        targetId: skillId,
        rarity: 0,
        titleKey: activeSpec.name,
        descriptionKey: 'skill.picker.newSkill',
        icon: activeSpec.icon,
        focused: ctx.focusedIds.has(skillId),
        badgeKey: 'skill.picker.skill',
        freshKey: 'skill.picker.newSkill',
        subKey: 'battle.ui.on',
      });
      continue;
    }

    if (ctx.expedition) continue;
    const passiveSpec = PASSIVE_SKILL_SPECS[skillId];
    if (passiveSpec) {
      choices.push({
        id: `passive:${skillId}`,
        kind: 'passive',
        targetId: skillId,
        rarity: 0,
        titleKey: passiveSpec.name,
        descriptionKey: 'battle.ui.passive',
        icon: passiveSpec.icon,
        passiveBonuses: rollPassiveBonuses(passiveSpec.stats, 1),
        focused: ctx.focusedIds.has(skillId),
        badgeKey: 'skill.picker.skill',
        freshKey: 'skill.picker.newSkill',
        subKey: 'battle.ui.passive',
      });
    }
  }

  return choices;
}

/** 產生局內升級，純衝等只保留等級增量，分裂機制每招最多一次。 */
export function expeditionUpgrade(
  slot: RuntimeSkillSlot, rarity: number, rng: () => number, banned: ReadonlySet<string>, modern = true,
): SkillUpgradeEntry {
  // 沿用存檔的零面額表示純升級，不發放傷害詞綴。
  const levelOnly: SkillUpgradeEntry = { rarity, aspect: 'dmg', amount: 0 };
  if (rarity === 0) return levelOnly;
  const projectile = (slot.isBasic && PROJECTILE_CAP_SKILLS.has(slot.id)) || (!modern && slot.id === 'arrow_repel');
  if (rarity >= 3 && projectile && !banned.has(slot.id + ':effect') &&
      !slot.splitOnHit && rng() < 0.25) {
    return { rarity, aspect: 'effect', amount: 0, effect: 'battle.splitOnHit' };
  }
  const castCards = rarity >= 4 && !banned.has(slot.id + ':effect') ? eligibleCastCards(slot).filter(card => card.rarity <= rarity) : [];
  if (castCards.length && rng() < CAST_CARD_CHANCE) {
    const card = castCards[Math.min(castCards.length - 1, Math.floor(rng() * castCards.length))]!;
    return { rarity, aspect: 'effect', amount: 0, effect: card.effect };
  }
  if (rarity === 4 && rng() < 0.5) return { ...levelOnly, levels: rng() < 0.5 ? 3 : 4 };
  if (rarity === 3 && rng() < 0.5) return { ...levelOnly, levels: 2 };
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  if (modern && rarity >= 2 && spec && (spec.isBolt || slot.id === 'soul_strike') &&
      !banned.has(slot.id + ':effect') && rng() < 0.5) {
    const count = banned.has(slot.id + ':count') ? 0 : Math.min(rarity === 4 ? 2 : 1,
      getSkillAspectRemaining(slot, spec, 'count'));
    return { rarity, aspect: 'effect', amount: 1, ...(count && { extraTargets: count }) };
  }
  const upgrade = rollSkillUpgrade(slot, rarity, rng, aspect =>
    aspect !== 'dmg' && !banned.has(slot.id + ':' + aspect) &&
    (rarity >= (modern ? 2 : 3) || !['effect', 'targets', 'count', 'pierce'].includes(aspect)));
  if (!upgrade) return levelOnly;
  if (modern && rarity >= 3 && upgrade.aspect !== 'cd' && spec.aspects.includes('cd') &&
      !banned.has(slot.id + ':cd')) {
    const extraCd = Math.min(rarity === 4 ? 0.1 : 0.05, getSkillAspectRemaining(slot, spec, 'cd'));
    if (extraCd > 0) return { ...upgrade, extraCd };
  }
  return upgrade;
}

/** 把一筆技能升級詞綴包成選卡。基本攻擊空手時使用拳頭圖示。 */
function upgradeChoice(slot: RuntimeSkillSlot, upgrade: SkillUpgradeEntry, ctx: LevelPickerRollContext): BattlePickerChoice {
  const spec = ACTIVE_SKILL_SPECS[slot.id]!;
  const rarity = upgrade.rarity;
  const icon = slot.isBasic ? (ACTIVE_SKILL_SPECS['atk_fist']?.icon || spec.icon) : spec.icon;

  return {
      id: `up:${slot.id}:${upgrade.aspect}:${rarity}`,
      kind: 'upgrade_skill',
      targetId: slot.id,
      rarity: upgrade.rarity,
      titleKey: spec.name,
      descriptionKey: 'skill.picker.level',
      descriptionArgs: { n: slot.level + (upgrade.levels ?? 1) },
      ...(upgrade.levels && { levels: upgrade.levels }),
      icon,
      ...(upgrade.extraTargets && { extraTargets: upgrade.extraTargets }),
      ...(upgrade.extraCd && { extraCd: upgrade.extraCd }),
      aspect: upgrade.aspect,
      amount: upgrade.amount,
      effect: upgrade.effect,
      effectArgs: upgrade.effectArgs,
      focused: ctx.focusedIds.has(slot.id),
      badgeKey: RARITIES[upgrade.rarity]?.name ?? 'Común',
      subKey: 'skill.picker.level',
      lines: [{ part: { aspect: upgrade.aspect, amount: upgrade.amount, text: upgrade.effect, textArgs: upgrade.effectArgs }, current: (slot.mods as unknown as Record<string, number>)[upgrade.aspect] ?? 0, base: 0 },
        ...(upgrade.extraTargets ? [{ part: { aspect: 'count', amount: upgrade.extraTargets }, current: slot.mods.count, base: 0 }] : []),
        ...(upgrade.extraCd ? [{ part: { aspect: 'cd', amount: upgrade.extraCd }, current: slot.mods.cd, base: 0 }] : [])],
  };
}

/** 產生已習得主動與被動技能升級候選清單（對齊 `Co.upgradeChoices`） */
function buildUpgradeChoices(ctx: LevelPickerRollContext): BattlePickerChoice[] {
  const choices: BattlePickerChoice[] = [];
  let talentPicked = false;

  for (const slot of ctx.activeSkills) {
    if (ctx.banishedIds.has(slot.id)) continue;
    const rarity = ctx.expedition ? rollExpeditionQuality(ctx.discovery, ctx.easyMode, ctx.rng)
      : rollQualityIndex(0, ctx.discovery, ctx.easyMode, ctx.rng);
    // 新版抽卡：1 選技能 → 2 依下一級定卡種 → 3 抽稀有度 → 4 依卡池抽詞綴。
    if (ctx.expedition?.talentDraws !== undefined) {
      const kind = skillCardKind(slot.level + 1);
      if (kind === 'talent' && !talentPicked && acceptsSkillTalents(ctx.expedition, slot.id)) {
        // 該招天賦池抽完或未解鎖時，改發通用天賦卡，確保每 3 級一定有天賦卡。
        const rolled = rollTalentCard(slot, ctx.expedition, ctx.activeSkills, ctx.weaponType, ctx.hasShield, ctx.rng)
          ?? commonTalentChoice(commonTalents[Math.min(commonTalents.length - 1, Math.floor(ctx.rng() * commonTalents.length))]!);
        // 記下是哪一招的天賦輪，選取後該招升一級。
        const card = { ...rolled, effectArgs: { skill: slot.id } };
        talentPicked = true;
        choices.push({ ...card, descriptionArgs: { n: slot.level + 1 }, focused: ctx.focusedIds.has(slot.id) });
        continue;
      }
      const entry = (kind === 'threshold' ? rollThresholdEntry(slot, ctx.activeSkills, ctx.banishedIds, ctx.rng) : undefined)
        ?? rollGenericUpgrade(slot, rarity, ctx.rng, ctx.banishedIds);
      choices.push(upgradeChoice(slot, entry, ctx));
      continue;
    }
    const upgrade: SkillUpgradeEntry = ctx.expedition ? expeditionUpgrade(slot, rarity, ctx.rng, ctx.banishedIds, false)
      : rollSkillUpgrade(slot, rarity, ctx.rng, aspect => aspect !== 'dmg') ?? { rarity, aspect: 'dmg' as const, amount: 0 };
    const spec = ACTIVE_SKILL_SPECS[slot.id];
    if (!upgrade || !spec) continue;

    choices.push(upgradeChoice(slot, upgrade, ctx));
  }

  if (ctx.expedition) return choices;
  for (const [passiveId, rank] of Object.entries(ctx.passiveRanks)) {
    if (rank <= 0 || ctx.banishedIds.has(passiveId)) continue;
    const spec = PASSIVE_SKILL_SPECS[passiveId];
    if (!spec) continue;
    const rarity = rollQualityIndex(0, ctx.discovery, ctx.easyMode, ctx.rng);
    const mult = RARITY_UPGRADE_MULTS[rarity] ?? 1;

    const bonuses = rollPassiveBonuses(spec.stats, mult);
    const current = passiveBonuses(spec.stats, ctx.passiveValues?.[passiveId]);
    const lines = passiveUpgradeLines(bonuses, current);
    choices.push({
      id: `passive_up:${passiveId}:${rarity}`,
      kind: 'passive',
      targetId: passiveId,
      rarity,
      titleKey: spec.name,
      descriptionKey: 'skill.picker.level',
      descriptionArgs: { n: rank + 1 },
      icon: spec.icon,
      passiveBonuses: bonuses,
      focused: ctx.focusedIds.has(passiveId),
      badgeKey: RARITIES[rarity]?.name ?? 'Común',
      subKey: 'skill.picker.level',
      lines,
    });
  }

  return choices;
}

/** 退回回復選項（所有技能滿級或被禁用時使用，對齊 `X8`）。原作卡片顯示「Carne」與「Recupera 50 HP.」。 */
export function createFallbackHealChoice(): BattlePickerChoice {
  return {
    id: 'heal:potion',
    kind: 'heal',
    targetId: 'potion',
    rarity: 0,
    titleKey: 'skill.picker.meat',
    descriptionKey: 'battle.ui.restores50Hp',
    icon: 'meat',
    amount: 50,
  };
}

/** 技能達門檻等級後，保證在下一次升級提供的機制卡（每次最多一張）。 */
export function buildThresholdChoice(ctx: LevelPickerRollContext): BattlePickerChoice | undefined {
  for (const slot of ctx.activeSkills) {
    if (ctx.banishedIds.has(slot.id)) continue;
    const card = eligibleThresholdCards(slot)[0];
    const spec = ACTIVE_SKILL_SPECS[slot.id];
    if (!card || !spec) continue;
    const icon = slot.isBasic ? (ACTIVE_SKILL_SPECS['atk_fist']?.icon || spec.icon) : spec.icon;
    return {
      id: `card:${slot.id}:${card.effect}`,
      kind: 'upgrade_skill',
      targetId: slot.id,
      rarity: card.rarity,
      titleKey: spec.name,
      descriptionKey: 'skill.picker.level',
      descriptionArgs: { n: slot.level + 1 },
      icon,
      aspect: 'effect',
      amount: 0,
      effect: card.effect,
      focused: ctx.focusedIds.has(slot.id),
      badgeKey: RARITIES[card.rarity]?.name ?? 'Común',
      subKey: 'skill.picker.level',
      lines: [{ part: { aspect: 'effect', amount: 0, text: card.effect }, current: 0, base: 0 }],
    };
  }
  return undefined;
}

/** 兩招達進化條件後，保證在下一次升級提供的進化卡。 */
export function buildEvolutionChoice(ctx: LevelPickerRollContext): BattlePickerChoice | undefined {
  const found = eligibleEvolution(ctx.activeSkills);
  if (!found) return undefined;
  const [first, second] = found.slots;
  if (ctx.banishedIds.has(first.id) || ctx.banishedIds.has(second.id)) return undefined;
  const spec = ACTIVE_SKILL_SPECS[first.id];
  if (!spec) return undefined;
  return {
    id: `evolve:${found.pair.id}`,
    kind: 'upgrade_skill',
    targetId: first.id,
    rarity: EVOLVE_RARITY,
    titleKey: spec.name,
    descriptionKey: 'skill.picker.level',
    descriptionArgs: { n: first.level + 1 },
    icon: spec.icon,
    aspect: 'effect',
    amount: 0,
    effect: EVOLVE_EFFECT,
    effectArgs: { partner: second.id },
    focused: ctx.focusedIds.has(first.id),
    badgeKey: RARITIES[EVOLVE_RARITY]?.name ?? 'Común',
    subKey: 'skill.picker.level',
    lines: [{ part: { aspect: 'effect', amount: 0, text: EVOLVE_EFFECT, textArgs: { partner: second.id } }, current: 0, base: 0 }],
  };
}

/** 產生 3 張升級三選一卡牌（對齊 `Co.rollChoices`） */
export function rollLevelUpChoices(ctx: LevelPickerRollContext): BattlePickerChoice[] {
  const upgrades = buildUpgradeChoices(ctx);
  const fresh = buildFreshSkillChoices(ctx);
  const picked: BattlePickerChoice[] = [];

  if (ctx.expedition) {
    const learned = ctx.activeSkills.filter(slot => !slot.isBasic).length;
    const core = ctx.firstLevel && !learned ? fresh.findIndex(c => c.targetId === ctx.expedition?.core) : -1;
    if (core >= 0) picked.push(fresh.splice(core, 1)[0]!);
    // 進化卡與門檻卡保底先於天賦候選，遠征升級達標時必定出現。
    const integrated = ctx.expedition.talentDraws !== undefined;
    // 新版（天賦成長規則）由逐技能抽卡決定門檻卡；進化卡仍保底，兩招達標後下一次升級必定出現。
    for (const guaranteed of integrated ? [buildEvolutionChoice(ctx)] : [buildEvolutionChoice(ctx), buildThresholdChoice(ctx)]) {
      if (!guaranteed || picked.some(c => c.targetId === guaranteed.targetId)) continue;
      picked.push(guaranteed);
      const dup = upgrades.findIndex(c => c.targetId === guaranteed.targetId);
      if (dup >= 0) upgrades.splice(dup, 1);
    }
    // 進化配對偏好：已持有配對中一招時，另一招的新技能卡與配對招的強化卡權重提高。
    const tracked = integrated ? evolutionTrackedSkills(ctx.activeSkills, ctx.banishedIds) : undefined;
    // 每輪只抽一個天賦候選，避免大池擠掉一般強化與核心保底。
    if (!integrated && ctx.expedition.talentPool && learned) {
      const cards = talentCards(ctx.expedition, ctx.activeSkills, ctx.weaponType, ctx.hasShield)
        .filter(c => !ctx.banishedIds.has(c.targetId));
      if (cards.length) upgrades.unshift(takeWeightedChoice(cards, ctx.focusedIds, ctx.rng));
    }
    // 兩個池分開抽。第三格先決定類別，避免大池改變混合輪的機率。
    while (picked.length < RUN_LEVEL_CARD_CHOICES && (fresh.length || upgrades.length)) {
      const learn = fresh.length && (!upgrades.length || !learned || picked.length === 0 ||
        (picked.length === 2 && ctx.rng() < 0.5));
      picked.push(takeWeightedChoice(learn ? fresh : upgrades, ctx.focusedIds, ctx.rng, ctx.expedition, tracked));
    }
    // 技能卡全數用盡時，用通用天賦補位，避免整手空白。
    if (integrated && !picked.length) {
      for (const id of commonTalents) picked.push(commonTalentChoice(id));
    }
    return picked;
  }

  // 舊局沿用職業起始技能。
  const startSkill = getStartSkill(ctx.skillPoolRules === false ? ctx.jobId : ctx.promotionId ?? ctx.jobId);
  const startIdx = startSkill ? fresh.findIndex((c) => c.targetId === startSkill) : -1;
  if (startIdx >= 0 && ctx.slots.length === 0) {
    picked.push(fresh.splice(startIdx, 1)[0]!);
  } else if (fresh.length > 0) {
    picked.push(takeWeightedChoice(fresh, ctx.focusedIds, ctx.rng, ctx.expedition));
  }

  const combined = [...fresh, ...upgrades];
  while (picked.length < RUN_LEVEL_CARD_CHOICES && combined.length > 0) {
    picked.push(takeWeightedChoice(combined, ctx.focusedIds, ctx.rng, ctx.expedition));
  }

  if (picked.length === 0) {
    picked.push(createFallbackHealChoice());
  }

  // 新技能優先排在前面
  return picked.sort((a, b) => Number(b.kind === BattlePickerChoiceKind.NewSkill) - Number(a.kind === BattlePickerChoiceKind.NewSkill));
}
