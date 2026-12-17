import {
  type BattlePickerChoice, BattlePickerChoiceKind, type BattlePickerState, getActiveSkillSpec,
  hasAutoChestChoice, pickerChoiceFlags,
} from '@game/stages';
import { resolveManifestIconUrl } from '@web/adapters/assets';
import { activeAchievementPerks } from '@game/inventory';
import { getJob } from '@game/jobs';
import { getSkill, PASSIVE_SKILL_SPECS } from '@game/skills';
import type { Translator } from '@web/adapters/locale';
import { buildRunItemHudView } from '@web/ui/arena-panels';
import { buildChestSlots } from './chest-slots.rules';
import { buildPickerSkillSlots, pickerProgressLevel, resolvePickerCardIcon } from './picker-view.rules';
import type { PickerChoiceView, PickerView } from '@web/ui/level-up-picker';
import { pickerActualValues, pickerSkillEffects } from './picker-effect-rows';
import { buildSkillTooltipDetails, basicAttackIcon } from '@web/ui/arena-panels';
import type { BattleViewContext } from '@web/ui/arena-panels';

/** 組出與正式選卡相近的暖身 view，觸發卡片縮放版面、光暈遮罩與技能圖示載入。 */
export function buildWarmupPickerView(context: BattleViewContext): PickerView | null {
  const manifest = context.manifest;
  if (!manifest) return null;
  const translateFn: Translator = (key, args) => context.label(key, args);
  const warmupSkills = ['sight', 'firebolt', 'frost_diver']
    .map((id) => getSkill(id))
    .filter((skill): skill is NonNullable<typeof skill> => Boolean(skill));
  const choices: PickerChoiceView[] = warmupSkills.slice(0, 3).map((skill, index) => {
    const icon = resolveManifestIconUrl(manifest, skill.icon) ?? '';
    const choice: BattlePickerChoice = {
      id: 'new:' + skill.id,
      kind: BattlePickerChoiceKind.NewSkill,
      targetId: skill.id,
      titleKey: skill.name,
      descriptionKey: skill.desc ?? skill.name,
      icon,
      rarity: 2 + index,
    };
    const effectRows = pickerSkillEffects(choice, translateFn, context.translate.locale()).effectRows;
    const lines = effectRows.length ? [] : [context.label(skill.desc ?? skill.name)];
    return { ...choice, lines, effectRows };
  });
  if (choices.length === 0) return null;
  return {
    source: 'level',
    level: 2,
    choices,
    rerollsLeft: 0,
    banishesLeft: 0,
    focusesLeft: 0,
  };
}

/** 組出 level-up-picker 的 view：基本攻擊有武器時補上武器物品圖示，並以目前語系翻譯說明行。 */
export function pickerView(context: BattleViewContext, p: BattlePickerState | null): PickerView | null {
  if (!p) return null;
  const player = context.state?.player;
  const manifest = context.manifest;
  const translateFn: Translator = (key, args) => context.label(key, args);
  const choices = p.choices.map((choice) => {
    const skill = choice.kind === BattlePickerChoiceKind.UpgradeSkill
      ? player?.skills.find((s) => s.id === choice.targetId) : undefined;
    const flags = pickerChoiceFlags(choice, skill);
    const preview = context.simulator?.previewPickerChoice(choice);
    const fromLevel = skill?.level ?? (choice.kind === BattlePickerChoiceKind.Passive
      ? player?.passives[choice.targetId] : undefined);
    const effects = pickerSkillEffects(choice, translateFn, context.translate.locale(), preview);
    const actualValues = pickerActualValues(choice, translateFn, context.translate.locale(), preview);
    const descriptionArgs = choice.kind === BattlePickerChoiceKind.RunItem
      ? { ...choice.descriptionArgs, value: choice.descriptionArgs?.['value'] ?? choice.amount ?? 0.1 }
      : choice.descriptionArgs;
    return {
      id: choice.id,
      titleKey: choice.titleKey,
      descriptionKey: choice.descriptionKey,
      descriptionArgs,
      icon: resolvePickerCardIcon(choice, manifest, player),
      badgeKey: choice.badgeKey,
      freshKey: choice.freshKey,
      subKey: choice.subKey,
      lines: effects.lines,
      effectRows: choice.kind === BattlePickerChoiceKind.UpgradeSkill
        ? effects.effectRows.map(({ label, amount }) => ({ label, amount }))
        : effects.effectRows,
      ...(fromLevel !== undefined && { fromLevel }),
      ...(actualValues.length && { actualValues }),
      rarity: choice.rarity,
      focused: choice.focused,
      ...(choice.appliesToKeys?.length && { appliesToKeys: choice.appliesToKeys }),
      ...flags,
    };
  });

  // 欄位狀態（原作 pickerView：普攻放 basic，其餘已學技能依本局欄位順序放 learned）
  let skillSlots: PickerView['skillSlots'];
  let level = p.level;
  if (player) {
    const jobRank = player.jobRank ?? getJob(player.promotionId ?? player.jobId)?.rank ?? 1;
    const sources = [
      ...player.skills.map((slot) => ({ id: slot.id, isBasic: slot.isBasic, level: slot.level })),
      ...Object.entries(player.passives).map(([id, passiveLevel]) => ({ id, isBasic: false, level: passiveLevel })),
    ];
    skillSlots = buildPickerSkillSlots(sources, jobRank, (slot) => {
      const active = getActiveSkillSpec(slot.id);
      const passive = PASSIVE_SKILL_SPECS[slot.id];
      const activeSlot = player.skills.find((skill) => skill.id === slot.id);
      const iconId = active?.icon ?? passive?.icon;
      return {
        nameKey: active?.name ?? passive?.name ?? slot.id,
        icon: slot.isBasic
          ? basicAttackIcon(context, player)
          : (iconId && manifest ? (resolveManifestIconUrl(manifest, iconId) ?? '') : ''),
        ...(passive ? { isPassive: true } : {}),
        ...(active && activeSlot ? buildSkillTooltipDetails(context, activeSlot, active.type) : {}),
      };
    });
    level = pickerProgressLevel(player.level, player.pendingLevelUps);
  }

  // 本局初始 perk 次數（activeAchievementPerks）
  const achievementProgress = context.baseInitConfig?.achievementProgress;
  const perkLimits = achievementProgress
    ? activeAchievementPerks(achievementProgress)
    : undefined;

  // 寶箱模式傳入 chestSlots（共用 buildRunItemHudView 的欄位加 vals）
  let chestSlots: PickerView['chestSlots'];
  if (player && (p.source === 'chest' || p.choices.some((choice) => choice.kind === BattlePickerChoiceKind.RunItem))) {
    chestSlots = buildChestSlots(
      {
        runItemSlots: player.runItemSlots,
        level: player.level,
        isEndless: context.stageId === 'endless',
        translate: (key, args) => context.label(key, args),
        locale: context.translate.locale(),
        skillCooldowns: player.skills,
      },
      manifest,
    );
  }

  return {
    ...p,
    choices,
    isTower: context.stageId === 'endless',
    canAutoSelectChests: p.source === 'chest' && player
      ? hasAutoChestChoice(p.choices, player.runItemSlots)
      : false,
    ...(level !== undefined ? { level } : {}),
    ...(skillSlots ? { skillSlots } : {}),
    ...(chestSlots ? { chestSlots } : {}),
    ...(perkLimits ? { perkLimits } : {}),
  } as PickerView;
}
