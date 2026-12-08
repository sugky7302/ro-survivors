import { ACTIVE_SKILL_SPECS, deityEffectTexts, getSkillCountUnit, skillCountLabelKey, SkillType } from '@entities/skill';
import { formatSignedStatValue, type Locale, type Translator } from '@shared/lib/i18n';
import type { StatDeltaRow } from '@shared/ui';
import { BattlePickerChoiceKind, type BattlePickerChoice, type BattlePickerUpgradeLine, type BattleSkillSlotState } from './battle-state';
import { computeSkillDeityMod, thunderstormDeityDamagePerPulse } from './skill-deity';
import { FIREBOLT_BURN_RAMP_MAX, FIREBOLT_BURN_RAMP_PER, FIREBOLT_BURN_RAMP_SECS } from './talent-hooks';

/** 卡片上的數值標籤、倍率和單位。倍率將模型值換成顯示點數。 */
type ValueSpec = readonly [labelKey: string, scale: number, unit?: 'percent'];

const COMMON_EFFECTS = 'global.runItemEffect.';
const SKILL_EFFECTS = 'skill.upgradeEffect.';

const EFFECT_SPECS: Readonly<Partial<Record<string, ValueSpec>>> = {
  dmg: [COMMON_EFFECTS + 'damage.label', 100, 'percent'],
  cd: [COMMON_EFFECTS + 'haste.label', 100],
  cast: [COMMON_EFFECTS + 'castSpeed.label', 100],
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

/** 從技能目前的累積加成查詢一項數值。 */
function modifier(skill: BattleSkillSlotState | undefined, aspect: string): number {
  return skill?.mods[aspect as keyof BattleSkillSlotState['mods']] ?? 0;
}

/** 舊快照缺少說明行時，從可執行的升級資料還原。 */
function upgradeLines(choice: BattlePickerChoice, skill: BattleSkillSlotState | undefined): readonly BattlePickerUpgradeLine[] {
  if (choice.lines?.length) return choice.lines;
  if (choice.kind !== BattlePickerChoiceKind.UpgradeSkill || choice.aspect === undefined || choice.amount === undefined) return [];
  return [{
    part: { aspect: choice.aspect, amount: choice.amount, text: choice.effect },
    current: modifier(skill, choice.aspect),
    base: 0,
  }];
}

/** 依神祇階級列出可比較的神祇加成。卡片會合計技能目前的同類加成。 */
function deityUpgradeLines(choice: BattlePickerChoice, skill: BattleSkillSlotState | undefined, rank: number): BattlePickerUpgradeLine[] {
  const effects = computeSkillDeityMod(choice.targetId, rank);
  return Object.entries(effects?.mod ?? {}).flatMap(([aspect, amount]) => amount ? [{
    part: { aspect, amount },
    current: modifier(skill, aspect),
    base: 0,
  }] : []);
}

const ORIGINAL_STAT_LINE = /^\+\d+%? (?:de (?:daño|área|perforación|Celeridad|duración|velocidad de giro|alcance cuerpo a cuerpo|velocidad de proyectil)|proyectiles?|objetivos?|cargas?|orbes?|pulsos?)$/u;

/** 描述各技能的神祇行為。可比較的加成由共用效果列呈現。 */
function deityDescription(skillId: string, rank: number, translate: Translator): readonly string[] {
  const key = 'battle.skillDeity.';
  if (skillId.startsWith('atk_')) return [translate(key + 'basic')];
  switch (skillId) {
    case 'coldbolt': {
      const chance = Number(computeSkillDeityMod(skillId, rank)?.hit['deepFreezeChance'] ?? 0);
      return [translate(key + 'coldBolt', { chance: Math.round(chance * 100) })];
    }
    case 'fire_wall': return [translate(key + 'fireWall')];
    case 'thunderstorm': return [translate(key + 'thunderstorm', {
      damage: Math.round(thunderstormDeityDamagePerPulse(rank) * 100),
    })];
    case 'firebolt': return [translate(key + 'fireBolt', {
      bonus: FIREBOLT_BURN_RAMP_PER * 100, seconds: FIREBOLT_BURN_RAMP_SECS,
      cap: FIREBOLT_BURN_RAMP_PER * FIREBOLT_BURN_RAMP_MAX * 100,
    })];
    default: {
      const original = deityEffectTexts(skillId, rank);
      return deityEffectTexts(skillId, rank, translate).filter((_, index) => !ORIGINAL_STAT_LINE.test(original[index] ?? ''));
    }
  }
}

/** 去掉複合效果的外層，讓每個數值查找同一屬性的目前值。 */
function flattenLine(line: BattlePickerUpgradeLine, skill: BattleSkillSlotState | undefined): BattlePickerUpgradeLine[] {
  const { part } = line;
  if (!part) return [];
  if (!part.parts?.length) return [line];
  return part.parts.flatMap((child) => flattenLine({
    part: child,
    current: child.aspect === part.aspect ? line.current : modifier(skill, child.aspect),
    base: child.aspect === part.aspect ? line.base : 0,
  }, skill));
}

/** 區分可比較的升級數字與文字型效果，不改動原有技能說明。 */
export function pickerSkillEffects(
  choice: BattlePickerChoice, skill: BattleSkillSlotState | undefined, translate: Translator, locale: Locale,
): { readonly effectRows: readonly StatDeltaRow[]; readonly lines: readonly string[] } {
  const effectRows: StatDeltaRow[] = [];
  const deity = choice.kind === BattlePickerChoiceKind.Deity;
  const rank = Math.max(1, Number(choice.descriptionArgs?.['n']) || 1);
  const lines = deity ? [...deityDescription(choice.targetId, rank, translate)] : [];
  const upgrades = deity ? deityUpgradeLines(choice, skill, rank) : upgradeLines(choice, skill);
  const speed = ACTIVE_SKILL_SPECS[choice.targetId]?.type === SkillType.Orbit ? 'orbitSpeed' : 'projSpeed';
  for (const line of upgrades.flatMap((entry) => flattenLine(entry, skill))) {
    const { part } = line;
    if (part.aspect === 'effect') {
      lines.push(translate(part.text ?? 'skill.picker.strongerEffect'));
      continue;
    }
    const aspect = part.aspect === 'speed' ? speed : part.aspect;
    const spec: ValueSpec | undefined = aspect === 'count'
      ? [skillCountLabelKey(getSkillCountUnit(choice.targetId)), 1]
      : EFFECT_SPECS[aspect];
    if (!spec) continue;
    const [labelKey, scale, unit] = spec;
    const current = (line.current ?? 0) + (line.base ?? 0);
    const before = Math.round(current * scale);
    const after = Math.round((current + part.amount) * scale);
    effectRows.push({
      label: translate(labelKey),
      amount: formatSignedStatValue(after - before, locale, unit),
      current: formatSignedStatValue(before, locale, unit),
      after: formatSignedStatValue(after, locale, unit),
    });
  }
  if (deity && !effectRows.length && !lines.length) lines.push(translate('battle.skillDeity.fallback'));
  return { effectRows, lines };
}
