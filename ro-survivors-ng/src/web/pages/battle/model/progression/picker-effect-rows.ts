import { ACTIVE_SKILL_SPECS, getSkill, getSkillCountUnit, skillCountLabelKey, SkillType, SkillCountUnit } from '@game/skills';
import { chestCardCopy } from '@web/ui/run-item';
import { formatSignedStatValue, formatStatValue, type Locale, type Translator } from '@web/adapters/locale';
import type { StatDeltaRow } from '@web/ui/controls';
import {
  type BattlePickerChoice, BattlePickerChoiceKind, type BattlePickerUpgradeLine, type BattleSkillModDelta,
  type BattleSkillTooltipStats, passiveUpgradeLines, type PickerEffectPreview,
} from '@game/stages';

/** 卡片上的數值標籤、倍率和單位。倍率將模型值換成顯示點數。 */
type ValueSpec = readonly [labelKey: string, scale: number, unit?: 'percent'];

const COMMON_EFFECTS = 'global.runItemEffect.';
const SKILL_EFFECTS = 'skill.upgradeEffect.';

const EFFECT_SPECS: Readonly<Partial<Record<string, ValueSpec>>> = {
  str: ['attribute.stat.str', 1],
  agi: ['attribute.stat.agi', 1],
  vit: ['attribute.stat.vit', 1],
  int: ['attribute.stat.int', 1],
  dex: ['attribute.stat.dex', 1],
  luk: ['attribute.stat.luk', 1],
  dmg: [COMMON_EFFECTS + 'damage.label', 100, 'percent'],
  cd: [COMMON_EFFECTS + 'haste.label', 100, 'percent'],
  cast: [COMMON_EFFECTS + 'castSpeed.label', 100],
  castHaste: [COMMON_EFFECTS + 'castSpeed.label', 100],
  area: [COMMON_EFFECTS + 'area.label', 100, 'percent'],
  reach: [COMMON_EFFECTS + 'meleeReach.label', 100, 'percent'],
  pierce: [COMMON_EFFECTS + 'pierce.label', 100, 'percent'],
  duration: [SKILL_EFFECTS + 'duration', 100, 'percent'],
  targets: ['skill.tooltip.targets', 1],
  projSpeed: [SKILL_EFFECTS + 'projectileSpeed', 100, 'percent'],
  orbitSpeed: [SKILL_EFFECTS + 'orbitSpeed', 100, 'percent'],
  moveSpeed: [COMMON_EFFECTS + 'moveSpeed.label', 100, 'percent'],
  splash: [SKILL_EFFECTS + 'splash', 100, 'percent'],
  cone: [SKILL_EFFECTS + 'cone', 100, 'percent'],
  armor: [COMMON_EFFECTS + 'armor.label', 1],
  maxHp: [COMMON_EFFECTS + 'maxHp.label', 1],
  critChance: [COMMON_EFFECTS + 'crit.label', 100, 'percent'],
  doubleChance: [COMMON_EFFECTS + 'doubleCast.label', 100, 'percent'],
  flee: [COMMON_EFFECTS + 'flee.label', 100, 'percent'],
  expMult: [COMMON_EFFECTS + 'exp.label', 100, 'percent'],
  speedMult: [COMMON_EFFECTS + 'moveSpeed.label', 100, 'percent'],
  projSpeedMult: [SKILL_EFFECTS + 'projectileSpeed', 100, 'percent'],
  extraProjectiles: ['skill.tooltip.projectiles', 1],
  bossUndeadMult: [SKILL_EFFECTS + 'bossUndeadDamage', 100, 'percent'],
  damageReduction: [SKILL_EFFECTS + 'damageReduction', 100, 'percent'],
  extraGemChance: [SKILL_EFFECTS + 'extraGemChance', 100, 'percent'],
  lowHpDamage: [SKILL_EFFECTS + 'lowHpDamage', 100, 'percent'],
  petrifyChance: [SKILL_EFFECTS + 'petrifyChance', 100, 'percent'],
  potionDropMult: [SKILL_EFFECTS + 'potionDrop', 100, 'percent'],
  potionMult: [SKILL_EFFECTS + 'potionEffect', 100, 'percent'],
  regenStill: [SKILL_EFFECTS + 'stationaryRegen', 1],
};

/** 同時支援已保存的複合效果及只保存升級方向的舊卡。 */
function upgradeParts(choice: BattlePickerChoice): readonly BattlePickerUpgradeLine['part'][] {
  if (choice.lines?.length) return choice.lines.flatMap(({ part }) => part ? flattenPart(part) : []);
  if (choice.kind === BattlePickerChoiceKind.Passive && choice.passiveBonuses) {
    return passiveUpgradeLines(choice.passiveBonuses, {}).map(({ part }) => part);
  }
  if (choice.kind !== BattlePickerChoiceKind.UpgradeSkill || choice.aspect === undefined || choice.amount === undefined) return [];
  return [{ aspect: choice.aspect, amount: choice.amount, text: choice.effect, textArgs: choice.effectArgs }];
}

/** 將複合效果分為各個獨立屬性。 */
function flattenPart(part: BattlePickerUpgradeLine['part']): BattlePickerUpgradeLine['part'][] {
  return part.parts?.length ? part.parts.flatMap(flattenPart) : [part];
}

/** 舊手牌的升級方向與屬性加總使用不同識別碼。 */
const PASSIVE_STATS: Readonly<Record<string, string>> = {
  dmg: 'damageMult', cd: 'haste', cast: 'castHaste', area: 'areaMult', moveSpeed: 'speedMult',
};

/** 寶箱效果對應的局內屬性。倍率轉成卡片顯示單位。 */
const CHEST_STATS: Readonly<Record<string, readonly [key: string, scale: number]>> = {
  greed: ['elixir_greed', 1],
  exalted: ['elixir_exalted', 1],
  regen: ['regen5', 1], haste: ['haste', 100], maxHp: ['maxHpPct', 100], armor: ['armor', 1],
  area: ['areaMult', 100], pickup: ['pickupRadius', 1 / 32], zeny: ['zenyMult', 100],
  discovery: ['discovery', 100], moveSpeed: ['speedMult', 100], castSpeed: ['castHaste', 100],
  meleeReach: ['reachMult', 100], damage: ['damageMult', 100], crit: ['critChance', 100],
  critDamage: ['critMult', 100], dotDamage: ['dotDmg', 100], flee: ['flee', 100],
  damageTaken: ['damageReduction', -100], regenRatio: ['regenPct5', 100], lifesteal: ['lifesteal', 100],
  doubleCast: ['doubleChance', 100], exp: ['expMult', 100], str: ['str', 1], agi: ['agi', 1],
  vit: ['vit', 1], int: ['int', 1], dex: ['dex', 1], luk: ['luk', 1],
  pierce: ['pierceChance', 100], pierceDamage: ['ext.pierceNext', 100], fleeDamage: ['ext.dodgeDmg', 100],
  statusResist: ['ext.statusResist', 100], statusDamageTaken: ['ext.statusDotReduction', -100],
  elementDamageTaken: ['ext.elem4Reduction', -100], lowHpHeal: ['ext.yggdrasilBrewHeal', 100],
};

/** 把本局同屬性的卡片加總傳給寶箱效果列。 */
function pickerRunItemEffects(
  choice: BattlePickerChoice, translate: Translator, locale: Locale, runCards?: Readonly<Record<string, number>>,
): { readonly effectRows: readonly StatDeltaRow[]; readonly lines: readonly string[] } {
  const copy = chestCardCopy(choice.targetId, choice.amount ?? .1, [], translate, locale, (kind) => {
    const field = CHEST_STATS[kind];
    if (runCards === undefined || !field) return undefined;
    const [key, scale] = field;
    return (runCards[key] ?? 0) * scale;
  });
  return { effectRows: copy?.effectRows ?? [], lines: copy?.lines ?? [] };
}

/** 以卡片點數更新累計，讓顯示的差值與卡片面額一致。 */
function cardTotal(
  before: number | undefined, amount: number, scale: number, locale: Locale, unit: ValueSpec[2], signed: boolean,
): Pick<StatDeltaRow, 'current' | 'after'> {
  if (before === undefined) return {};
  const current = Math.sign(before) * Math.round(Math.abs(before) * scale);
  const next = current + Math.sign(amount) * Math.round(Math.abs(amount) * scale);
  return signed
    ? { current: formatSignedStatValue(current, locale, unit), after: formatSignedStatValue(next, locale, unit) }
    : { current: formatStatValue(current, locale, unit), after: formatStatValue(next, locale, unit) };
}

/** 新技能直接顯示第一次施放的計數。尚未學習的技能沒有可比較的原值。 */
function newSkillRows(skill: BattleSkillTooltipStats, translate: Translator, locale: Locale): StatDeltaRow[] {
  const counts = new Set(['skill.tooltip.targets', 'skill.tooltip.projectiles', 'skill.tooltip.pulses', 'skill.tooltip.volleys',
    'skill.tooltip.cells', 'skill.tooltip.orbs', 'skill.tooltip.charges', 'skill.tooltip.hitsPerTarget']);
  return skill.detail.flatMap((row) => counts.has(row.labelKey) && 'value' in row
    ? [{ label: translate(row.labelKey), amount: formatStatValue(row.value, locale) }] : []);
}

/** 顯示本張卡的面額與同項局內累計，並保留技能的專屬說明。 */
export function pickerSkillEffects(
  choice: BattlePickerChoice, translate: Translator, locale: Locale,
  preview?: PickerEffectPreview,
): { readonly effectRows: readonly StatDeltaRow[]; readonly lines: readonly string[] } {
  if (choice.kind === BattlePickerChoiceKind.RunItem && preview?.player) {
    return pickerRunItemEffects(choice, translate, locale, preview.player.runCardsBefore);
  }
  if (choice.kind === BattlePickerChoiceKind.NewSkill && preview?.skill) {
    return {
      effectRows: newSkillRows(preview.skill.after, translate, locale),
      lines: preview.skill.after.gearLevel ? [translate('battle.skillLevel.waiting')] : [],
    };
  }
  const effectRows: StatDeltaRow[] = [];
  const lines: string[] = [];
  const beforeSkill = preview?.skill?.before;
  const afterSkill = preview?.skill?.after;
  if (beforeSkill?.gearLevel && afterSkill?.gearLevel && beforeSkill.gearLevel.effective !== afterSkill.gearLevel.effective) {
    lines.push(translate('battle.skillLevel.preview', {
      before: beforeSkill.gearLevel.effective, after: afterSkill.gearLevel.effective,
    }));
  }
  const upgrades = upgradeParts(choice);
  const spec = ACTIVE_SKILL_SPECS[choice.targetId];
  const unitKind = spec?.type === SkillType.Projectile ? SkillCountUnit.Projectile
    : spec?.type === SkillType.Multi ? SkillCountUnit.Target : getSkillCountUnit(choice.targetId);
  const runStats = preview?.player?.runCardsBefore;
  for (const part of upgrades) {
    if (part.amount === 0 && part.aspect === 'dmg') continue;
    if (part.aspect === 'effect' && part.text) {
      lines.push(translate(part.text, part.textArgs));
      if (choice.targetId === 'mirror_image') continue;
    }
    if (part.aspect === 'effect' && !part.amount) {
      if (!part.text) lines.push(translate('skill.picker.strongerEffect', part.textArgs));
      continue;
    }
    const aspect = part.aspect === 'speed' ? spec?.type === SkillType.Orbit ? 'orbitSpeed' : 'projSpeed' : part.aspect;
    const format: ValueSpec | undefined = aspect === 'count' ? [skillCountLabelKey(unitKind), 1]
      : aspect === 'effect' ? [spec?.isBolt || choice.targetId === 'soul_strike' ? 'skill.tooltip.hitsPerTarget' : 'skill.picker.strongerEffect', 1]
      : aspect === 'cd' && choice.kind === BattlePickerChoiceKind.Passive ? [COMMON_EFFECTS + 'haste.label', 100]
      : EFFECT_SPECS[aspect];
    if (!format) continue;
    // 能量外套的持續時間成長實際放大護盾量，卡片改列護盾量。
    const [rawLabel, scale, unit] = format;
    const labelKey = choice.targetId === 'psi_mantle' && aspect === 'duration' ? 'skill.tooltip.shieldAmount' : rawLabel;
    const before = runStats ? runStats[PASSIVE_STATS[aspect] ?? aspect] ?? 0
      : beforeSkill?.cardUpgrades?.[part.aspect as keyof BattleSkillModDelta];
    const signed = (unit === 'percent' && part.aspect !== 'cd') || aspect === 'effect';
    const rawDamage = afterSkill?.cardUpgrades?.dmg;
    const effectiveDamage = afterSkill?.effectiveCardDamage;
    const annotation = aspect === 'dmg' && rawDamage !== undefined && effectiveDamage !== undefined
      && rawDamage - effectiveDamage > 1e-8
      ? translate('global.statDelta.effective', { value: formatSignedStatValue(effectiveDamage * 100, locale, 'percent') })
      : undefined;
    effectRows.push({
      label: translate(labelKey),
      amount: formatSignedStatValue(part.amount * scale, locale, unit),
      ...cardTotal(before, part.amount, scale, locale, unit, signed),
      ...(annotation && { annotation }),
    });
  }
  const upgradeBefore = beforeSkill?.upgradeDamage;
  const upgradeAfter = afterSkill?.upgradeDamage;
  // 升級卡增傷由張數決定，不在卡片詞綴內，需另列本張帶來的增量。
  if (upgradeBefore !== undefined && upgradeAfter !== undefined && upgradeAfter - upgradeBefore > 1e-8) {
    effectRows.push({
      label: translate('battle.damage.upgradeCardBonus'),
      amount: formatSignedStatValue((upgradeAfter - upgradeBefore) * 100, locale, 'percent'),
      current: formatSignedStatValue(upgradeBefore * 100, locale, 'percent'),
      after: formatSignedStatValue(upgradeAfter * 100, locale, 'percent'),
    });
  }
  return { effectRows, lines };
}

/** 比較正式模擬器的選卡快照。每擊傷害在套用目標防禦前取整數顯示，保留模擬器的原始精度。 */
export function pickerActualValues(
  choice: BattlePickerChoice, translate: Translator, locale: Locale, preview?: PickerEffectPreview,
): readonly string[] {
  const rows: string[] = [];
  const number = (value: number) => formatStatValue(value, locale, undefined, { maximumFractionDigits: 2 });
  /** 對沒有變動的值只列一次，讓純升等的普攻也能辨識當前傷害。 */
  function compare(key: string, before: string, after: string): void {
    rows.push(translate(key) + ' ' + (before === after ? before : before + ' → ' + after));
  }
  if (choice.kind === BattlePickerChoiceKind.Passive && preview?.player) {
    const { before, after } = preview.player;
    for (const { aspect } of upgradeParts(choice)) {
      const spec = EFFECT_SPECS[aspect];
      if (!spec) continue;
      const key = PASSIVE_STATS[aspect] ?? aspect;
      const read = (state: typeof before) => {
        const value = state.stats[key as keyof typeof state.stats] ?? state.derived.ext[key];
        return typeof value === 'number' ? value : undefined;
      };
      const from = read(before);
      const to = read(after);
      if (from === undefined || to === undefined) continue;
      const format = (value: number) => formatStatValue(value * spec[1], locale, spec[2], { maximumFractionDigits: 2 });
      compare(spec[0], format(from), format(to));
    }
    return rows;
  }
  if (choice.kind !== BattlePickerChoiceKind.UpgradeSkill || !preview?.skill?.before) return rows;
  const { before, after } = preview.skill;
  // 技能卡片不再顯示每擊傷害，其他數值改由效果列呈現，這裡不重複列出。
  if (before.damagePerHit || after.damagePerHit) return rows;
  if (before.cooldownMs !== after.cooldownMs || !rows.length) {
    compare('battle.ui.cooldown', number(before.cooldownMs / 1000) + ' s', number(after.cooldownMs / 1000) + ' s');
  }
  if (before.castSeconds !== after.castSeconds) {
    compare('battle.ui.cast', number(before.castSeconds) + ' s', number(after.castSeconds) + ' s');
  }
  for (const next of after.detail) {
    if (!('value' in next)) continue;
    const prev = before.detail.find(row => row.labelKey === next.labelKey);
    const old = prev && 'value' in prev ? prev.value : 0;
    if (old === next.value) continue;
    const format = (value: number) => next.format === 'percent' || next.format === 'modifier'
      ? formatStatValue(value * 100, locale, 'percent', { maximumFractionDigits: 2 })
      : number(value) + (next.format === 'seconds' ? ' s' : '');
    compare(next.labelKey, format(old), format(next.value));
  }
  for (const effect of getSkill(choice.targetId)?.effects ?? []) {
    const old = before.effects.find(row => row.key === effect.key)?.value ?? effect.base;
    const next = after.effects.find(row => row.key === effect.key)?.value ?? effect.base;
    if (old === next) continue;
    const format = (value: number) => effect.fmt === 'pct'
      ? formatStatValue(value * 100, locale, 'percent', { maximumFractionDigits: 2 })
      : number(value) + (effect.fmt === 's' ? ' s' : '');
    compare(effect.label, format(old), format(next));
  }
  return rows;
}
