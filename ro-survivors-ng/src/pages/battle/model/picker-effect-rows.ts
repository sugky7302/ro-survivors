import { ACTIVE_SKILL_SPECS, deityEffectTexts, getSkill, getSkillCountUnit, skillCountLabelKey, SkillType, SkillCountUnit, type ActiveSkillSpec } from '@entities/skill';
import { chestCardCopy } from '@entities/run-item';
import { formatSignedStatValue, formatStatValue, roundStatComparison, type Locale, type Translator } from '@shared/lib/i18n';
import type { StatDeltaRow } from '@shared/ui';
import { BattlePickerChoiceKind, type BattlePickerChoice, type BattlePickerUpgradeLine, type BattleSkillTooltipStats,
  type PickerEffectPreview, type PickerPlayerValues, type BattlePlayerStats } from './battle-state';
import { battleStatDisplayBaseline } from './battle-stat-breakdown';
import { passiveUpgradeLines } from './picker-system';
import { computeSkillDeityMod } from './skill-deity';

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
  cast: [COMMON_EFFECTS + 'castSpeed.label', 100, 'percent'],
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

/** 依神祇階級列出技能實際會取得的可比較修飾。 */
function deityUpgradeParts(choice: BattlePickerChoice, rank: number): BattlePickerUpgradeLine['part'][] {
  const effects = computeSkillDeityMod(choice.targetId, rank);
  return Object.entries(effects?.mod ?? {}).flatMap(([aspect, amount]) => amount ? [{ aspect, amount }] : []);
}

/** 讀取技能說明與施放共用的數值。缺少該屬性時由呼叫端決定基準。 */
function detailValue(info: BattleSkillTooltipStats, labelKey: string): number | undefined {
  const stat = info.detail.find((row) => row.labelKey === labelKey);
  return stat && 'value' in stat ? stat.value : undefined;
}

/** 卡面用的比較值。百分比已換成百分點，時間以秒保存。 */
type EffectComparison = {
  readonly before: number;
  readonly after: number;
  readonly unit?: 'percent' | 'seconds';
  readonly labelKey?: string;
  readonly amount?: number;
  readonly useDisplayedDelta?: boolean;
};

/** 依實際技能數值比較升級前後，標記須依有效倍率或時間表示的效果。 */
function skillComparison(
  aspect: string, labelKey: string, skill: NonNullable<PickerEffectPreview['skill']>, spec: ActiveSkillSpec | undefined,
): EffectComparison | undefined {
  const { before, after } = skill;
  if (!before) return undefined;
  if (aspect === 'dmg') {
    return { before: (1 + before.damageBonus) * 100, after: (1 + after.damageBonus) * 100,
      unit: 'percent', useDisplayedDelta: true };
  }
  if (aspect === 'cd') {
    return { before: before.cooldownMs / 1000, after: after.cooldownMs / 1000, unit: 'seconds',
      labelKey: 'battle.ui.cooldown', useDisplayedDelta: true };
  }
  const detail = ({
    area: 'skill.tooltip.area', reach: 'skill.tooltip.reach', pierce: 'skill.tooltip.pierceChance',
    projSpeed: 'skill.tooltip.projectileSpeed', orbitSpeed: 'skill.tooltip.orbitSpeed',
    duration: 'skill.tooltip.duration', splash: 'skill.tooltip.splash', cone: 'skill.tooltip.cone',
  } as Readonly<Record<string, string>>)[aspect] ?? labelKey;
  const next = detailValue(after, detail);
  if (next === undefined) return undefined;
  const previous = detailValue(before, detail);
  if (aspect === 'count' || aspect === 'targets') {
    const current = previous ?? (spec?.type === SkillType.Single ? 1 : spec?.count ?? 1);
    return { before: current, after: next, amount: next - current };
  }
  if (after.detail.some((row) => row.labelKey === detail && 'value' in row && row.format === 'seconds')) {
    return { before: previous ?? next, after: next, unit: 'seconds', useDisplayedDelta: true };
  }
  const useDisplayedDelta = ['area', 'reach', 'projSpeed', 'orbitSpeed', 'duration'].includes(aspect);
  const multiplier = useDisplayedDelta ? 1 : 0;
  const current = ((previous ?? 0) + multiplier) * 100;
  const projected = (next + multiplier) * 100;
  return { before: current, after: projected, unit: 'percent', useDisplayedDelta };
}

/** 被動升級沿用舊存檔的識別碼，實際總值取自角色屬性。 */
const PASSIVE_PREVIEW_FIELDS: Readonly<Partial<Record<string, keyof BattlePlayerStats>>> = {
  dmg: 'damageMult', cd: 'haste', cast: 'castHaste', area: 'areaMult', moveSpeed: 'speedMult',
};

/** 被動效果的有效乘數。素質、機率、減傷點數和固定值仍顯示卡片加成。 */
const PLAYER_MULTIPLIERS = new Set<keyof BattlePlayerStats>([
  'damageMult', 'areaMult', 'speedMult', 'projSpeedMult', 'expMult',
  'bossUndeadMult', 'lowHpDamage', 'potionDropMult', 'potionMult',
]);

/** 依寶箱道具所修改的戰鬥欄位讀取實際值。公開顯示名稱可與儲存欄位不同。 */
function chestEffectValue(kind: string, { stats, derived: { ext } }: PickerPlayerValues): number | undefined {
  switch (kind) {
    case 'regen': return stats.regen5;
    case 'haste': return stats.haste;
    case 'maxHp': return stats.maxHp;
    case 'armor': return stats.armor;
    case 'area': return stats.areaMult;
    case 'pickup': return stats.pickupRadius / 60;
    case 'zeny': return stats.zenyMult;
    case 'discovery': return stats.discovery;
    case 'moveSpeed': return stats.speedMult - battleStatDisplayBaseline('speedMult');
    case 'castSpeed': return stats.castHaste;
    case 'meleeReach': return stats.reachMult;
    case 'damage': return stats.damageMult - battleStatDisplayBaseline('damageMult');
    case 'crit': return stats.critChance;
    case 'critDamage': return stats.critMult - battleStatDisplayBaseline('critMult');
    case 'dotDamage': return stats.dotDmg;
    case 'flee': return stats.flee;
    case 'damageTaken': return 1 - stats.damageReduction;
    case 'regenRatio': return stats.regenPct5;
    case 'lifesteal': return stats.lifesteal;
    case 'doubleCast': return stats.doubleChance;
    case 'exp': return stats.expMult;
    case 'str': case 'agi': case 'vit': case 'int': case 'dex': case 'luk': return stats[kind];
    case 'pierce': return stats.pierceChance;
    case 'pierceDamage': return 1 + (ext['pierceNext'] ?? 0);
    case 'fleeDamage': return 1 + (ext['dodgeDmg'] ?? 0);
    case 'statusResist': return Math.min(.8, ext['statusResist'] ?? 0);
    case 'statusDamageTaken': return 1 - Math.min(.75, ext['statusDotReduction'] ?? 0);
    case 'elementDamageTaken': return 1 - Math.min(.6, ext['elem4Reduction'] ?? 0);
    case 'lowHpHeal': return Math.min(.8, ext['yggdrasilBrewHeal'] ?? 0);
    default: return undefined;
  }
}

/** 寶箱及局內道具共用道具說明，並將角色預覽值接到各效果列。 */
function pickerRunItemEffects(
  choice: BattlePickerChoice, player: NonNullable<PickerEffectPreview['player']>, translate: Translator, locale: Locale,
): { readonly effectRows: readonly StatDeltaRow[]; readonly lines: readonly string[] } {
  const copy = chestCardCopy(choice.targetId, choice.amount ?? .1, [], translate, locale, (kind) => {
    const before = chestEffectValue(kind, player.before);
    const after = chestEffectValue(kind, player.after);
    if (before === undefined || after === undefined) return undefined;
    if (kind === 'pickup') return { before, after, unit: 'meter' };
    if (['regen', 'maxHp', 'armor', 'str', 'agi', 'vit', 'int', 'dex', 'luk'].includes(kind)) return { before, after };
    return { before: before * 100, after: after * 100, unit: 'percent' };
  });
  return { effectRows: copy?.effectRows ?? [], lines: copy?.lines ?? [] };
}

/** 秒數固定一位小數。固定值與百分點依目前語系顯示整數。 */
function formatComparison(value: number, locale: Locale, translate: Translator, unit?: EffectComparison['unit']): string {
  return unit === 'seconds'
    ? translate('global.statDelta.seconds', {
        value: formatStatValue(value, locale, undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      })
    : formatStatValue(value, locale, unit);
}

/** 新技能直接顯示第一次施放的計數。尚未學習的技能沒有可比較的原值。 */
function newSkillRows(skill: BattleSkillTooltipStats, translate: Translator, locale: Locale): StatDeltaRow[] {
  const counts = new Set(['skill.tooltip.targets', 'skill.tooltip.projectiles', 'skill.tooltip.pulses', 'skill.tooltip.volleys',
    'skill.tooltip.cells', 'skill.tooltip.orbs', 'skill.tooltip.charges', 'skill.tooltip.hitsPerTarget']);
  return skill.detail.flatMap((row) => counts.has(row.labelKey) && 'value' in row
    ? [{ label: translate(row.labelKey), amount: formatStatValue(row.value, locale) }] : []);
}

/** 可比較的效果逐項比對戰鬥數值。技能的文字描述與特殊行為仍分開顯示。 */
export function pickerSkillEffects(
  choice: BattlePickerChoice, translate: Translator, locale: Locale,
  preview?: PickerEffectPreview,
): { readonly effectRows: readonly StatDeltaRow[]; readonly lines: readonly string[] } {
  if (choice.kind === BattlePickerChoiceKind.RunItem && preview?.player) {
    return pickerRunItemEffects(choice, preview.player, translate, locale);
  }
  if (choice.kind === BattlePickerChoiceKind.NewSkill && preview?.skill) {
    return {
      effectRows: newSkillRows(preview.skill.after, translate, locale),
      lines: preview.skill.after.gearLevel ? [translate('battle.skillLevel.waiting')] : [],
    };
  }
  const effectRows: StatDeltaRow[] = [];
  const deity = choice.kind === BattlePickerChoiceKind.Deity;
  const rank = Math.max(1, Number(choice.descriptionArgs?.['n']) || 1);
  const lines = deity ? [...deityEffectTexts(choice.targetId, rank, translate, true)] : [];
  const beforeSkill = preview?.skill?.before;
  const afterSkill = preview?.skill?.after;
  if (beforeSkill?.gearLevel && afterSkill?.gearLevel && beforeSkill.gearLevel.effective !== afterSkill.gearLevel.effective) {
    lines.push(translate('battle.skillLevel.preview', {
      before: beforeSkill.gearLevel.effective, after: afterSkill.gearLevel.effective,
    }));
    const hitsKey = 'skill.tooltip.hitsPerTarget';
    const before = detailValue(beforeSkill, hitsKey);
    const after = detailValue(afterSkill, hitsKey);
    if (before !== undefined && after !== undefined && before !== after) {
      effectRows.push({
        label: translate(hitsKey),
        current: formatStatValue(before, locale),
        after: formatStatValue(after, locale),
        amount: formatSignedStatValue(after - before, locale),
      });
    }
  }
  const upgrades = deity ? deityUpgradeParts(choice, rank) : upgradeParts(choice);
  const spec = ACTIVE_SKILL_SPECS[choice.targetId];
  const speed = spec?.type === SkillType.Orbit ? 'orbitSpeed' : 'projSpeed';
  for (const part of upgrades) {
    if (part.aspect === 'effect') {
      const comparison = preview?.skill;
      for (const effect of getSkill(choice.targetId)?.effects ?? []) {
        const before = comparison?.before?.effects.find(({ key }) => key === effect.key)?.value;
        const after = comparison?.after.effects.find(({ key }) => key === effect.key)?.value;
        if (before === undefined || after === undefined || before === after) continue;
        const unit = effect.fmt === 's' ? 'seconds' : effect.fmt === 'pct' ? 'percent' : undefined;
        const scale = unit === 'percent' ? 100 : 1;
        const displayed = effect.label === 'skill.effectLabel.damageTaken'
          ? roundStatComparison(before * scale, after * scale)
          : { before: before * scale, after: after * scale, amount: (after - before) * scale };
        const amount = formatSignedStatValue(displayed.amount, locale, unit === 'percent' ? unit : undefined,
          unit === 'seconds' ? 1 : 0);
        effectRows.push({
          label: translate(effect.label), amount: unit === 'seconds' ? translate('global.statDelta.seconds', { value: amount }) : amount,
          current: formatComparison(displayed.before, locale, translate, unit),
          after: formatComparison(displayed.after, locale, translate, unit),
        });
      }
      if (part.text || !effectRows.length) lines.push(translate(part.text ?? 'skill.picker.strongerEffect', part.textArgs));
      continue;
    }
    const aspect = part.aspect === 'speed' ? speed : part.aspect;
    const unitKind = spec?.type === SkillType.Projectile ? SkillCountUnit.Projectile
      : spec?.type === SkillType.Multi ? SkillCountUnit.Target : getSkillCountUnit(choice.targetId);
    const format: ValueSpec | undefined = aspect === 'count'
      ? [skillCountLabelKey(unitKind), 1] : EFFECT_SPECS[aspect];
    if (!format) continue;
    const [labelKey, scale, unit] = format;
    let comparison = preview?.skill && skillComparison(aspect, labelKey, preview.skill, spec);
    if (preview?.player) {
      const stat = PASSIVE_PREVIEW_FIELDS[aspect] ?? aspect as keyof BattlePlayerStats;
      const before = preview.player.before.stats[stat];
      const after = preview.player.after.stats[stat];
      const baseline = battleStatDisplayBaseline(stat);
      if (typeof before === 'number' && typeof after === 'number') {
        comparison = { before: (before - baseline) * scale, after: (after - baseline) * scale, unit,
          useDisplayedDelta: PLAYER_MULTIPLIERS.has(stat) };
      }
    }
    if (preview?.player && comparison && choice.freshKey === 'skill.picker.newSkill') {
      effectRows.push({ label: translate(labelKey), amount: formatComparison(comparison.after, locale, translate, comparison.unit) });
      continue;
    }
    const comparisonUnit = comparison?.unit ?? unit;
    const isTime = comparisonUnit === 'seconds';
    const displayed = comparison?.useDisplayedDelta
      ? roundStatComparison(comparison.before, comparison.after, isTime ? 1 : 0)
      : comparison;
    const amount = formatSignedStatValue(displayed?.amount ?? part.amount * scale, locale,
      isTime ? undefined : comparisonUnit, isTime ? 1 : 0);
    effectRows.push({
      label: translate(comparison?.labelKey ?? labelKey),
      amount: isTime ? translate('global.statDelta.seconds', { value: amount }) : amount,
      ...(displayed ? {
        current: formatComparison(displayed.before, locale, translate, comparisonUnit),
        after: formatComparison(displayed.after, locale, translate, comparisonUnit),
      } : {}),
    });
  }
  return { effectRows, lines };
}
